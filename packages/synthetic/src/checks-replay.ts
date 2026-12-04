import { DEFAULT_ENDPOINT } from "./beacon";
import { sign, type SyntheticKey } from "./protocol";
import type { ReplayGuard } from "./verify";

export interface ChecksReplayOptions {
  /** The client's synthetic key, the one it already signs its test runs with. */
  key: SyntheticKey;
  /** The client slug DD Checks holds this key for. The signature proves it. */
  client: string;
  /** Defaults to `DEFAULT_ENDPOINT`, `https://checks.domandigital.co.uk`. */
  endpoint?: string;
  fetch?: typeof fetch;
  /** Defaults to 2000 ms. A slow answer fails closed, like `upstashReplayGuard`. */
  timeoutMs?: number;
  /** Unix seconds, as for `sign`. Defaults to the current time. */
  now?: number;
}

/**
 * A replay guard that asks DD Checks whether a run id has been seen: `POST
 * /replay`, signed in mode `beacon` with form `replay`. One store serves every
 * client, so a site needs no replay store of its own.
 *
 * It returns true or false only on a 200 whose body is `{ok: true, first}`.
 * Anything else throws (a 401 included, a timeout, a network error or a bad
 * body), so `verify` rejects the test as `replay_guard_unavailable` and never
 * as a replay. A refused test is never accepted by mistake.
 */
export function checksReplayGuard(options: ChecksReplayOptions): ReplayGuard {
  return async (runId) => {
    const url = `${(options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/+$/, "")}/replay`;
    const contentType = "application/json";
    const body = JSON.stringify({ runId });
    const signed = await sign({
      key: options.key,
      url,
      contentType,
      body,
      client: options.client,
      form: "replay",
      mode: "beacon",
      now: options.now,
    });
    const res = await (options.fetch ?? fetch)(url, {
      method: "POST",
      headers: { "Content-Type": contentType, ...signed.headers },
      body,
      signal: AbortSignal.timeout(options.timeoutMs ?? 2000),
    });
    if (res.status !== 200)
      throw new Error(`checks replay: status ${res.status}`);
    const json = (await res.json()) as { ok?: unknown; first?: unknown } | null;
    if (json?.ok !== true || typeof json.first !== "boolean")
      throw new Error("checks replay: unexpected answer");
    return json.first;
  };
}
