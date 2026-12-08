import { describe, expect, it, vi } from "vitest";
import { REJECT_REASONS, rejectionResponse, verifyRequest, type RejectReason } from "../index";
import { BODY, KEY_A, URL_OK, config, signed } from "./helpers";

async function requestFrom(input: Awaited<ReturnType<typeof signed>>["input"]) {
  return new Request(input.url, { method: input.method, headers: input.headers, body: input.method === "POST" ? input.body : undefined });
}

/** A handler shaped like a site's: it refuses first, and only then reads the body. */
async function handle(request: Request, cfg = config(), work = vi.fn()) {
  const verified = await verifyRequest(request, cfg);
  const refusal = rejectionResponse(verified);
  if (refusal) return { response: refusal, work };
  work(await request.text());
  return { response: new Response("handled", { status: 200 }), work };
}

describe("a failed signed request is refused", () => {
  it("answers 403 and never reaches the handler's work", async () => {
    const { input } = await signed({}, { headers: { "x-dd-synth-sig": `v1=${"0".repeat(64)}` } });
    const { response, work } = await handle(await requestFrom(input));
    expect(response.status).toBe(403);
    expect(work).not.toHaveBeenCalled();
  });

  it("refuses a replayed run id", async () => {
    const cfg = config();
    const { input } = await signed();
    await verifyRequest(await requestFrom(input), cfg);
    const { response, work } = await handle(await requestFrom(input), cfg);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, synthetic_rejected: "replay" });
    expect(work).not.toHaveBeenCalled();
  });

  it("answers 503 when the replay store cannot answer", async () => {
    const { input } = await signed();
    const cfg = config({
      replayGuard: () => {
        throw new Error("store down");
      },
    });
    const { response, work } = await handle(await requestFrom(input), cfg);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, synthetic_rejected: "replay_guard_unavailable" });
    expect(work).not.toHaveBeenCalled();
  });

  it("refuses a request that carries the headers when the site holds no key", async () => {
    const { input } = await signed();
    const { response, work } = await handle(await requestFrom(input), config({ keys: [] }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, synthetic_rejected: "disabled" });
    expect(work).not.toHaveBeenCalled();
  });

  it("gives every rejection reason a stable code in the body", async () => {
    const expected: Record<RejectReason, number> = {
      unsupported_version: 403,
      shape: 403,
      malformed: 403,
      mode: 403,
      unknown_kid: 403,
      stale: 403,
      bad_signature: 403,
      replay: 403,
      replay_guard_unavailable: 503,
    };
    expect(Object.keys(expected).sort()).toEqual([...REJECT_REASONS].sort());
    for (const reason of REJECT_REASONS) {
      const response = rejectionResponse({ ok: false, rejected: true, reason });
      expect(response?.status).toBe(expected[reason]);
      expect(await response?.json()).toEqual({ ok: false, synthetic_rejected: reason });
      expect(response?.headers.get("cache-control")).toBe("no-store");
      expect(response?.headers.get("content-type")).toBe("application/json");
    }
  });

  it("holds only machine codes, with nothing a visitor would read as copy", async () => {
    for (const reason of [...REJECT_REASONS, "disabled" as const]) {
      const body = (await rejectionResponse({ ok: false, rejected: reason !== "disabled", reason })?.text()) ?? "";
      expect(body).toMatch(/^\{"ok":false,"synthetic_rejected":"[a-z_]+"\}$/);
      expect(body).not.toMatch(/\s/);
    }
  });
});

describe("a request that is not a signed test is left alone", () => {
  it("returns null with no test headers at all, and the handler runs", async () => {
    const request = new Request(URL_OK, { method: "POST", headers: { "content-type": "application/json" }, body: BODY });
    const verified = await verifyRequest(request.clone(), config());
    expect(verified).toMatchObject({ ok: false, rejected: false, reason: "not_synthetic" });
    expect(rejectionResponse(verified)).toBeNull();
    const { response, work } = await handle(request);
    expect(response.status).toBe(200);
    expect(work).toHaveBeenCalledWith(BODY);
  });

  it("returns null for a good signed request", async () => {
    const { input } = await signed();
    const verified = await verifyRequest(await requestFrom(input), config({ keys: [KEY_A] }));
    expect(verified.ok).toBe(true);
    expect(rejectionResponse(verified)).toBeNull();
  });

  it("leaves the verify result of a visitor's request exactly as before", async () => {
    const request = new Request(URL_OK, { method: "POST", headers: { "content-type": "application/json" }, body: BODY });
    expect(await verifyRequest(request, config({ keys: [] }))).toEqual({ ok: false, rejected: false, reason: "not_synthetic" });
  });
});
