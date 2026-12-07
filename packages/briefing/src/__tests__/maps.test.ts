import { describe, expect, it } from "vitest";
import { buildBriefing } from "../build";
import { lintText } from "../lint";
import { MAPS_MAX_AGE_DAYS, MAPS_NOISE_SPOTS, mapsArea, mapsLine, mapsSummary, mapsWhen } from "../maps";
import type { MapsGrid } from "../types";
import { config, input } from "./helpers";

// A barber's grid of 1 December 2026, as the audit counted it (7 by 7 around the shop).
const december: MapsGrid = {
  date: "2026-12-01",
  kind: "shop",
  points: 49,
  phrases: [
    { phrase: "barber", answered: 49, top3: 1 },
    { phrase: "barbers near me", answered: 49, top3: 2 },
    { phrase: "skin fade", answered: 49, top3: 3 },
  ],
};
const november: MapsGrid = { ...december, date: "2026-11-02", phrases: [{ phrase: "barber", answered: 49, top3: 1 }, { phrase: "barbers near me", answered: 49, top3: 4 }, { phrase: "skin fade", answered: 49, top3: 0 }] };
const SEND = "2026-12-06T09:00:00Z";

describe("Maps tile", () => {
  it("says, per phrase, at how many measured spots the client is in the top three", () => {
    const r = mapsSummary({ latest: december }, SEND);
    expect(r.flags).toEqual([]);
    expect(r.maps?.phrases.map((p) => p.line)).toEqual([
      `For 'barber', you show in Google's top three on the map at 1 of 49 spots around your shop.`,
      `For 'barbers near me', you show in Google's top three on the map at 2 of 49 spots around your shop.`,
      `For 'skin fade', you show in Google's top three on the map at 3 of 49 spots around your shop.`,
    ]);
    expect(r.maps?.smallPrint).toBe("We searched Google Maps from 49 spots around your shop on 1 December.");
    expect(r.maps?.phrases.every((p) => p.was === undefined)).toBe(true);
  });

  it("never speaks of a shop to a business whose customers do not visit", () => {
    const r = mapsSummary({ latest: { ...december, premises: false } }, SEND);
    expect(r.maps?.phrases[0]?.line).toBe(`For 'barber', you show in Google's top three on the map at 1 of 49 spots around you.`);
    expect(r.maps?.smallPrint).toBe("We searched Google Maps from 49 spots around you on 1 December.");
    expect(JSON.stringify(r)).not.toMatch(/your shop/);
    expect(mapsArea({ kind: "shop", premises: true })).toBe("around your shop");
  });

  it("gives the change since last month, and never writes a previous nought as 0", () => {
    const lines = mapsSummary({ latest: december, previous: november }, SEND).maps!.phrases.map((p) => p.line);
    expect(lines[0]).toBe(`For 'barber', you show in Google's top three on the map at 1 of 49 spots around your shop, the same as last month.`);
    expect(lines[1]).toBe(`For 'barbers near me', you show in Google's top three on the map at 2 of 49 spots around your shop, down from 4 last month.`);
    expect(lines[2]).toBe(`For 'skin fade', you show in Google's top three on the map at 3 of 49 spots around your shop, up from none last month.`);
    for (const l of lines) expect(l).not.toMatch(/\b0\b/);
  });

  it("calls a change of one spot about the same: two grids on the same day differed by that much", () => {
    expect(MAPS_NOISE_SPOTS).toBe(1);
    const at = (top3: number, was: number) => mapsLine({ phrase: "barber", top3, spots: 49, was }, "around your shop", "last month");
    expect(at(2, 1)).toBe(`For 'barber', you show in Google's top three on the map at 2 of 49 spots around your shop, about the same as last month.`);
    expect(at(1, 2)).toContain("about the same as last month");
    expect(at(1, 0)).toContain("about the same as last month");
    expect(at(0, 1)).toBe(`For 'barber', you did not show in Google's top three on the map at any of the 49 spots around your shop, about the same as last month.`);
    expect(at(3, 1)).toContain("up from 1 last month");
    expect(at(1, 3)).toContain("down from 3 last month");
  });

  it("names the date when the earlier grid is not from the month before", () => {
    expect(mapsWhen("2026-12-07", "2026-12-01")).toBe("on 1 December");
    expect(mapsWhen("2027-01-04", "2026-12-07")).toBe("last month");
    expect(mapsWhen("2027-01-04", "2026-10-05")).toBe("on 5 October");
  });

  it("compares only like with like: a different shape or a different count of measured spots gives no change", () => {
    const towns: MapsGrid = { ...november, kind: "towns", points: 49 };
    expect(mapsSummary({ latest: december, previous: towns }, SEND).maps!.phrases.every((p) => p.was === undefined)).toBe(true);
    const smaller: MapsGrid = { ...november, points: 25 };
    expect(mapsSummary({ latest: december, previous: smaller }, SEND).maps!.phrases.every((p) => p.was === undefined)).toBe(true);
    const gaps: MapsGrid = { ...november, phrases: november.phrases.map((p) => ({ ...p, answered: 47 })) };
    expect(mapsSummary({ latest: december, previous: gaps }, SEND).maps!.phrases.every((p) => p.was === undefined)).toBe(true);
  });

  it("counts only the spots that answered, and leaves a phrase with none off the tile with a flag", () => {
    const r = mapsSummary({ latest: { ...december, phrases: [{ phrase: "barber", answered: 46, top3: 1 }, { phrase: "skin fade", answered: 0, top3: 0 }] } }, SEND);
    expect(r.maps?.phrases.map((p) => p.line)).toEqual([`For 'barber', you show in Google's top three on the map at 1 of 46 spots around your shop.`]);
    expect(r.flags.map((f) => f.code)).toEqual(["maps-left-out"]);
  });

  it("is left out whole when no phrase was measured, when the grid is stale, or dated after the send", () => {
    expect(mapsSummary({ latest: { ...december, phrases: [{ phrase: "barber", answered: 0, top3: 0 }] } }, SEND).maps).toBeUndefined();
    const stale = mapsSummary({ latest: { ...december, date: "2026-10-01" } }, SEND);
    expect(stale.maps).toBeUndefined();
    expect(stale.flags[0]?.message).toContain(`limit is ${MAPS_MAX_AGE_DAYS}`);
    expect(mapsSummary({ latest: { ...december, date: "2026-12-09" } }, SEND).maps).toBeUndefined();
    expect(mapsSummary(undefined, SEND)).toEqual({ flags: [] });
  });

  it("a real nought is said in words, never as a 0", () => {
    const line = mapsSummary({ latest: { ...december, phrases: [{ phrase: "barber", answered: 49, top3: 0 }] } }, SEND).maps!.phrases[0]!.line;
    expect(line).toBe(`For 'barber', you did not show in Google's top three on the map at any of the 49 spots around your shop.`);
  });

  it("speaks of the towns a business that travels covers", () => {
    expect(mapsArea({ kind: "towns", towns: ["Sale", "Hale", "Altrincham"] })).toBe("around Sale, Hale and Altrincham");
    expect(mapsArea({ kind: "towns", towns: ["A", "B", "C", "D"] })).toBe("across the 4 towns you cover");
    const r = mapsSummary({ latest: { date: "2026-12-01", kind: "towns", points: 27, towns: ["Sale", "Hale", "Altrincham"], phrases: [{ phrase: "electrician", answered: 27, top3: 5 }] } }, SEND);
    expect(r.maps?.phrases[0]?.line).toBe(`For 'electrician', you show in Google's top three on the map at 5 of 27 spots around Sale, Hale and Altrincham.`);
    expect(r.maps?.smallPrint).toBe("We searched Google Maps from 27 spots around Sale, Hale and Altrincham on 1 December.");
  });

  it("keeps public rivals only where a complete shop grid and the comparison agree", () => {
    const rival = { name: "Local shop", rating: 4.8, reviews: 31, top3: 7 };
    const phrase = {
      phrase: "barber", answered: 9, top3: 1,
      ranks: [[null, 8, null], [null, 2, 6], [null, null, 15]],
      rivals: [{ ...rival, unused: true }],
    };
    const latest: MapsGrid = { ...december, points: 9, phrases: [phrase] };
    expect(mapsSummary({ latest }, SEND).maps?.phrases[0]?.rivals).toEqual([rival]);
    expect(mapsSummary({ latest: { ...latest, kind: "towns" } }, SEND).maps?.phrases[0]?.rivals).toBeUndefined();
    const invalid = { ...latest, phrases: [{ ...phrase, rivals: [{ ...rival, top3: 1 }] }] };
    expect(mapsSummary({ latest: invalid }, SEND).maps?.phrases[0]?.rivals).toBeUndefined();
  });

  it("every word on the tile passes the copy gate, and the supplier's name would not", () => {
    const m = mapsSummary({ latest: december, previous: november }, SEND).maps!;
    for (const t of [...m.phrases.map((p) => p.line), m.meaning, m.smallPrint, m.helps]) expect(lintText(t, "maps")).toEqual([]);
    expect(lintText("Measured with DataForSEO.", "maps").map((f) => f.rule)).toEqual(["jargon"]);
    expect(lintText("You are in the map pack.", "maps").map((f) => f.rule)).toEqual(["jargon"]);
  });
});

describe("Maps in the built briefing", () => {
  const period = { start: "2026-11-01", end: "2026-11-30", sendAt: SEND };

  it("carries health.maps when the input has a grid, and the health section shows", () => {
    const b = buildBriefing(input({ period, maps: { latest: december, previous: november } }), config()).briefing;
    expect(b.health.maps?.phrases).toHaveLength(3);
    expect(b.sections).toContain("health");
  });

  it("without a grid the briefing is exactly what it was", () => {
    const without = buildBriefing(input({ period }), config());
    expect(without.briefing.health.maps).toBeUndefined();
    expect("maps" in without.briefing.health).toBe(false);
    expect(without.flags.some((f) => f.code === "maps-left-out")).toBe(false);
  });

  it("a stale grid only flags the preview", () => {
    const r = buildBriefing(input({ period, maps: { latest: { ...december, date: "2026-09-01" } } }), config());
    expect(r.briefing.health.maps).toBeUndefined();
    expect(r.flags.map((f) => f.code)).toContain("maps-left-out");
  });
});
