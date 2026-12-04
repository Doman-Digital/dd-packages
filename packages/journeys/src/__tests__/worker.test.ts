import { describe, expect, it, vi } from "vitest";
import { handleJourney, readHit, type JourneyDatabase, type JourneyStatement } from "../worker.js";

const SITE = "https://www.example.co.uk";
const OPTIONS = { hosts: ["www.example.co.uk"], now: () => new Date("2026-12-04T12:00:00Z") };
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";

function post(body: unknown, headers: Record<string, string> = {}, url = `${SITE}/api/j`): Request {
  return new Request(url, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { Origin: new URL(url).origin, "User-Agent": PHONE, "CF-Connecting-IP": "203.0.113.7", Cookie: "_ga=GA1.1.123", ...headers },
  });
}

/** Records what would be written. The SQL itself is tested against a real D1 in d1.workerd.test.ts. */
function recorder() {
  const batches: unknown[][][] = [];
  const db: JourneyDatabase = {
    prepare: () => {
      const statement = (values: unknown[]): JourneyStatement & { values: unknown[] } => ({
        values,
        bind: (...next) => statement(next),
        run: async () => ({}),
        all: async () => ({ results: [] }),
      });
      return statement([]);
    },
    batch: async (statements) => {
      batches.push(statements.map((s) => (s as unknown as { values: unknown[] }).values));
    },
  };
  return { db, batches };
}

describe("handleJourney", () => {
  it("adds one to a daily total with no IP, user agent or cookie in it", async () => {
    const data = recorder();
    const res = await handleJourney(post({ k: "tap", t: "call", p: "/?phone=07700900000", s: "google-profile", u: "google/organic/gbp_profile" }), data.db, OPTIONS);
    expect(res.status).toBe(204);
    expect(data.batches).toEqual([[["2026-12-04", 5000], ["2026-12-04", "tap", "/", "call", "google-profile", "google/organic/gbp_profile", 5000]]]);
    expect(JSON.stringify(data.batches)).not.toMatch(/203\.0\.113|iPhone|GA1|07700/);
  });

  it.each([
    ["DD's own checks", { "User-Agent": "Mozilla/5.0 (X11; Linux) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36 DD-Checks/1" }],
    ["a crawler", { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }],
    ["a headless browser", { "User-Agent": "Mozilla/5.0 HeadlessChrome/140" }],
    ["Global Privacy Control", { "Sec-GPC": "1" }],
  ])("answers 204 and counts nothing for %s", async (_, headers) => {
    const data = recorder();
    expect((await handleJourney(post({ k: "view", p: "/" }, headers), data.db, OPTIONS)).status).toBe(204);
    expect(data.batches).toEqual([]);
  });

  it("does not count staging or previews", async () => {
    const data = recorder();
    await handleJourney(post({ k: "view", p: "/" }, {}, "https://preview.example.co.uk/api/j"), data.db, OPTIONS);
    expect(data.batches).toEqual([]);
  });

  it("refuses another site's page, other methods, oversize and unreadable bodies", async () => {
    const data = recorder();
    expect((await handleJourney(post({ k: "view", p: "/" }, { Origin: "https://evil.example" }), data.db, OPTIONS)).status).toBe(403);
    expect((await handleJourney(new Request(`${SITE}/api/j`, { method: "PUT" }), data.db, OPTIONS)).status).toBe(405);
    expect((await handleJourney(post("x".repeat(2000)), data.db, OPTIONS)).status).toBe(413);
    expect((await handleJourney(post("{"), data.db, OPTIONS)).status).toBe(400);
    expect((await handleJourney(post({ k: "purchase", p: "/" }), data.db, OPTIONS)).status).toBe(400);
    expect(data.batches).toEqual([]);
  });

  it("still answers 204 when the database is missing or fails", async () => {
    expect((await handleJourney(post({ k: "view", p: "/" }), undefined, OPTIONS)).status).toBe(204);
    const broken = { ...recorder().db, batch: async () => { throw new Error("D1 daily limit exceeded"); } };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleJourney(post({ k: "view", p: "/" }), broken, OPTIONS)).status).toBe(204);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("the read route", () => {
  const read = (headers: Record<string, string> = {}, url = `${SITE}/api/j?day=2026-12-03`) => new Request(url, { headers });

  it("gives nothing away without a good signature", async () => {
    const data = recorder();
    expect((await handleJourney(read(), data.db, OPTIONS)).status).toBe(403);
    expect((await handleJourney(read({ Authorization: "Bearer x" }), data.db, OPTIONS)).status).toBe(403);
    const forged = `DD-Journeys t=${Date.parse("2026-12-04T12:00:00Z") / 1000},sig=${"A".repeat(86)}`;
    expect((await handleJourney(read({ Authorization: forged }), data.db, OPTIONS)).status).toBe(403);
    expect((await handleJourney(read({}, "https://preview.example.co.uk/api/j?day=2026-12-03"), data.db, OPTIONS)).status).toBe(404);
  });
});

describe("readHit", () => {
  it("keeps only what each kind needs", () => {
    expect(readHit({ k: "view", p: "/prices", f: "/book/manage/8fK2mQz7Lp0Xv4Tn9bYc" })).toEqual({ kind: "view", page: "/prices", detail: "/book/manage/:id", source: "", tag: "" });
    expect(readHit({ k: "form_send", p: "/contact", n: "contact", email: "a@b.com" })).toEqual({ kind: "form_send", page: "/contact", detail: "contact", source: "", tag: "" });
  });
  it("drops free text in the source, tag, tap and form fields", () => {
    expect(readHit({ k: "view", p: "/", s: "my name", u: "a/b/c" })).toEqual({ kind: "view", page: "/", detail: "", source: "", tag: "" });
    expect(readHit({ k: "view", p: "/", s: "direct", u: "Jane Doe/x/y" })).toEqual({ kind: "view", page: "/", detail: "", source: "direct", tag: "" });
    expect(readHit({ k: "tap", p: "/", t: "other" })).toBeNull();
    expect(readHit({ k: "form_start", p: "/", n: "Jane Doe" })).toBeNull();
    expect(readHit({ k: "view", p: "https://x" })).toBeNull();
    expect(readHit(null)).toBeNull();
  });
});
