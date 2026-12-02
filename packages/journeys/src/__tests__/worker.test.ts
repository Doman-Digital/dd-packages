import { describe, expect, it, vi } from "vitest";
import { handleJourney, readHit } from "../worker.js";

const SITE = "https://www.example.co.uk";
const OPTIONS = { site: "example", hosts: ["www.example.co.uk"] };
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";

function post(body: unknown, headers: Record<string, string> = {}, url = `${SITE}/api/j`): Request {
  return new Request(url, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { Origin: new URL(url).origin, "User-Agent": PHONE, "CF-Connecting-IP": "203.0.113.7", Cookie: "_ga=GA1.1.123", ...headers },
  });
}

const dataset = () => ({ writeDataPoint: vi.fn() });

describe("handleJourney", () => {
  it("writes one data point with no IP, user agent or cookie in it", async () => {
    const data = dataset();
    const res = await handleJourney(post({ k: "tap", t: "call", p: "/?phone=07700900000", s: "google-profile", u: "google/organic/gbp_profile" }), data, OPTIONS);
    expect(res.status).toBe(204);
    expect(data.writeDataPoint).toHaveBeenCalledWith({
      indexes: ["example"],
      blobs: ["1", "tap", "/", "call", "google-profile", "google/organic/gbp_profile"],
      doubles: [1],
    });
    expect(JSON.stringify(data.writeDataPoint.mock.calls)).not.toMatch(/203\.0\.113|iPhone|GA1|07700/);
  });

  it.each([
    ["DD's own checks", { "User-Agent": "Mozilla/5.0 (X11; Linux) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36 DD-Checks/1" }],
    ["a crawler", { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }],
    ["a headless browser", { "User-Agent": "Mozilla/5.0 HeadlessChrome/140" }],
    ["Global Privacy Control", { "Sec-GPC": "1" }],
  ])("answers 204 and counts nothing for %s", async (_, headers) => {
    const data = dataset();
    expect((await handleJourney(post({ k: "view", p: "/" }, headers), data, OPTIONS)).status).toBe(204);
    expect(data.writeDataPoint).not.toHaveBeenCalled();
  });

  it("does not count staging or previews", async () => {
    const data = dataset();
    await handleJourney(post({ k: "view", p: "/" }, {}, "https://preview.example.co.uk/api/j"), data, OPTIONS);
    expect(data.writeDataPoint).not.toHaveBeenCalled();
  });

  it("refuses another site's page, other methods, oversize and unreadable bodies", async () => {
    const data = dataset();
    expect((await handleJourney(post({ k: "view", p: "/" }, { Origin: "https://evil.example" }), data, OPTIONS)).status).toBe(403);
    expect((await handleJourney(new Request(`${SITE}/api/j`), data, OPTIONS)).status).toBe(405);
    expect((await handleJourney(post("x".repeat(2000)), data, OPTIONS)).status).toBe(413);
    expect((await handleJourney(post("{"), data, OPTIONS)).status).toBe(400);
    expect((await handleJourney(post({ k: "purchase", p: "/" }), data, OPTIONS)).status).toBe(400);
    expect(data.writeDataPoint).not.toHaveBeenCalled();
  });

  it("still answers 204 when the binding is missing or throws", async () => {
    expect((await handleJourney(post({ k: "view", p: "/" }), undefined, OPTIONS)).status).toBe(204);
    const broken = { writeDataPoint: () => { throw new Error("dataset unavailable"); } };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleJourney(post({ k: "view", p: "/" }), broken, OPTIONS)).status).toBe(204);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("readHit", () => {
  it("keeps only what each kind needs", () => {
    expect(readHit({ k: "view", p: "/prices", f: "/book/manage/8fK2mQz7Lp0Xv4Tn9bYc" })).toEqual(["1", "view", "/prices", "/book/manage/:id", "", ""]);
    expect(readHit({ k: "form_send", p: "/contact", n: "contact", email: "a@b.com" })).toEqual(["1", "form_send", "/contact", "contact", "", ""]);
  });
  it("drops free text in the source, tag, tap and form fields", () => {
    expect(readHit({ k: "view", p: "/", s: "my name", u: "a/b/c" })).toEqual(["1", "view", "/", "", "", ""]);
    expect(readHit({ k: "view", p: "/", s: "direct", u: "Jane Doe/x/y" })).toEqual(["1", "view", "/", "", "direct", ""]);
    expect(readHit({ k: "tap", p: "/", t: "other" })).toBeNull();
    expect(readHit({ k: "form_start", p: "/", n: "Jane Doe" })).toBeNull();
    expect(readHit({ k: "view", p: "https://x" })).toBeNull();
    expect(readHit(null)).toBeNull();
  });
});
