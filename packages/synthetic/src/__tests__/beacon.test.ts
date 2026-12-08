import { beforeEach, describe, expect, it, vi } from "vitest";
import { reportLimiterUnreachable, resetRejectBeaconThrottle, sendBeacon, sendPurgeReceipt, verify, memoryReplayGuard, type ReporterOptions } from "../index";
import { KEY_A, NOW } from "./helpers";

function reporter(overrides: Partial<ReporterOptions> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("ok");
  });
  const options: ReporterOptions = { key: KEY_A, client: "example", fetch: fetchMock as unknown as typeof fetch, now: NOW, ...overrides };
  return { options, calls, fetchMock };
}

beforeEach(() => resetRejectBeaconThrottle());

describe("synthetic_rejected throttle", () => {
  it("sends one beacon per client, form and reason a minute, so forged traffic cannot flood", async () => {
    const { options, calls } = reporter();
    for (let i = 0; i < 20; i++) await sendBeacon(options, { form: "enquiry", code: "synthetic_rejected", reason: "bad_signature" });
    expect(calls).toHaveLength(1);
    await sendBeacon(options, { form: "enquiry", code: "synthetic_rejected", reason: "replay" });
    expect(calls).toHaveLength(2);
    await sendBeacon({ ...options, now: NOW + 61 }, { form: "enquiry", code: "synthetic_rejected", reason: "bad_signature" });
    expect(calls).toHaveLength(3);
  });
});

describe("sendBeacon", () => {
  it("posts a signed, codes-only payload that dd-checks can verify", async () => {
    const { options, calls } = reporter();
    await sendBeacon(options, { form: "enquiry", code: "hostname_mismatch" });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe("https://checks.domandigital.co.uk/beacon");
    expect(JSON.parse(init.body as string)).toEqual({ v: 1, client: "example", form: "enquiry", code: "hostname_mismatch", ts: NOW });

    const result = await verify(
      { method: "POST", url, headers: new Headers(init.headers), body: init.body as string },
      { keys: [KEY_A], host: "checks.domandigital.co.uk", path: "/beacon", contentTypes: ["application/json"], modes: ["beacon"], replayGuard: memoryReplayGuard(), now: NOW },
    );
    expect(result.ok).toBe(true);
  });

  it("includes the reason on synthetic_rejected, and drops it without one", async () => {
    const { options, calls } = reporter();
    await sendBeacon(options, { form: "enquiry", code: "synthetic_rejected", reason: "replay" });
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ code: "synthetic_rejected", reason: "replay" });
    await sendBeacon(options, { form: "enquiry", code: "synthetic_rejected" });
    await sendBeacon(options, { form: "enquiry", code: "synthetic_rejected", reason: "made-up" as never });
    expect(calls).toHaveLength(1);
  });

  it("carries nothing but codes: unknown codes and extra fields are not sent", async () => {
    const { options, calls } = reporter();
    await sendBeacon(options, { form: "enquiry", code: "someone@example.com" as never });
    await sendBeacon(options, { form: "enquiry", code: "accepted", email: "a@b.com", name: "A" } as never);
    expect(calls).toHaveLength(1);
    expect(Object.keys(JSON.parse(calls[0]!.init.body as string)).sort()).toEqual(["client", "code", "form", "ts", "v"]);
  });

  it("never throws or rejects: network error, bad key, bad endpoint, throwing waitUntil", async () => {
    const boom = vi.fn(async () => { throw new TypeError("offline"); });
    const { options } = reporter({ fetch: boom as unknown as typeof fetch });
    await expect(sendBeacon(options, { form: "enquiry", code: "accepted" })).resolves.toBeUndefined();
    await expect(sendBeacon({ ...options, key: { kid: "x", secret: "nope" } }, { form: "enquiry", code: "accepted" })).resolves.toBeUndefined();
    await expect(sendBeacon({ ...options, endpoint: "not a url" }, { form: "enquiry", code: "accepted" })).resolves.toBeUndefined();
    await expect(sendBeacon({ ...options, waitUntil: () => { throw new Error("gone"); } }, { form: "enquiry", code: "accepted" })).resolves.toBeUndefined();
    await expect(sendBeacon(options, undefined as never)).resolves.toBeUndefined();
    await expect(sendBeacon(undefined as never, { form: "enquiry", code: "accepted" })).resolves.toBeUndefined();
  });

  it("hands the send to waitUntil", async () => {
    const waitUntil = vi.fn();
    const { options } = reporter({ waitUntil });
    await sendBeacon(options, { form: "enquiry", code: "accepted" });
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(waitUntil.mock.calls[0]![0]).toBeInstanceOf(Promise);
  });
});

