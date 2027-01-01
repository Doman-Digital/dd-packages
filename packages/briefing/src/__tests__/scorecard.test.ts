import { describe, expect, it } from "vitest";
import { buildBriefing, BriefingLintError } from "../build";
import { sha256Hex } from "../hash";
import { lintBriefing, readableFields } from "../lint";
import { mapsRanksProblem } from "../maps";
import { isAsk, lintScorecard, tileArrow, tileFalling, tileNeedsAction, tileTrend } from "../scorecard";
import type { ClientConfig, RawInput, Scorecard, ScorecardTile } from "../types";
import client01 from "./fixtures/all-clients/client-01.json";
import november from "./fixtures/scorecard/client-08-november.json";

// A barber shop's November mock, signed off on 4 December 2026, in the scorecard contract (DOM-19274), redacted.
const fixture = () => structuredClone(november) as unknown as { input: RawInput; config: ClientConfig };

const measured = (over: Partial<ScorecardTile> = {}): ScorecardTile => ({
  id: "gbp-directions",
  label: "asked Google for directions",
  status: "measured",
  value: 135,
  previous: 166,
  daysCovered: 28,
  previousDaysCovered: 28,
  actions: [],
  ...over,
});

const card = (tiles: ScorecardTile[], over: Partial<Scorecard> = {}): Scorecard => ({
  ownerGoal: "More bookings for fades and cuts, especially midweek",
  window: { start: "2026-11-01", end: "2026-11-28", previousStart: "2026-10-01", previousEnd: "2026-10-28" },
  lead: [tiles[0]!.id],
  tiles,
  ...over,
});

const rules = (s: Scorecard) => lintScorecard(s).map((f) => f.rule);

describe("an input without a scorecard", () => {
  it("builds byte for byte as before, with no scorecard key", () => {
    const f = structuredClone(client01) as unknown as { input: RawInput; config: ClientConfig; expectedHash: string };
    const built = buildBriefing(f.input, f.config);
    expect(built.briefing).not.toHaveProperty("scorecard");
    const result = { ...built, flags: built.flags.filter((flag) => flag.code !== "long-line") };
    expect(sha256Hex(JSON.stringify(result))).toBe(f.expectedHash);
  });
});

