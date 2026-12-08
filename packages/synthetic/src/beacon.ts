import { ID_PATTERN, sign, type SyntheticKey } from "./protocol";
import { scrubText } from "./scrub";
import { REJECT_REASONS, type RejectReason } from "./verify";

export const DEFAULT_ENDPOINT = "https://checks.domandigital.co.uk";
export const BEACON_PATH = "/beacon";
export const RECEIPT_PATH = "/purge-receipt";

/**
 * What a beacon can say. Codes only, never personal data. `accepted` is a real
 * submission that went through; the next five are the config-class failures
 * that mean every visitor is affected; `captcha_failed` feeds the "5 or more
 * in an hour with none accepted" rule; `synthetic_rejected` carries a reason.
 */
export type BeaconCode =
  | "accepted"
  | "hostname_mismatch"
  | "invalid-input-secret"
  | "misconfigured"
  | "service_unavailable"
  | "delivery_failed"
  | "captcha_failed"
  | "synthetic_rejected";

export const BEACON_CODES: readonly BeaconCode[] = [
  "accepted",
  "hostname_mismatch",
  "invalid-input-secret",
  "misconfigured",
  "service_unavailable",
  "delivery_failed",
  "captcha_failed",
  "synthetic_rejected",
];

export interface ReporterOptions {
  /** The key the site holds, normally the first one. */
  key: SyntheticKey;
  /** The site's client slug, as in the registry. */
  client: string;
  /** Defaults to `https://checks.domandigital.co.uk`. */
  endpoint?: string;
  fetch?: typeof fetch;
  /** Hand in `ctx.waitUntil` (Workers) or `after` (Next) to keep the send alive past the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Defaults to 3000 ms. */
  timeoutMs?: number;
  now?: number;
}

export interface BeaconEvent {
  form: string;
  code: BeaconCode;
  /** Required for `synthetic_rejected`: the reason `verify` gave. */
  reason?: RejectReason;
  /** Only sent with `misconfigured`: a short note, scrubbed and cut to 120 characters. */
  detail?: string;
}

export interface PurgeReceipt {
  form: string;
  deleted: number;
  /** Rows still present that are past `purge_after`. Anything above zero opens a warning. */
  remaining: number;
}

async function post(options: ReporterOptions, path: string, mode: "beacon" | "receipt", form: string, payload: object): Promise<void> {
  const body = JSON.stringify(payload);
  const url = `${(options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/+$/, "")}${path}`;
  const contentType = "application/json";
  const signed = await sign({ key: options.key, url, contentType, body, client: options.client, form, mode, now: options.now });
  await (options.fetch ?? fetch)(url, {
    method: "POST",
    headers: { "Content-Type": contentType, ...signed.headers },
    body,
    signal: AbortSignal.timeout(options.timeoutMs ?? 3000),
  });
}

/** Runs a send, swallows every failure, and hands the promise to `waitUntil` if given. */
function fireAndForget(options: ReporterOptions, run: () => Promise<void>): Promise<void> {
  let promise: Promise<void>;
  try {
    promise = run().catch(() => undefined);
  } catch {
    promise = Promise.resolve();
  }
  try {
    options.waitUntil?.(promise);
  } catch {
    // A broken waitUntil must not reach the form handler either.
  }
  return promise;
}

/**
 * A forged request must not become a beacon flood: `synthetic_rejected` goes
 * out at most once per client, form and reason in each window, per isolate.
 */
const REJECT_BEACON_WINDOW_SECONDS = 60;
const recentRejects = new Map<string, number>();

function rejectBeaconDue(client: string, event: BeaconEvent, nowSeconds: number): boolean {
  return beaconDue(`${client}|${event.form}|${event.reason}`, nowSeconds);
}

function beaconDue(key: string, nowSeconds: number): boolean {
  const last = recentRejects.get(key);
  const window = key.startsWith("limiter|") ? LIMITER_BEACON_WINDOW_SECONDS : REJECT_BEACON_WINDOW_SECONDS;
  if (last !== undefined && nowSeconds - last < window) return false;
  if (recentRejects.size >= 256) recentRejects.clear();
  recentRejects.set(key, nowSeconds);
  return true;
}

/** Test hook: forget the throttle. */
export function resetRejectBeaconThrottle(): void {
  recentRejects.clear();
}

/**
 * Sends a signed beacon to dd-checks. Fire-and-forget: never throws, never
 * rejects, and a bad argument is dropped rather than raised, because the
 * caller is a form handler in the middle of a visitor's request.
 */
