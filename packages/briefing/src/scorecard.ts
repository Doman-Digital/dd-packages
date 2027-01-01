/**
 * The monthly scorecard (the briefing standard, DOM-19095; contract DOM-19274). Pure checks on a reader's scorecard: which
 * way a tile moved, whether it fell, and the structural rules the copy gate adds. The copy rules (jargon, em dashes and the
 * rest) run over the tile text through `readableFields` in lint.ts.
 */

import type { LintFinding } from "./lint";
import type { Scorecard, ScorecardAction, ScorecardTile } from "./types";

/**
 * A move smaller than both of these is "flat": no arrow either way. 10% of the earlier figure, and never fewer than 3, so
 * 26 to 24 direction requests is flat and 166 to 135 is down (the founder's November drafts, 4 December 2026).
 */
export const TREND_FLAT_SHARE = 0.1;
export const TREND_FLAT_MIN = 3;

/** At most this many big numbers lead the email. */
export const MAX_LEAD_TILES = 3;

export type TileTrend = "up" | "down" | "flat";

type Compared = Pick<ScorecardTile, "status" | "value" | "previous" | "daysCovered" | "previousDaysCovered" | "matched">;

/**
 * The two figures a move is judged on, or null when there is no fair comparison: the tile is starting, either figure is missing,
 * or the two cover a different number of days with no `matched` figures (a month whose last days have not arrived is never a drop).
 *
 * With `matched` (whole months of different lengths) the days both months have decide, so 31 days never beat 30 by being longer.
 * The client reads the whole-month figures, so when those two moved the other way, or only one of the pairs moved, the move is
 * called level: an arrow never contradicts the numbers beside it.
 */
function fairPair(tile: Compared): { value: number; previous: number } | null {
  if (tile.status !== "measured" || tile.value === null || tile.previous === null) return null;
  if (tile.previousDaysCovered == null || tile.daysCovered == null || tile.previousDaysCovered === tile.daysCovered) return { value: tile.value, previous: tile.previous };
  if (!tile.matched) return null;
  const { value, previous } = tile.matched;
  return Math.sign(value - previous) === Math.sign(tile.value - tile.previous) ? { value, previous } : { value: previous, previous };
}

/** Which way a tile moved beyond the noise, or null when there is no fair comparison (`fairPair`). */
export function tileTrend(tile: Compared): TileTrend | null {
  const pair = fairPair(tile);
  if (!pair) return null;
  const delta = pair.value - pair.previous;
  if (Math.abs(delta) < Math.max(TREND_FLAT_MIN, TREND_FLAT_SHARE * Math.abs(pair.previous))) return "flat";
  return delta > 0 ? "up" : "down";
}

/**
 * The arrow the email draws: any move at all, as the signed-off mock draws ▼ on 1,459 from 1,495. Null where `tileTrend` is
 * null (no fair comparison). Whether a move needs an action is `tileFalling`, which ignores moves inside the noise.
 */
export function tileArrow(tile: Compared): "up" | "down" | "same" | null {
  const pair = fairPair(tile);
  if (!pair) return null;
  const delta = pair.value - pair.previous;
  return delta > 0 ? "up" : delta < 0 ? "down" : "same";
}

/** True when the tile moved the wrong way for the client: down, or up where lower is better (a position on Google). */
export function tileFalling(tile: ScorecardTile): boolean {
  const trend = tileTrend(tile);
  if (trend === null || trend === "flat") return false;
  return trend === ((tile.better ?? "higher") === "higher" ? "down" : "up");
}

/** Falling, or judged weak by the reader. Either needs at least one action. */
export function tileNeedsAction(tile: ScorecardTile): boolean {
  return tileFalling(tile) || !!tile.weak?.trim();
}

const TILE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The one ask: named by the config (`ask`) or with its minted button (`button`). */
export function isAsk(a: ScorecardAction): boolean {
  return a.ask !== undefined || a.button !== undefined;
}

/** Every client-readable string on a scorecard, by field. */
export function scorecardFields(s: Scorecard): [string, string][] {
  const f: [string, string][] = [];
  s.tiles.forEach((t, i) => {
    f.push([`scorecard.tiles[${i}].label`, t.label]);
    if (t.line) f.push([`scorecard.tiles[${i}].line`, t.line]);
    if (t.startsWhen) f.push([`scorecard.tiles[${i}].startsWhen`, t.startsWhen]);
    t.actions.forEach((a, j) => {
      f.push([`scorecard.tiles[${i}].actions[${j}].text`, a.text]);
      if (a.button) f.push([`scorecard.tiles[${i}].actions[${j}].button.label`, a.button.label]);
    });
  });
  const visits = s.details?.visits;
  if (visits) {
    for (const group of ["sources", "devices", "pages"] as const) {
      visits[group].forEach(({ label }, index) => f.push([`scorecard.details.visits.${group}[${index}].label`, label]));
    }
  }
  return f;
}

const wholeCount = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;

function detailFindings(s: Scorecard): LintFinding[] {
  const findings: LintFinding[] = [];
  const visits = s.details?.visits;
  if (visits) {
    const total = s.tiles.find((tile) => tile.id === "visits" && tile.status === "measured")?.value;
    for (const group of ["sources", "devices", "pages"] as const) {
      const counts = visits[group];
      const sum = counts.reduce((sum, { count }) => sum + count, 0);
      if (total == null || counts.some(({ label, count }) => !label.trim() || !wholeCount(count)) ||
          (group === "pages" ? sum > total : sum !== total)) {
        findings.push({ rule: "scorecard-details", field: `scorecard.details.visits.${group}`, match: "", message: "The breakdown uses the same visits as the report." });
      }
    }
  }
  const reviews = s.details?.reviews ?? [];
  if (reviews.some(({ month, count, replied }, index) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      month > s.window.end.slice(0, 7) || (index > 0 && month <= reviews[index - 1]!.month) ||
      !wholeCount(count) || !wholeCount(replied) || replied > count)) {
    findings.push({ rule: "scorecard-details", field: "scorecard.details.reviews", match: "", message: "Review counts use one row per month in date order, with replies counted among those reviews." });
  }
  return findings;
}