describe("the signed-off November fixture", () => {
  it("carries measured visit and review detail and refuses mismatched counts", () => {
    const f = fixture();
    const report = f.input.scorecard!;
    report.details = {
      visits: {
        sources: [{ label: "Instagram", count: 382 }, { label: "Source unknown", count: 1775 }],
        devices: [{ label: "Phone", count: 1873 }, { label: "Computer or tablet", count: 284 }],
        pages: [{ label: "Homepage", count: 2063 }],
      },
      reviews: [{ month: "2026-11", count: 51, replied: 12 }],
    };
    expect(buildBriefing(f.input, f.config).briefing.scorecard!.details).toEqual(report.details);
    report.details.visits!.sources[0]!.count++;
    report.details.reviews![0]!.replied = 52;
    expect(lintScorecard(report).filter(({ rule }) => rule === "scorecard-details").map(({ field }) => field))
      .toEqual(["scorecard.details.visits.sources", "scorecard.details.reviews"]);
  });

  it("lets the legal pages' fixed label say cookies, and no other label say jargon", () => {
    const f = fixture();
    const report = f.input.scorecard!;
    report.details = {
      visits: {
        sources: [{ label: "Instagram", count: 382 }, { label: "Source unknown", count: 1775 }],
        devices: [{ label: "Phone", count: 1873 }, { label: "Computer or tablet", count: 284 }],
        pages: [{ label: "Homepage", count: 2063 }, { label: "Terms, privacy and cookies", count: 31 }],
      },
    };
    expect(buildBriefing(f.input, f.config).briefing.scorecard!.details!.visits!.pages[1]!.label).toBe("Terms, privacy and cookies");
    report.details.visits!.pages[1]!.label = "Analytics";
    expect(() => buildBriefing(f.input, f.config)).toThrow(/scorecard\.details\.visits\.pages\[1\]\.label/);
  });

  it("accepts the approved headline when the measured fall is the only news", () => {
    const f = fixture();
    f.input.entries = [];
    const { briefing } = buildBriefing(f.input, f.config);
    expect(briefing.changes).toEqual([]);
    expect(briefing.headline).toBe("Quieter November: fewer directions and website taps");
  });

  it.each(["Quieter November: fewer things", "More directions"])(
    "still rejects an unsupported headline: %s",
    (headline) => {
      const f = fixture();
      f.input.entries = [];
      f.config.headline = headline;
      expect(() => buildBriefing(f.input, f.config)).toThrow(/headline-specific/);
    },
  );

  it("still rejects a decline when the two measurements cover different numbers of days", () => {
    const f = fixture();
    f.input.entries = [];
    f.config.headline = "Fewer directions";
    const directions = f.input.scorecard!.tiles.find((tile) => tile.id === "gbp-directions")!;
    directions.previousDaysCovered = directions.daysCovered! - 1;
    expect(() => buildBriefing(f.input, f.config)).toThrow(/headline-specific/);
  });

  it("builds clean through the copy gate and carries the scorecard as the reader built it", () => {
    const f = fixture();
    const { briefing } = buildBriefing(f.input, f.config);
    expect(briefing.scorecard).toEqual(f.input.scorecard);
    expect(lintBriefing(briefing)).toEqual([]);
    expect(briefing.scorecard!.lead).toEqual(["gbp-directions", "gbp-website-taps", "reviews-new"]);
    expect(briefing.health.visits?.sessions).toBe(2157);
    expect(briefing.changes.map((c) => c.title).sort()).toEqual(["New homepage, live 18 November", "Sharper homepage video", "Steadier photos on phones"]);
    expect(briefing.maintenanceCount).toBe(22);
  });

  it("draws the mock's arrows on any move, and asks for an action only past the noise", () => {
    const tiles = new Map(fixture().input.scorecard!.tiles.map((t) => [t.id, t]));
    for (const id of ["gbp-directions", "gbp-website-taps", "reviews-new", "search-clicks", "search-shown"]) expect(tileArrow(tiles.get(id)!)).toBe("down");
    for (const id of ["gbp-directions", "gbp-website-taps", "reviews-new", "search-clicks"]) expect(tileFalling(tiles.get(id)!)).toBe(true);
    // 1,459 from 1,495: the mock draws ▼, but a 2% move is inside the noise, so it needs no action.
    expect(tileTrend(tiles.get("search-shown")!)).toBe("flat");
    expect(tileFalling(tiles.get("search-shown")!)).toBe(false);
    expect(tileArrow(tiles.get("visits")!)).toBeNull();
    expect(tileTrend(tiles.get("visits")!)).toBeNull();
    expect(tileTrend(tiles.get("bookings")!)).toBeNull();
  });

  it("has one ask, on the review replies, by name: the relay mints its link", () => {
    const asks = fixture().input.scorecard!.tiles.flatMap((t) => t.actions.filter(isAsk).map((a) => ({ id: t.id, owner: a.owner, ask: a.ask, button: a.button })));
    expect(asks).toEqual([{ id: "reviews-unreplied", owner: "together", ask: "review-replies", button: undefined }]);
  });

  it("keeps rankings starting until the position check passes (DOM-19165 item 0)", () => {
    const positions = fixture().input.scorecard!.tiles.find((t) => t.id === "search-positions")!;
    expect(positions.status).toBe("starting");
  });

  it("puts every tile sentence through the copy gate", () => {
    const f = fixture();
    // copy-ok: the em dash and the jargon are the point; the gate must refuse them.
    f.input.scorecard!.tiles[0]!.actions[0]!.text = "We deploy a fix — then report back.";
    expect(() => buildBriefing(f.input, f.config)).toThrow(BriefingLintError);
    const f2 = fixture();
    f2.input.scorecard!.tiles[9]!.actions[0]!.button = { label: "Yes, start", url: "https://review.example/approve/a" };
    const { briefing } = buildBriefing(f2.input, f2.config);
    expect(readableFields(briefing).some(([field]) => field === "scorecard.tiles[9].actions[0].button.label")).toBe(true);
  });

  it("fails the build when a falling tile loses its actions", () => {
    const f = fixture();
    f.input.scorecard!.tiles.find((t) => t.id === "reviews-new")!.actions = [];
    expect(() => buildBriefing(f.input, f.config)).toThrow(/scorecard-no-action/);
  });
});

