/** The SQL against a real D1: what is stored, what an event costs, the cap and the signed read. */
// @ts-expect-error the module exists only inside workerd
import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { READ_SCHEME } from "../contract.js";
import { handleJourney, SQL, type JourneyDatabase } from "../worker.js";

interface TestDatabase extends JourneyDatabase {
  batch(statements: unknown[]): Promise<{ meta: { rows_written: number } }[]>;
}

const db = (env as { JOURNEYS: TestDatabase }).JOURNEYS;
const HOST = "www.example.co.uk";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const DAY = "2026-12-04";
const TOMORROW = () => new Date("2026-12-05T03:00:00Z");

let publicKey = "";
let privateKey: CryptoKey;

const base64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));

const options = (extra: { dailyCap?: number; now?: () => Date } = {}) => ({ hosts: [HOST], now: () => new Date(`${DAY}T10:00:00Z`), readKey: publicKey, ...extra });

const send = (body: unknown, extra: { dailyCap?: number } = {}) =>
  handleJourney(
    new Request(`https://${HOST}/api/j`, { method: "POST", body: JSON.stringify(body), headers: { Origin: `https://${HOST}`, "User-Agent": PHONE } }),
    db,
    options(extra),
  );

async function ask(day: string, { host = HOST, signedDay = day, age = 0, cap }: { host?: string; signedDay?: string; age?: number; cap?: number } = {}) {
  const time = String(Math.floor(TOMORROW().getTime() / 1000) - age);
  const signature = await crypto.subtle.sign({ name: "Ed25519" }, privateKey, new TextEncoder().encode([READ_SCHEME, host, signedDay, time].join("\n")));
  const request = new Request(`https://${HOST}/api/j?day=${day}`, { headers: { Authorization: `DD-Journeys t=${time},sig=${base64(signature)}` } });
  return handleJourney(request, db, options({ now: TOMORROW, ...(cap === undefined ? {} : { dailyCap: cap }) }));
}

const stored = async () => (await db.prepare("SELECT * FROM journeys ORDER BY kind, page").all<Record<string, unknown>>()).results;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  privateKey = pair.privateKey;
  publicKey = base64((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
});

beforeEach(async () => {
  await db.prepare("DROP TABLE IF EXISTS journeys").run();
});

describe("daily totals in D1", () => {
  it("makes its own table and keeps one row per total, never one per event", async () => {
    for (let i = 0; i < 3; i++) expect((await send({ k: "tap", p: "/", t: "call" })).status).toBe(204);
    expect(await stored()).toEqual([
      { day: DAY, kind: "_hits", page: "", detail: "", source: "", tag: "", n: 3 },
      { day: DAY, kind: "tap", page: "/", detail: "call", source: "", tag: "", n: 3 },
    ]);
  });

  it("writes two rows for an event, one for the event that fills the cap's marker, then nothing", async () => {
    await db.prepare(SQL.create).run();
    const written: number[] = [];
    for (let i = 0; i < 5; i++) {
      const results = await db.batch([db.prepare(SQL.tally).bind(DAY, 2), db.prepare(SQL.add).bind(DAY, "view", "/", "", "", "", 2)]);
      written.push(results.reduce((sum, result) => sum + result.meta.rows_written, 0));
    }
    expect(written).toEqual([2, 2, 1, 0, 0]);
    expect((await stored()).map((row) => row.n)).toEqual([3, 2]);
  });

  it("stops counting at the cap and says so when the day is read", async () => {
    for (let i = 0; i < 6; i++) await send({ k: "view", p: `/p${i}` }, { dailyCap: 3 });
    const day = (await (await ask(DAY, { cap: 3 })).json()) as { capped: boolean; rows: unknown[] };
    expect(day.capped).toBe(true);
    expect(day.rows).toHaveLength(3);
  });
});

describe("the signed read", () => {
  it("answers a finished day's totals without the cap's own row", async () => {
    await send({ k: "view", p: "/prices", f: "/" });
    const res = await ask(DAY);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({ version: 1, day: DAY, capped: false, rows: [{ kind: "view", page: "/prices", detail: "/", source: "", tag: "", n: 1 }] });
  });

  it("answers an empty day before the first event has made the table", async () => {
    expect(await (await ask(DAY)).json()).toEqual({ version: 1, day: DAY, capped: false, rows: [] });
  });

  it("refuses a signature for another host or day, an old one, and a day not finished", async () => {
    expect((await ask(DAY, { host: "www.other.co.uk" })).status).toBe(403);
    expect((await ask(DAY, { signedDay: "2026-12-01" })).status).toBe(403);
    expect((await ask(DAY, { age: 600 })).status).toBe(403);
    expect((await ask("2026-12-05")).status).toBe(400);
    expect((await ask("yesterday")).status).toBe(400);
  });
});
