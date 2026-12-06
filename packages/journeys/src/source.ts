/**
 * Where a visit came from, worked out from the landing URL and the referrer.
 * Nothing is stored, so the answer is only known on the page the visitor
 * arrived on: on any later page of the same site it is `null`.
 *
 * Paid adverts are deliberately not measured. The UK statistics exception
 * (PECR Schedule A1 paragraph 5, in force 5 February 2026) covers improving the
 * site, and the ICO excludes advert performance from it. A paid arrival is
 * "other" and its campaign tag is dropped.
 */
import type { Source } from "./contract.js";

/** The tags every link we control carries. `qr` and `email` name the piece in utm_campaign. */
export const LINK_TAGS = {
  "google-profile": { utm_source: "google", utm_medium: "organic", utm_campaign: "gbp_profile" },
  "instagram-bio": { utm_source: "instagram", utm_medium: "social", utm_campaign: "bio" },
  "facebook-bio": { utm_source: "facebook", utm_medium: "social", utm_campaign: "bio" },
  qr: { utm_source: "qr", utm_medium: "offline" },
  email: { utm_medium: "email" },
} as const satisfies Record<string, Partial<Record<UtmKey, string>>>;

export type Placement = keyof typeof LINK_TAGS;
type UtmKey = "utm_source" | "utm_medium" | "utm_campaign";
const UTM_KEYS: readonly UtmKey[] = ["utm_source", "utm_medium", "utm_campaign"];

const TAG_VALUE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const PAID_MEDIUM = /^(cpc|ppc|cpm|cpv|paid|paid[_-]?(search|social)|display|banner|ads?|affiliate|retargeting)$/;
const PAID_CLICK_ID = ["gclid", "gbraid", "wbraid", "msclkid", "ttclid"];

const SEARCH_HOST = /(^|\.)(google\.[a-z.]{2,6}|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com|startpage\.com|qwant\.com|yandex\.[a-z.]{2,6})$/;
const SOCIAL_HOST = /(^|\.)(instagram\.com|facebook\.com|fb\.me|messenger\.com|threads\.net|threads\.com|tiktok\.com|x\.com|twitter\.com|t\.co|linkedin\.com|lnkd\.in|pinterest\.[a-z.]{2,6}|youtube\.com|youtu\.be|snapchat\.com|nextdoor\.[a-z.]{2,6}|reddit\.com)$/;
const SOCIAL_SOURCE = /^(instagram|facebook|ig|fb|tiktok|linkedin|x|twitter|threads|youtube|pinterest|snapchat|nextdoor|reddit)$/;

function parse(url: string | undefined): URL | null {
  if (!url) return null;
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

const bare = (host: string): string => host.toLowerCase().replace(/^www\./, "");

/** True when the referrer is a page of the site the visitor is now on (www and apex are one site). */
export function sameSite(url: string, referrer: string | undefined): boolean {
  const here = parse(url);
  const from = parse(referrer);
  return !!here && !!from && /^https?:$/.test(from.protocol) && bare(here.hostname) === bare(from.hostname);
}

function isPaid(url: URL): boolean {
  const medium = (url.searchParams.get("utm_medium") ?? "").trim().toLowerCase();
  return PAID_MEDIUM.test(medium) || PAID_CLICK_ID.some((id) => url.searchParams.has(id));
}

/** A tag value we are willing to store: short, plain, and never a long run of digits (which could be an id). */
function cleanValue(value: string | null): string {
  const v = (value ?? "").trim().toLowerCase();
  return TAG_VALUE.test(v) && !/\d{6,}/.test(v) ? v : "-";
}

/** `utm_source/utm_medium/utm_campaign` of a landing URL, or "" when it is untagged or paid. */
export function campaignTag(url: string): string {
  const here = parse(url);
  if (!here || !here.searchParams.has("utm_source") || isPaid(here)) return "";
  return UTM_KEYS.map((key) => cleanValue(here.searchParams.get(key))).join("/");
}

/** Stored tags come back from the browser, so the Worker checks them again. */
export function isCampaignTag(tag: string): boolean {
  const parts = tag.split("/");
  return parts.length === 3 && parts.every((p) => p === "-" || cleanValue(p) === p);
}

/**
 * How the visitor arrived. `null` means the referrer is another page of this
 * site, so the source cannot be known without storing something.
 */
export function classifySource(input: { url: string; referrer?: string }): Source | null {
  const here = parse(input.url);
  if (!here) return null;
  if (sameSite(input.url, input.referrer)) return null;
  if (isPaid(here)) return "other";
  const source = (here.searchParams.get("utm_source") ?? "").trim().toLowerCase();
  const medium = (here.searchParams.get("utm_medium") ?? "").trim().toLowerCase();
  const campaign = (here.searchParams.get("utm_campaign") ?? "").trim().toLowerCase();
  if (source) {
    const profile = LINK_TAGS["google-profile"];
    if (source === profile.utm_source && campaign === profile.utm_campaign) return "google-profile";
    if (medium === "social" || SOCIAL_SOURCE.test(source)) return "social";
    if (medium === "organic" && SEARCH_HOST.test(`${source}.com`)) return "search";
    return "other";
  }
  if (!input.referrer) return "direct";
  const from = parse(input.referrer);
  if (!from || !/^https?:$/.test(from.protocol)) return "other";
  const host = from.hostname.toLowerCase();
  // Gmail and other Google apps send a google.com referrer without being a search.
  if (/^(mail|docs|drive|calendar|accounts)\.google\./.test(host)) return "other";
  if (SOCIAL_HOST.test(host)) return "social";
  if (SEARCH_HOST.test(host)) return "search";
  return "other";
}

/** {@link classifySource} for the page being viewed. Browser only; call it only where statistics are allowed. */
export function currentSource(): Source | null {
  const g = globalThis as { location?: { href: string }; document?: { referrer: string } };
  if (!g.location || !g.document) return null;
  return classifySource({ url: g.location.href, referrer: g.document.referrer });
}

/** The link with the tags for where it is placed; other parameters and the fragment are kept. */
export function tagLink(url: string, placement: Placement, extra: Partial<Record<UtmKey, string>> = {}): string {
  const tagged = new URL(url);
  const tags: Partial<Record<UtmKey, string>> = { ...extra, ...LINK_TAGS[placement] };
  for (const key of UTM_KEYS) {
    const value = tags[key];
    if (!value) throw new Error(`${placement} links need ${key}`);
    if (cleanValue(value) !== value) throw new Error(`${key}=${value} must be lower case letters, digits, - or _`);
    tagged.searchParams.set(key, value);
  }
  return tagged.toString();
}

/** What is wrong with a link's tags for its placement; empty when it is tagged correctly. */
export function tagProblems(url: string, placement: Placement): string[] {
  const link = parse(url);
  if (!link) return ["not a URL"];
  const fixed: Partial<Record<UtmKey, string>> = LINK_TAGS[placement];
  return UTM_KEYS.flatMap((key) => {
    const got = link.searchParams.get(key);
    if (!got) return [`${key} is missing`];
    if (fixed[key] && got !== fixed[key]) return [`${key} is ${got}, expected ${fixed[key]}`];
    return cleanValue(got) === got ? [] : [`${key} must be lower case letters, digits, - or _`];
  });
}
