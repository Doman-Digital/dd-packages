/**
 * Separate opt-in client. No automatic registration, no network requests and
 * no identifier in a conversion report. Browser claims must never create a
 * conversion: only a confirmed server outcome can consume this context.
 */
import { SOURCES, type Source } from "./contract.js";
import { classifySource, sameSite } from "./source.js";

const DAY = 86_400_000;
const IDLE = 30 * 60_000;
const COOKIE = "__Host-dd-journey-v1";
const CHANNELS = [...SOURCES, "email", "qr", "unknown"] as const;
type Channel = (typeof CHANNELS)[number];
export type Consent = "off" | "visit" | "return";
export interface AttributionOptions {
  /** Exact HTTPS origin from the site's reviewed configuration. */
  origin: string;
  /** A separate approval for attribution. Aggregate statistics never qualify. */
  approved: boolean;
  /** From the private register. Missing and restricted profiles always decline. */
  privacy: "public" | "restricted";
  /** Live consent check, also called before a conversion. */
  consent: () => Consent;
  /** Only publicly reviewed pages can participate. Default is deny. */
  publicPage: (path: string) => boolean;
}

export interface Attribution {
  first: Channel;
  lastNonDirect: Channel;
  visit: Channel;
  returning: boolean;
  assists: Channel[];
}

interface State extends Attribution {
  mode: Exclude<Consent, "off">;
  since: number;
  last: number;
  browser: string;
}

const valid = (s: unknown): s is Channel => CHANNELS.includes(s as Channel);
const known = (c: Channel) => c !== "direct" && c !== "unknown";

function source(): Channel | null {
  const url = new URL(location.href);
  if (sameSite(url.href, document.referrer)) return null;
  const medium = url.searchParams.get("utm_medium");
  if (medium === "email") return "email";
  if (medium === "offline" && url.searchParams.get("utm_source") === "qr") return "qr";
  return classifySource({ url: url.href, referrer: document.referrer });
}

/** Rebuild by allowlist, including when reading untrusted conversion input. */
export function attributionFields(input: unknown): Attribution | null {
  if (!input || typeof input !== "object") return null;
  const { first, lastNonDirect, visit, returning, assists } = input as Attribution;
  if (!valid(first) || !valid(lastNonDirect) || !valid(visit) || typeof returning !== "boolean" ||
      !Array.isArray(assists) || assists.length > CHANNELS.length || !assists.every(valid)) return null;
  return { first, lastNonDirect, visit, returning, assists: [...new Set(assists.filter(known))] };
}

function read(mode: Consent, now: number): State | null {
  const raw = document.cookie.split("; ").find(c => c.startsWith(COOKIE + "="));
  if (!raw) return null;
  try {
    const saved = JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1)));
    const fields = attributionFields(saved);
    const { since, last, browser } = saved;
    if (!fields || mode !== saved.mode || !Number.isSafeInteger(since) || !Number.isSafeInteger(last) ||
        since > last || last > now || now - since >= 30 * DAY || typeof browser !== "string" ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(browser)) return null;
    return { ...fields, since, last, browser, mode: saved.mode };
  } catch {
    return null;
  }
}

/** Invoke immediately on withdrawal or a downgrade, even when leaving the site. */
export function forgetAttribution(): void {
  try {
    document.cookie = COOKIE + "=; Path=/; Secure; SameSite=Lax; Max-Age=0";
  } catch {
    // Unavailable storage cannot be used for attribution.
  }
}

/** Call once per public page arrival. Use currentAttribution at conversion time. */
export function arrive(options: AttributionOptions): Attribution | null {
  return context(options, true);
}

export function currentAttribution(options: AttributionOptions): Attribution | null {
  return context(options, false);
}

function context(options: AttributionOptions, arrival: boolean): Attribution | null {
  try {
    const consent = options.consent();
    if (consent !== "visit" && consent !== "return") return null;
    const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
    if (gpc || navigator.webdriver || options.approved !== true ||
        options.origin !== location.origin || location.protocol !== "https:" ||
        options.privacy !== "public" ||
        options.publicPage(location.pathname) !== true) {
      forgetAttribution();
      return null;
    }
    const now = Date.now();
    let state = read(consent, now);
    const idle = state && now - state.last >= IDLE;
    if (!arrival) {
      if (!state || idle) return null;
      return attributionFields(state);
    }
    const incoming = source();
    if (!state || (idle && consent === "visit")) {
      const first = incoming ?? "unknown";
      state = { mode: consent, browser: crypto.randomUUID(), since: now, last: now,
        first, visit: first, returning: false, lastNonDirect: known(first) ? first : "unknown", assists: [] };
    } else {
      if (idle) state.returning = true;
      if (idle || incoming !== null) {
        const channel = incoming ?? "unknown";
        if (known(state.visit) && channel !== state.visit && !state.assists.includes(state.visit)) {
          state.assists.push(state.visit);
        }
        state.visit = channel;
        if (known(channel)) state.lastNonDirect = channel;
      }
      state.last = now;
    }
    const seconds = Math.floor((state.since + 30 * DAY - now) / 1000);
    const expiry = "; Max-Age=" + (consent === "return" ? seconds : Math.min(IDLE / 1000, seconds));
    document.cookie = COOKIE + "=" + encodeURIComponent(JSON.stringify(state)) + "; Path=/; Secure; SameSite=Lax" + expiry;
    const saved = read(consent, now);
    return saved?.browser === state.browser && saved.last === now ? attributionFields(saved) : null;
  } catch {
    forgetAttribution();
    return null;
  }
}

/**
 * Aggregate one single-client, single-period stream of already deduplicated
 * server outcomes. Each source dimension reconciles to the total independently.
 * Assists are explicitly non-additive. Never expose a row per person.
 */
export function attributionTotals(outcomes: Iterable<unknown>) {
  const counts = () => Object.fromEntries(CHANNELS.map(c => [c, 0])) as Record<Channel, number>;
  const result = { version: 1 as const, total: 0, attributed: 0, returning: 0,
    first: counts(), lastNonDirect: counts(), visit: counts(), assists: counts() };
  for (const raw of outcomes) {
    const row = attributionFields(raw);
    result.total++;
    for (const key of ["first", "lastNonDirect", "visit"] as const) {
      result[key][row?.[key] ?? "unknown"]++;
    }
    if (row && row.first !== "unknown") result.attributed++;
    if (row?.returning) result.returning++;
    for (const assist of row?.assists ?? []) result.assists[assist]++;
  }
  return result;
}