describe("the Maps grid picture (ranks)", () => {
  const barber = [
    [null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null],
    [null, 19, 19, null, null, null, null],
    [null, 15, 4, 1, null, null, null],
    [null, 20, 7, 4, 14, null, null],
    [16, 19, 10, 5, 11, null, null],
    [null, null, null, null, null, null, null],
  ];

  it("leaves a briefing without ranks byte for byte as before (hash pinned from the build before ranks existed)", () => {
    const f = fixture();
    for (const p of f.input.maps!.latest.phrases) delete p.ranks;
    // The pin was taken when the fixture's ask was a button; put that action back exactly as it was.
    const ask = f.input.scorecard!.tiles.find((t) => t.id === "reviews-unreplied")!.actions[0]!;
    delete ask.ask;
    ask.button = { label: "Yes, start", url: "https://review.example/approve/client-08-review-replies" };
    const built = buildBriefing(f.input, f.config);
    expect(sha256Hex(JSON.stringify(built))).toBe("8cae4f25dba0ae2341259ba23598defc9242d1d4a1e5ad4785453faeb6eff1b8");
    expect(built.briefing.health.maps!.phrases.some((p) => "ranks" in p)).toBe(false);
  });

  it("carries the signed-off barber grid to the tile, and only for the phrase that has one", () => {
    const f = fixture();
    expect(f.input.maps!.latest.phrases[0]!.ranks).toEqual(barber);
    const { briefing, flags } = buildBriefing(f.input, f.config);
    const [first, ...rest] = briefing.health.maps!.phrases;
    expect(first!.ranks).toEqual(barber);
    expect(first!.ranks![3]![3]).toBe(1);
    for (const p of rest) expect(p).not.toHaveProperty("ranks");
    expect(flags.filter((x) => x.code === "maps-left-out")).toEqual([]);
  });

  it.each([
    ["an even size", barber.slice(0, 6).map((r) => r.slice(0, 6)), "odd-sized"],
    ["a ragged row", barber.map((r, i) => (i === 2 ? r.slice(0, 6) : r)), "not square"],
    ["a cell past 20", barber.map((r, i) => (i === 0 ? [21, ...r.slice(1)] : r)), "position from 1 to 20"],
    ["a fraction", barber.map((r, i) => (i === 0 ? [2.5, ...r.slice(1)] : r)), "position from 1 to 20"],
    ["a top three the count does not have", barber.map((r, i) => (i === 0 ? [2, ...r.slice(1)] : r)), "the count says 1"],
  ])("leaves off a grid with %s, keeps the count and flags it", (_, ranks, why) => {
    const f = fixture();
    f.input.maps!.latest.phrases[0]!.ranks = ranks as (number | null)[][];
    const { briefing, flags } = buildBriefing(f.input, f.config);
    expect(briefing.health.maps!.phrases[0]).not.toHaveProperty("ranks");
    expect(briefing.health.maps!.phrases[0]!.top3).toBe(1);
    expect(flags.some((x) => x.code === "maps-left-out" && x.message.includes(why))).toBe(true);
  });

  it("asks for one cell per planned spot", () => {
    expect(mapsRanksProblem(barber, 25, 1)).toMatch(/49 cells for 25 planned spots/);
    expect(mapsRanksProblem(barber, 49, 1)).toBeNull();
  });
});

describe("tileTrend", () => {
  it.each([
    [135, 166, "down"],
    [24, 26, "flat"],
    [991, 979, "flat"],
    [260, 221, "up"],
    [449, 406, "up"],
    [8, 6, "flat"],
    [2, 2, "flat"],
    [6342, 4733, "up"],
  ] as const)("%i against %i is %s, as in the November drafts", (value, previous, trend) => {
    expect(tileTrend(measured({ value, previous }))).toBe(trend);
  });

  it("gives no arrow when the two months cover different days: missing last days are never a drop", () => {
    const tile = measured({ value: 100, previous: 140, daysCovered: 25, previousDaysCovered: 28 });
    expect(tileTrend(tile)).toBeNull();
    expect(tileFalling(tile)).toBe(false);
    expect(lintScorecard(card([tile]))).toEqual([]);
  });

  it("gives no arrow without a previous figure", () => {
    expect(tileTrend(measured({ previous: null }))).toBeNull();
  });

  it("reads a position the right way round: lower is better", () => {
    expect(tileFalling(measured({ value: 20, previous: 6, better: "lower", unit: "position" }))).toBe(true);
    expect(tileFalling(measured({ value: 6, previous: 20, better: "lower", unit: "position" }))).toBe(false);
  });
});