export function sendBeacon(options: ReporterOptions, event: BeaconEvent): Promise<void> {
  return fireAndForget(options, async () => {
    if (!BEACON_CODES.includes(event.code) || !ID_PATTERN.test(event.form)) return;
    const payload: { v: 1; client: string; form: string; code: BeaconCode; reason?: RejectReason; detail?: string; ts: number } = {
      v: 1,
      client: options.client,
      form: event.form,
      code: event.code,
      ts: Math.floor(options.now ?? Date.now() / 1000),
    };
    if (event.code === "synthetic_rejected") {
      if (!event.reason || !REJECT_REASONS.includes(event.reason)) return;
      payload.reason = event.reason;
      if (!rejectBeaconDue(options.client, event, payload.ts)) return;
    }
    if (event.code === "misconfigured" && typeof event.detail === "string") {
      const detail = scrubDetail(event.detail);
      if (detail) payload.detail = detail;
    }
    await post(options, BEACON_PATH, "beacon", event.form, payload);
  });
}

const DETAIL_MAX = 120;

/**
 * A detail is a few words for a person reading the alert, never data from a
 * visitor or a secret from the site: URLs, addresses, test-header values and
 * long token-like runs (with a digit or capital) are replaced, anything outside plain text is dropped,
 * and the result is cut to 120 characters.
 */
function scrubDetail(text: string): string {
  return scrubText(text)
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url]")
    .replace(/[^\s@]+@[^\s@]+/g, "[address]")
    .replace(/(?=[A-Za-z0-9_+\/=-]*[0-9A-Z])[A-Za-z0-9_+\/=-]{24,}/g, "[token]")
    .replace(/[^A-Za-z0-9 .,:;_()\[\]/-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DETAIL_MAX);
}

/** The words for an unknown thrown value: an Error's name and message, or a string. Never throws. */
function describeFault(error: unknown): string {
  try {
    if (typeof error === "string") return error;
    if (error instanceof Error) return `${error.name} ${error.message}`;
    if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  } catch {
    // A hostile getter says nothing: report the bare marker.
  }
  return "";
}

const LIMITER_MARKER = "limiter_store_unreachable";
const LIMITER_BEACON_WINDOW_SECONDS = 60;

/**
 * Call this from a form handler when its rate-limit store throws or cannot be
 * reached. It sends the existing `misconfigured` beacon with the note
 * `limiter_store_unreachable: <short scrubbed reason>`, so DD Checks hears
 * that every visitor is being refused (a dead limiter store once refused every
 * visitor to a site for seven weeks).
 *
 * It only reports: it changes no response, returns nothing to branch on, never
 * throws or rejects, and sends at most once per client and form a minute per
 * isolate, so a store that stays down is one beacon, not one per visitor.
 * Pass the caught error as `error`; its text is scrubbed before it leaves.
 */
export function reportLimiterUnreachable(options: ReporterOptions, input: { form: string; error?: unknown }): Promise<void> {
  try {
    const nowSeconds = Math.floor(options.now ?? Date.now() / 1000);
    if (!ID_PATTERN.test(input.form) || !beaconDue(`limiter|${options.client}|${input.form}`, nowSeconds)) return Promise.resolve();
    const why = scrubDetail(describeFault(input.error));
    return sendBeacon(options, { form: input.form, code: "misconfigured", detail: why ? `${LIMITER_MARKER}: ${why}` : LIMITER_MARKER });
  } catch {
    return Promise.resolve();
  }
}

/**
 * Sends the daily purge receipt: `{client, form, deleted, remaining}`. A
 * missing receipt, or `remaining > 0`, is what opens the reconciliation
 * warning. Never throws.
 */
export function sendPurgeReceipt(options: ReporterOptions, receipt: PurgeReceipt): Promise<void> {
  return fireAndForget(options, async () => {
    const counts = [receipt.deleted, receipt.remaining];
    if (!ID_PATTERN.test(receipt.form) || !counts.every((n) => Number.isSafeInteger(n) && n >= 0)) return;
    await post(options, RECEIPT_PATH, "receipt", receipt.form, {
      v: 1,
      client: options.client,
      form: receipt.form,
      deleted: receipt.deleted,
      remaining: receipt.remaining,
      ts: Math.floor(options.now ?? Date.now() / 1000),
    });
  });
}