describe("sendPurgeReceipt", () => {
  it("posts {client, form, deleted, remaining}, signed in receipt mode", async () => {
    const { options, calls } = reporter();
    await sendPurgeReceipt(options, { form: "enquiry", deleted: 24, remaining: 0 });
    const { url, init } = calls[0]!;
    expect(url).toBe("https://checks.domandigital.co.uk/purge-receipt");
    expect(JSON.parse(init.body as string)).toEqual({ v: 1, client: "example", form: "enquiry", deleted: 24, remaining: 0, ts: NOW });
    expect(new Headers(init.headers).get("X-DD-Synth-Mode")).toBe("receipt");
  });

  it("drops invalid counts and never throws", async () => {
    const { options, calls } = reporter();
    for (const bad of [{ deleted: -1, remaining: 0 }, { deleted: 1.5, remaining: 0 }, { deleted: 0, remaining: NaN }, { deleted: "3", remaining: 0 }]) {
      await expect(sendPurgeReceipt(options, { form: "enquiry", ...bad } as never)).resolves.toBeUndefined();
    }
    expect(calls).toHaveLength(0);
    const boom = vi.fn(async () => { throw new Error("down"); });
    await expect(sendPurgeReceipt({ ...options, fetch: boom as unknown as typeof fetch }, { form: "enquiry", deleted: 1, remaining: 0 })).resolves.toBeUndefined();
    await expect(sendPurgeReceipt(options, undefined as never)).resolves.toBeUndefined();
  });
});

describe("reportLimiterUnreachable", () => {
  const body = (calls: { init: RequestInit }[], i = 0) => JSON.parse(calls[i]!.init.body as string);

  it("sends the existing misconfigured beacon, signed, saying the limiter store is unreachable", async () => {
    const { options, calls } = reporter();
    await reportLimiterUnreachable(options, { form: "contact", error: new Error("connect ECONNREFUSED 10.0.0.1:6379") });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://checks.domandigital.co.uk/beacon");
    expect(body(calls)).toMatchObject({ v: 1, client: "example", form: "contact", code: "misconfigured", ts: NOW });
    expect(body(calls).detail).toMatch(/^limiter_store_unreachable: /);
    const result = await verify(
      { method: "POST", url: calls[0]!.url, headers: new Headers(calls[0]!.init.headers), body: calls[0]!.init.body as string },
      { keys: [KEY_A], host: "checks.domandigital.co.uk", path: "/beacon", contentTypes: ["application/json"], modes: ["beacon"], replayGuard: memoryReplayGuard(), now: NOW },
    );
    expect(result.ok).toBe(true);
  });

  it("sends the bare marker when no reason is given", async () => {
    const { options, calls } = reporter();
    await reportLimiterUnreachable(options, { form: "contact" });
    expect(body(calls).detail).toBe("limiter_store_unreachable");
  });

  it("scrubs the reason: URL, token, email and test header value are removed, and it is cut short", async () => {
    const { options, calls } = reporter();
    const fakeRun = ["Ab", "Cd"].join("").repeat(8) + "0123456789";
    const nasty = new Error(`fetch https://eu1-x.upstash.io/get/key?q=${fakeRun} failed for a@b.com x-dd-synth-signature: sig123 ` + "z".repeat(500));
    await reportLimiterUnreachable(options, { form: "contact", error: nasty });
    const detail: string = body(calls).detail;
    expect(detail).not.toMatch(/upstash|AbCdAb|a@b\.com|sig123|https?:/i);
    expect(detail.length).toBeLessThanOrEqual(120);
  });

  it("is throttled: one a minute per client and form, again after the window, and apart for another form", async () => {
    const { options, calls } = reporter();
    for (let i = 0; i < 20; i++) await reportLimiterUnreachable(options, { form: "contact", error: new Error("down") });
    expect(calls).toHaveLength(1);
    await reportLimiterUnreachable(options, { form: "enquiry", error: new Error("down") });
    expect(calls).toHaveLength(2);
    await reportLimiterUnreachable({ ...options, now: NOW + 61 }, { form: "contact", error: new Error("down") });
    expect(calls).toHaveLength(3);
  });

  it("never throws or rejects: bad form, odd error values, failing fetch, throwing waitUntil", async () => {
    const { options, calls } = reporter();
    await expect(reportLimiterUnreachable(options, { form: "Not Valid!" })).resolves.toBeUndefined();
    expect(calls).toHaveLength(0);
    const hostile = { get message(): string { throw new Error("boom"); } };
    for (const error of [undefined, null, 42, "text", hostile, Symbol("s")]) {
      resetRejectBeaconThrottle();
      await expect(reportLimiterUnreachable(options, { form: "contact", error })).resolves.toBeUndefined();
    }
    const failing = reporter({ fetch: (async () => { throw new Error("offline"); }) as unknown as typeof fetch, waitUntil: () => { throw new Error("no"); } });
    resetRejectBeaconThrottle();
    await expect(reportLimiterUnreachable(failing.options, { form: "contact" })).resolves.toBeUndefined();
  });

  it("only reports: it returns nothing a handler could branch on, and the existing beacon path is unchanged", async () => {
    const { options, calls } = reporter();
    expect(await reportLimiterUnreachable(options, { form: "contact" })).toBeUndefined();
    await sendBeacon(options, { form: "contact", code: "misconfigured" });
    expect(Object.keys(body(calls, 1)).sort()).toEqual(["client", "code", "form", "ts", "v"]);
  });
});
