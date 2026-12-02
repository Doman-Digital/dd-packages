import { describe, expect, it, vi } from "vitest";
import { checksReplayGuard, verify } from "../index";
import { KEY_A, NOW, config, signed } from "./helpers";

const ENDPOINT = "https://checks.domandigital.co.uk";

function answer(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(
      typeof body === "string" ? body : JSON.stringify(body),
      { status },
    );
  });
  const guard = checksReplayGuard({
    key: KEY_A,
    client: "example",
    fetch: fetchMock as unknown as typeof fetch,
    now: NOW,
  });
  return { guard, calls };
}

describe("checksReplayGuard answers", () => {
  it("returns true when DD Checks says the run id is first", async () => {
    const { guard } = answer(200, { ok: true, first: true });
    await expect(guard("abcdefghijklmnop")).resolves.toBe(true);
  });

  it("returns false when DD Checks says the run id was seen before", async () => {
    const { guard } = answer(200, { ok: true, first: false });
    await expect(guard("abcdefghijklmnop")).resolves.toBe(false);
  });

  it("throws on a 401, so verify rejects the test as replay_guard_unavailable and never as a replay", async () => {
    const { guard } = answer(401, { ok: false, error: "unauthorised" });
    await expect(guard("abcdefghijklmnop")).rejects.toThrow();

    const { input } = await signed();
    const result = await verify(input, config({ replayGuard: guard }));
    expect(result).toMatchObject({
      ok: false,
      reason: "replay_guard_unavailable",
    });
  });

  it("throws on a 503, a 500 and a 200 that is not the expected shape", async () => {
    for (const [status, body] of [
      [503, { ok: false }],
      [500, "boom"],
      [200, "not json"],
      [200, { ok: false, first: true }],
      [200, { ok: true }],
      [200, { ok: true, first: "yes" }],
      [200, null],
    ] as const) {
      const { guard } = answer(status, body);
      await expect(guard("abcdefghijklmnop")).rejects.toThrow();
    }
  });

  it("throws when the request times out", async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    const guard = checksReplayGuard({
      key: KEY_A,
      client: "example",
      fetch: fetchMock as unknown as typeof fetch,
      timeoutMs: 10,
      now: NOW,
    });
    await expect(guard("abcdefghijklmnop")).rejects.toThrow();
  });

  it("throws on a network error", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      throw new TypeError("fetch failed");
    });
    const guard = checksReplayGuard({
      key: KEY_A,
      client: "example",
      fetch: fetchMock as unknown as typeof fetch,
      now: NOW,
    });
    await expect(guard("abcdefghijklmnop")).rejects.toThrow("fetch failed");
  });
});

describe("checksReplayGuard request", () => {
  it("posts to /replay on the default endpoint, and trims a trailing slash from a custom one", async () => {
    const { guard, calls } = answer(200, { ok: true, first: true });
    await guard("abcdefghijklmnop");
    expect(calls[0]!.url).toBe(`${ENDPOINT}/replay`);

    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true, first: true }), {
          status: 200,
        }),
    );
    const custom = checksReplayGuard({
      key: KEY_A,
      client: "example",
      endpoint: "https://checks-staging.example.test/",
      fetch: fetchMock as unknown as typeof fetch,
      now: NOW,
    });
    await custom("abcdefghijklmnop");
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "https://checks-staging.example.test/replay",
    );
  });

  it("sends a request that verifies under the same key, in mode beacon, form replay, for the run id in the body", async () => {
    const { guard, calls } = answer(200, { ok: true, first: true });
    await guard("abcdefghijklmnop");
    const { url, init } = calls[0]!;
    const body = init.body as string;
    expect(JSON.parse(body)).toEqual({ runId: "abcdefghijklmnop" });

    const result = await verify(
      { method: "POST", url, headers: new Headers(init.headers), body },
      {
        keys: [KEY_A],
        host: "checks.domandigital.co.uk",
        path: "/replay",
        contentTypes: ["application/json"],
        modes: ["beacon"],
        client: "example",
        form: "replay",
        replayGuard: () => true,
        now: NOW,
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The signing run id is fresh, and is not the run id being asked about.
    expect(result.synthetic.runId).not.toBe("abcdefghijklmnop");
    expect(result.synthetic).toMatchObject({
      mode: "beacon",
      client: "example",
      form: "replay",
    });
  });
});
