import { describe, expect, it } from "vitest";
import { buildBriefing, BriefingLintError } from "../build";
import { sha256Hex } from "../hash";
import { lintBriefing, readableFields } from "../lint";
import { lintScorecard, tileArrow, tileFalling, tileNeedsAction, tileTrend } from "../scorecard";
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

  it("has one ask, on the review replies", () => {
    const asks = fixture().input.scorecard!.tiles.flatMap((t) => t.actions.filter((a) => a.button).map((a) => ({ id: t.id, owner: a.owner })));
    expect(asks).toEqual([{ id: "reviews-unreplied", owner: "together" }]);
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
    const { briefing } = buildBriefing(fixture().input, fixture().config);
    expect(readableFields(briefing).some(([field]) => field === "scorecard.tiles[9].actions[0].button.label")).toBe(true);
  });

  it("fails the build when a falling tile loses its actions", () => {
    const f = fixture();
    f.input.scorecard!.tiles.find((t) => t.id === "reviews-new")!.actions = [];
    expect(() => buildBriefing(f.input, f.config)).toThrow(/scorecard-no-action/);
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
