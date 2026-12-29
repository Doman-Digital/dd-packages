import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrive, attributionFields, attributionTotals, currentAttribution, forgetAttribution, type AttributionOptions } from "../attribution.js";

const origin = "https://example.test";
const opts: AttributionOptions = {
  origin, approved: true, privacy: "public", consent: () => "return", publicPage: path => ["/", "/prices"].includes(path),
};
let cookie = "";
let lastWrite = "";
let reads = 0;
let now = 0;
const day = 86_400_000;

function page(url = origin + "/", referrer = "") {
  vi.stubGlobal("location", new URL(url));
  vi.stubGlobal("document", {
    referrer,
    get cookie() { reads++; return cookie; },
    set cookie(value: string) {
      lastWrite = value;
      cookie = value.endsWith("Max-Age=0") ? "" : value.split(";")[0];
    },
  });
}

describe("separate consented attribution", () => {
  beforeEach(() => {
    now = 1_800_000_000_000;
    cookie = lastWrite = "";
    reads = 0;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    vi.stubGlobal("navigator", {});
    page(origin + "/?utm_source=google&utm_campaign=gbp_profile&name=unsafe");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("does not read or write before opt-in and clears immediately on withdrawal", () => {
    expect(arrive({ ...opts, consent: () => "off" })).toBeNull();
    expect([reads, lastWrite]).toEqual([0, ""]);
    expect(arrive(opts)?.first).toBe("google-profile");
    forgetAttribution();
    expect(cookie).toBe("");
    expect(currentAttribution(opts)).toBeNull();
  });

  it("retains a source across pages and direct return visits without sending identifiers", () => {
    arrive(opts);
    expect(lastWrite).toContain("Path=/; Secure; SameSite=Lax; Max-Age=2592000");
    expect(lastWrite).not.toContain("Domain=");
    expect(cookie).not.toContain("unsafe");
    page(origin + "/prices", origin + "/");
    expect(arrive(opts)?.visit).toBe("google-profile");
    now += 3 * day;
    expect(currentAttribution(opts)).toBeNull();
    page();
    expect(arrive(opts)).toEqual({ first: "google-profile", lastNonDirect: "google-profile",
      visit: "direct", returning: true, assists: ["google-profile"] });
    expect(lastWrite).toContain("Max-Age=2332800");
    now += 27 * day;
    expect(arrive(opts)?.first).toBe("direct");
    expect(currentAttribution(opts)?.returning).toBe(false);
  });

  it("keeps the first channel while later contacts change the most recent source", () => {
    arrive(opts);
    now += 30 * 60_000;
    page(origin + "/?utm_medium=email");
    expect(arrive(opts)).toMatchObject({ first: "google-profile", visit: "email", returning: true });
    page(origin + "/?utm_source=qr&utm_medium=offline");
    expect(arrive(opts)).toMatchObject({ lastNonDirect: "qr", assists: ["google-profile", "email"] });
  });

  it("limits visit-only mode to 30 minutes idle and never promotes it to a return", () => {
    const visit = { ...opts, consent: () => "visit" as const };
    arrive(visit);
    expect(lastWrite).toContain("Max-Age=1800");
    expect(currentAttribution(opts)).toBeNull();
    now += 30 * 60_000;
    page();
    expect(arrive(visit)).toMatchObject({ first: "direct", returning: false });
  });

  it.each(["restricted", undefined, "invalid", "health", "private"])("blocks %s even with permission", privacy => {
    expect(arrive({ ...opts, privacy } as AttributionOptions)).toBeNull();
    expect(cookie).toBe("");
  });

  it("fails closed on wrong site, private path, refused storage, unapproved and GPC", () => {
    expect(arrive({ ...opts, origin: "https://different.test" })).toBeNull();
    expect(arrive({ ...opts, approved: false })).toBeNull();
    page(origin + "/private");
    expect(arrive(opts)).toBeNull();
    page();
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    expect(arrive(opts)).toBeNull();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", { get cookie() { throw new Error("blocked"); } });
    expect(arrive(opts)).toBeNull();
  });

  it("counts a server outcome once with no user input, raw tags or identifiers in the rollup", () => {
    const context = arrive(opts);
    expect(context).not.toBeNull();
    expect(attributionFields({ ...context, browser: "secret" })).toEqual(context);
    const got = attributionTotals([context, { ...context, first: "private" }, null]);
    expect(got).toMatchObject({ total: 3, attributed: 1, first: { "google-profile": 1, unknown: 2 } });
    for (const key of ["first", "lastNonDirect", "visit"] as const) {
      expect(Object.values(got[key]).reduce((a, n) => a + n, 0)).toEqual(3);
    }
    expect(JSON.stringify(got)).not.toMatch(/secret|unsafe|browser|private/);
  });
});
