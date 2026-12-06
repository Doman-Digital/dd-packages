/**
 * The Maps tile (DOM-19117): for each phrase the client is tracked on, at how many spots around them they show in Google's
 * top three on the map, and the change since the grid before.
 *
 * Every number on the tile is a measurement. A spot with no answer is left out of the count, never counted as a miss; a
 * phrase with no answered spot is left off the tile; a grid older than MAPS_MAX_AGE_DAYS at the send is left out whole.
 * The change is shown only against an earlier grid of the same shape (same kind, same spots, same towns) that answered at
 * the same number of spots, so the two counts are of the same thing. Anything left out goes to the founder's preview as a
 * flag, never to the client.
 */

import { addMonths, daysBetween, formatShort, londonDate } from "./dates";
import { GLOSSARY } from "./glossary";
import type { Flag, Maps, MapsGrid, MapsInput, MapsPhrase, MapsRival } from "./types";

/** A grid older than this at the send is stale: the tile is left out. The audit runs once a month. */
export const MAPS_MAX_AGE_DAYS = 45;

/**
 * A change of this many spots or fewer reads "about the same as last month". Two grids for one barber run on the same day
 * (1 December 2026) differed by about one spot per phrase, so a change of one is within what the measurement itself moves.
 */
export const MAPS_NOISE_SPOTS = 1;

/** One sentence on what helps, for the whole tile. */
export const MAPS_HELPS = "New reviews, recent photos and regular posts on your Google profile help you show higher on the map.";

export type MapsResult = { maps?: Maps; flags: Flag[] };

function list(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "around your shop", "around Sale", "around Sale, Hale and Altrincham", "across the 4 towns you cover". */
export function mapsArea(grid: Pick<MapsGrid, "kind" | "towns">): string {
  if (grid.kind === "shop") return "around your shop";
  const towns = (grid.towns ?? []).filter((t) => t.trim());
  if (towns.length >= 1 && towns.length <= 3) return `around ${list(towns)}`;
  return towns.length ? `across the ${towns.length} towns you cover` : "across the towns you cover";
}

/** "last month" when the earlier grid ran in the calendar month before; otherwise its date. */
export function mapsWhen(latest: string, previous: string): string {
  return addMonths(`${latest.slice(0, 7)}-01`, -1).slice(0, 7) === previous.slice(0, 7) ? "last month" : `on ${formatShort(previous)}`;
}

const sameTowns = (a?: string[], b?: string[]) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

/** The earlier count for a phrase, only when the two grids measured the same thing. */
function earlier(input: MapsInput, phrase: string, answered: number): number | undefined {
  const p = input.previous;
  if (!p || p.date >= input.latest.date || p.kind !== input.latest.kind || p.points !== input.latest.points) return undefined;
  if (p.kind === "towns" && !sameTowns(p.towns, input.latest.towns)) return undefined;
  const was = p.phrases.find((x) => x.phrase === phrase);
  if (!was || was.answered !== answered || !Number.isInteger(was.top3) || was.top3 < 0 || was.top3 > was.answered) return undefined;
  return was.top3;
}

/**
 * The sentence for one phrase, the phrase in British single quotes. A previous count of nought reads "none", so a 0 never
 * stands as a figure on the tile; a change within MAPS_NOISE_SPOTS reads "about the same", never up or down.
 */
export function mapsLine(p: Omit<MapsPhrase, "line">, area: string, when?: string): string {
  const change = p.was === undefined || when === undefined
    ? ""
    : p.was === p.top3
      ? `, the same as ${when}`
      : Math.abs(p.top3 - p.was) <= MAPS_NOISE_SPOTS
        ? `, about the same as ${when}`
        : `, ${p.top3 > p.was ? "up" : "down"} from ${p.was === 0 ? "none" : p.was} ${when}`;
  const where = p.top3 > 0
    ? `you show in Google's top three on the map at ${p.top3} of ${p.spots} spots ${area}`
    : `you did not show in Google's top three on the map at any of the ${p.spots} spots ${area}`;
  return `For '${p.phrase}', ${where}${change}.`;
}

/** Positions beyond this are not recorded: a cell past the top 20 is null. */
export const MAPS_RANK_MAX = 20;

/**
 * Why a phrase's grid cannot be drawn, or null when it can. The grid is square and odd-sized, so the shop sits in the centre
 * cell; it has one cell per planned spot; each cell is a whole position from 1 to 20, or null; and its top-three cells agree
 * with the phrase's count, so the picture never contradicts the sentence beside it.
 */
export function mapsRanksProblem(ranks: unknown, points: number, top3: number): string | null {
  if (!Array.isArray(ranks) || !ranks.length) return "it is not a list of rows";
  const n = ranks.length;
  if (n % 2 === 0) return `it has ${n} rows; a grid is odd-sized, with the shop in the centre`;
  if (!ranks.every((row) => Array.isArray(row) && row.length === n)) return `it is not square (${n} rows of ${n})`;
  if (n * n !== points) return `it has ${n * n} cells for ${points} planned spots`;
  const cells = (ranks as unknown[][]).flat();
  if (!cells.every((v) => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAPS_RANK_MAX))) return `a cell is not a position from 1 to ${MAPS_RANK_MAX} or null`;
  const inTop3 = cells.filter((v) => v !== null && (v as number) <= 3).length;
  if (inTop3 !== top3) return `it shows the top three at ${inTop3} spots, and the count says ${top3}`;
  return null;
}