describe("whole months of different lengths (matched days)", () => {
  // December's 31 days beside November's 30: the client reads the whole months, the arrow is judged on days 1 to 30 of each.
  const months = (value: number, previous: number, matched?: [number, number]) =>
    measured({ value, previous, daysCovered: 31, previousDaysCovered: 30, ...(matched ? { matched: { value: matched[0], previous: matched[1], days: 30 } } : {}) });

  it("judges the move on the days both months have", () => {
    expect([tileArrow(months(400, 300, [385, 300])), tileTrend(months(400, 300, [385, 300]))]).toEqual(["up", "up"]);
    expect([tileArrow(months(200, 300, [195, 300])), tileFalling(months(200, 300, [195, 300]))]).toEqual(["down", true]);
    expect(tileTrend(months(300, 310, [298, 310]))).toBe("flat");
  });

  it("never lets an arrow contradict the two whole-month numbers beside it", () => {
    // 31 days beat 30 only by being longer: level, never up and never a fall that needs an action.
    expect([tileArrow(months(310, 305, [300, 305])), tileFalling(months(310, 305, [300, 305]))]).toEqual(["same", false]);
    // March's 31 days against February's 28: the matched fall is past the noise, but the client reads a rise.
    const march = measured({ value: 305, previous: 300, daysCovered: 31, previousDaysCovered: 28, matched: { value: 265, previous: 300, days: 28 } });
    expect([tileArrow(march), tileTrend(march), tileNeedsAction(march)]).toEqual(["same", "flat", false]);
    // A shorter month after a longer one, February against January.
    const february = measured({ value: 280, previous: 300, daysCovered: 28, previousDaysCovered: 31, matched: { value: 280, previous: 270, days: 28 } });
    expect(tileArrow(february)).toBe("same");
  });

  it("still gives no comparison without the matched figures, and ignores them when the months are the same length", () => {
    expect(tileArrow(months(400, 300))).toBeNull();
    expect(tileArrow(measured({ matched: { value: 9, previous: 1, days: 28 } }))).toBe("down");
  });

  it("asks for the matched figures over exactly the shorter month's days", () => {
    expect(rules(card([months(400, 300, [385, 300])]))).toEqual([]);
    const wrong = months(400, 300, [385, 300]);
    expect(rules(card([{ ...wrong, matched: { ...wrong.matched!, days: 31 } }]))).toEqual(["scorecard-measured"]);
    expect(rules(card([{ ...wrong, previous: null }]))).toEqual(["scorecard-measured"]);
  });
});