/** The scorecard's structural rules. Each finding fails the build, like every other copy-gate finding. */
export function lintScorecard(s: Scorecard): LintFinding[] {
  const out = detailFindings(s);
  const seen = new Set<string>();
  s.tiles.forEach((t, i) => {
    const at = `scorecard.tiles[${i}]`;
    if (!TILE_ID.test(t.id)) out.push({ rule: "scorecard-tile", field: `${at}.id`, match: t.id, message: "A tile id is a catalogue row id, kebab-case." });
    else if (seen.has(t.id)) out.push({ rule: "scorecard-tile", field: `${at}.id`, match: t.id, message: "A tile appears once." });
    seen.add(t.id);
    if (!t.label.trim()) out.push({ rule: "scorecard-tile", field: `${at}.label`, match: "", message: "A tile needs a label the client reads." });
    if (t.status === "starting") {
      if (!t.startsWhen?.trim()) out.push({ rule: "scorecard-starting", field: `${at}.startsWhen`, match: t.id, message: "A starting tile says what has to happen before its number shows." });
      if (t.value !== null || t.previous !== null) out.push({ rule: "scorecard-starting", field: `${at}.value`, match: t.id, message: "A starting tile shows no number: value and previous are null." });
    } else {
      if (t.value === null || !Number.isFinite(t.value)) out.push({ rule: "scorecard-measured", field: `${at}.value`, match: t.id, message: "A measured tile has a number. Mark it starting until the reader is live." });
      if (t.previous !== null && !Number.isFinite(t.previous)) out.push({ rule: "scorecard-measured", field: `${at}.previous`, match: t.id, message: "previous is a number, or null when there is no fair comparison." });
      if (t.previous !== null && (t.previousDaysCovered == null || !Number.isInteger(t.previousDaysCovered))) out.push({ rule: "scorecard-measured", field: `${at}.previousDaysCovered`, match: t.id, message: "A tile compared with last month says how many days last month's figure covers, so missing days never read as a drop." });
      if (t.daysCovered === null || !Number.isInteger(t.daysCovered) || t.daysCovered < 1) out.push({ rule: "scorecard-measured", field: `${at}.daysCovered`, match: t.id, message: "A measured tile says how many days it covers." });
      if (t.matched && (t.previous === null || !Number.isFinite(t.matched.value) || !Number.isFinite(t.matched.previous) || !Number.isInteger(t.matched.days) || t.matched.days < 1 ||
          t.matched.days !== Math.min(t.daysCovered ?? 0, t.previousDaysCovered ?? 0))) {
        out.push({ rule: "scorecard-measured", field: `${at}.matched`, match: t.id, message: "The matched figures cover the days both months have: as many as the shorter of the two." });
      }
    }
    if (t.refunded !== undefined && (t.unit !== "pounds" || t.status !== "measured" || !Number.isFinite(t.refunded) || t.refunded < 0)) {
      out.push({ rule: "scorecard-measured", field: `${at}.refunded`, match: t.id, message: "Refunds are a figure in pounds, zero or more, on a measured money tile." });
    }
    if (tileNeedsAction(t) && t.actions.length === 0) {
      const why = tileFalling(t) ? `fell from ${t.previous} to ${t.value}` : `is weak: ${t.weak}`;
      out.push({ rule: "scorecard-no-action", field: `${at}.actions`, match: t.id, message: `"${t.label}" ${why}, and says nothing about what happens next. Add an action owned by us, together or you, drawn from this client's evidence.` });
    }
    t.actions.forEach((a, j) => {
      if (!a.text.trim()) out.push({ rule: "scorecard-tile", field: `${at}.actions[${j}].text`, match: "", message: "An action says what happens, in one sentence." });
      if (a.ask !== undefined && !TILE_ID.test(a.ask)) out.push({ rule: "scorecard-tile", field: `${at}.actions[${j}].ask`, match: a.ask, message: "An ask is named in kebab-case, for example review-replies." });
    });
  });
  const asks = s.tiles.flatMap((t) => t.actions.filter(isAsk));
  if (asks.length > 1) out.push({ rule: "scorecard-one-ask", field: "scorecard.tiles", match: String(asks.length), message: "One ask: at most one action is an ask (an ask name or a button)." });
  if (!s.lead.length || s.lead.length > MAX_LEAD_TILES) out.push({ rule: "scorecard-lead", field: "scorecard.lead", match: String(s.lead.length), message: `One to ${MAX_LEAD_TILES} big numbers lead the email.` });
  if (new Set(s.lead).size !== s.lead.length) out.push({ rule: "scorecard-lead", field: "scorecard.lead", match: s.lead.join(", "), message: "A tile leads once." });
  for (const id of s.lead) {
    if (!seen.has(id)) out.push({ rule: "scorecard-lead", field: "scorecard.lead", match: id, message: `The lead names ${id}, which is not a tile on this scorecard.` });
  }
  if (!s.ownerGoal.trim()) out.push({ rule: "scorecard-lead", field: "scorecard.ownerGoal", match: "", message: "The lead numbers follow the owner's goal, so the scorecard carries it." });
  return out;
}