function checkedRivals(rivals: unknown, ownTop3: number, points: number): MapsRival[] | undefined {
  if (!Array.isArray(rivals) || !rivals.length || rivals.length > 3) return undefined;
  const valid = rivals.every((r) => r && typeof r.name === "string" && r.name.trim() && r.name.length <= 100 &&
    Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5 && Number.isSafeInteger(r.reviews) && r.reviews > 0 &&
    Number.isSafeInteger(r.top3) && r.top3 > ownTop3 && r.top3 <= points);
  if (!valid) return undefined;
  return rivals.map(({ name, rating, reviews, top3 }) => ({ name, rating, reviews, top3 }));
}

export function mapsSummary(input: MapsInput | undefined, sendAt: string): MapsResult {
  if (!input?.latest) return { flags: [] };
  const g = input.latest;
  const left = (why: string): MapsResult => ({ flags: [{ code: "maps-left-out", message: `Maps tile left out: ${why}` }] });
  const sendDay = londonDate(sendAt);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g.date)) return left(`the grid's date "${g.date}" is not a day.`);
  const age = daysBetween(g.date, sendDay);
  if (age < 0) return left(`the grid is dated ${g.date}, after the send.`);
  if (age > MAPS_MAX_AGE_DAYS) return left(`the newest grid is from ${g.date}, ${age} days before the send (the limit is ${MAPS_MAX_AGE_DAYS}).`);
  if (g.kind !== "shop" && g.kind !== "towns") return left(`unknown grid kind "${String(g.kind)}".`);

  const flags: Flag[] = [];
  const area = mapsArea(g);
  const when = input.previous ? mapsWhen(g.date, input.previous.date) : undefined;
  const phrases: MapsPhrase[] = [];
  const unanswered: string[] = [];
  for (const x of g.phrases) {
    const ok = Number.isInteger(x.answered) && Number.isInteger(x.top3) && x.answered > 0 && x.answered <= g.points && x.top3 >= 0 && x.top3 <= x.answered;
    if (!ok) { unanswered.push(x.phrase); continue; }
    const was = earlier(input, x.phrase, x.answered);
    const p = { phrase: x.phrase, top3: x.top3, spots: x.answered, ...(was !== undefined ? { was } : {}) };
    // The grid picture is optional (DOM-19274). A grid that cannot be drawn is left off with a flag; the count still shows.
    const problem = x.ranks === undefined ? null : mapsRanksProblem(x.ranks, g.points, x.top3);
    if (problem) flags.push({ code: "maps-left-out", message: `Maps grid picture for "${x.phrase}" left off: ${problem}.` });
    const ranks = x.ranks !== undefined && !problem ? x.ranks.map((row) => [...row]) : undefined;
    const rivals = ranks && g.kind === "shop" && x.answered === g.points ? checkedRivals(x.rivals, x.top3, g.points) : undefined;
    phrases.push({ ...p, line: mapsLine(p, area, when), ...(ranks ? { ranks } : {}), ...(rivals ? { rivals } : {}) });
  }
  if (unanswered.length) flags.push({ code: "maps-left-out", message: `Maps tile: no measured spot for ${unanswered.map((p) => `"${p}"`).join(", ")}, so ${unanswered.length === 1 ? "it is" : "they are"} left off.` });
  if (!phrases.length) return { flags: [...flags, { code: "maps-left-out", message: "Maps tile left out: no phrase had a measured spot." }] };

  const spots = g.kind === "shop" ? `${g.points} spots around your shop` : `${g.points} spots ${area}`;
  return {
    maps: {
      date: g.date,
      kind: g.kind,
      phrases,
      meaning: GLOSSARY.maps.meaning,
      smallPrint: `We searched Google Maps from ${spots} on ${formatShort(g.date)}.`,
      helps: MAPS_HELPS,
    },
    flags,
  };
}