describe("lintScorecard", () => {
  it("fails a falling tile with no actions", () => {
    expect(rules(card([measured()]))).toEqual(["scorecard-no-action"]);
  });

  it("fails a weak tile with no actions, even when it did not fall", () => {
    const weak = measured({ id: "reviews-unreplied", label: "reviews waiting for a reply", value: 169, previous: null, weak: "169 of 228 have no reply" });
    expect(tileNeedsAction(weak)).toBe(true);
    expect(rules(card([weak]))).toEqual(["scorecard-no-action"]);
  });

  it("passes a falling tile once it says what happens next", () => {
    expect(rules(card([measured({ actions: [{ owner: "us", text: "We find out why directions fell, then report back." }] })]))).toEqual([]);
  });

  it("passes a flat or rising tile with no actions", () => {
    expect(rules(card([measured({ value: 160 })]))).toEqual([]);
    expect(rules(card([measured({ value: 200 })]))).toEqual([]);
  });

  it("asks a starting tile for its starts-when line and no number", () => {
    const tile: ScorecardTile = { id: "bookings", label: "bookings", status: "starting", value: null, previous: null, daysCovered: null, actions: [] };
    expect(rules(card([tile]))).toEqual(["scorecard-starting"]);
    expect(rules(card([{ ...tile, startsWhen: "once you let us see your bookings", value: 4 }]))).toEqual(["scorecard-starting"]);
    expect(rules(card([{ ...tile, startsWhen: "once you let us see your bookings" }]))).toEqual([]);
  });

  it("asks a measured tile for a number and the days it covers", () => {
    expect(rules(card([measured({ value: null, previous: null })]))).toEqual(["scorecard-measured"]);
    expect(rules(card([measured({ value: 160, daysCovered: null })]))).toEqual(["scorecard-measured"]);
  });

  it("holds refunds to a measured money tile, never below zero", () => {
    const money = measured({ unit: "pounds", value: 2193.2, previous: 1511.9, refunded: 30 });
    expect(rules(card([money]))).toEqual([]);
    expect(rules(card([{ ...money, refunded: -1 }]))).toEqual(["scorecard-measured"]);
    expect(rules(card([{ ...money, unit: "count" }]))).toEqual(["scorecard-measured"]);
  });

  it("asks a compared tile for the days last month covers, so the missing-days guard always runs", () => {
    expect(rules(card([measured({ value: 160, previousDaysCovered: undefined })]))).toEqual(["scorecard-measured"]);
    expect(rules(card([measured({ value: 160, previous: null, previousDaysCovered: undefined })]))).toEqual([]);
  });

  it("draws an arrow on any move, and none without a fair comparison", () => {
    expect(tileArrow(measured({ value: 1459, previous: 1495 }))).toBe("down");
    expect(tileArrow(measured({ value: 991, previous: 979 }))).toBe("up");
    expect(tileArrow(measured({ value: 2, previous: 2 }))).toBe("same");
    expect(tileArrow(measured({ value: 100, previous: 140, daysCovered: 25 }))).toBeNull();
  });

  it("allows one ask", () => {
    const button = { label: "Yes, start", url: "https://review.example/approve/a" };
    const a = measured({ id: "a", value: 1, previous: null, actions: [{ owner: "together", text: "We write the replies. You post them.", button }] });
    const b = measured({ id: "b", value: 1, previous: null, actions: [{ owner: "you", text: "Add five photos.", button }] });
    expect(rules(card([a, b], { lead: ["a"] }))).toEqual(["scorecard-one-ask"]);
  });

  it("counts a named ask as the ask, alone or beside a button", () => {
    const named = (id: string, ask: string) => measured({ id, value: 1, previous: null, actions: [{ owner: "together", text: "We write the replies. You post them.", ask }] });
    expect(rules(card([named("a", "review-replies")]))).toEqual([]);
    expect(rules(card([named("a", "review-replies"), named("b", "photos")], { lead: ["a"] }))).toEqual(["scorecard-one-ask"]);
    const button = measured({ id: "b", value: 1, previous: null, actions: [{ owner: "you", text: "Add five photos.", button: { label: "Yes", url: "https://review.example/x" } }] });
    expect(rules(card([named("a", "review-replies"), button], { lead: ["a"] }))).toEqual(["scorecard-one-ask"]);
    expect(rules(card([named("a", "Review Replies")]))).toEqual(["scorecard-tile"]);
  });

  it("checks the lead: one to three tiles on this scorecard, each once", () => {
    const tiles = ["a", "b", "c", "d"].map((id) => measured({ id, value: 1, previous: null }));
    expect(rules(card(tiles, { lead: [] }))).toEqual(["scorecard-lead"]);
    expect(rules(card(tiles, { lead: ["a", "b", "c", "d"] }))).toEqual(["scorecard-lead"]);
    expect(rules(card(tiles, { lead: ["a", "a"] }))).toEqual(["scorecard-lead"]);
    expect(rules(card(tiles, { lead: ["z"] }))).toEqual(["scorecard-lead"]);
  });

  it("checks each tile id is catalogue-shaped and appears once", () => {
    const t = measured({ value: 1, previous: null });
    expect(rules(card([{ ...t, id: "Bad Id" }]))).toEqual(["scorecard-tile"]);
    expect(rules(card([t, t]))).toEqual(["scorecard-tile"]);
  });
});
