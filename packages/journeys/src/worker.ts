/**
 * The Worker half: one Analytics Engine data point per event. The request's IP
 * address, user agent, cookies and full URL are never written. The user agent is
 * read once, to leave out bots and our own monitors, and then dropped.
 */
import { FORM_NAME, KINDS, SCHEMA, SOURCES, TAPS, type Hit } from "./contract.js";
import { cleanPath } from "./paths.js";
import { isCampaignTag } from "./source.js";

/** The part of an Analytics Engine binding this uses. */
export interface JourneyDataset {
  writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void;
}

export interface JourneyHandlerOptions {
  /** The client's slug in dd-repo-registry. */
  site: string;
  /** The production hostnames. Anything else (staging, previews, localhost) is not counted. */
  hosts: readonly string[];
}

const MAX_BODY = 1024;
// DD's own probes, then crawlers and tools. Matches the reader's list in dd-netcup-config client-metrics.
const NOT_A_PERSON = /DD-Checks\/|^Gatus\/|UptimeRobot\/|SentryUptimeBot\/|^dd-|\(dd-|claude-kit|trawl|Portal \(admin@|(?<!cu)bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|curl|wget|python|node-fetch|undici/i;

const done = (status: number, headers: Record<string, string> = {}): Response =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** The blobs for a posted event, or null when it is not one of ours. */
export function readHit(raw: unknown): string[] | null {
  if (!raw || typeof raw !== "object") return null;
  const hit = raw as Partial<Record<keyof Hit, unknown>>;
  const kind = KINDS.find((k) => k === hit.k);
  if (!kind || typeof hit.p !== "string" || !hit.p.startsWith("/")) return null;
  let detail = "";
  if (kind === "view") {
    if (typeof hit.f === "string" && hit.f.startsWith("/")) detail = cleanPath(hit.f);
  } else if (kind === "tap") {
    const tap = TAPS.find((t) => t === hit.t);
    if (!tap) return null;
    detail = tap;
  } else {
    if (typeof hit.n !== "string" || !FORM_NAME.test(hit.n)) return null;
    detail = hit.n;
  }
  const source = SOURCES.find((s) => s === hit.s) ?? "";
  const tag = source && typeof hit.u === "string" && isCampaignTag(hit.u) ? hit.u : "";
  return [SCHEMA, kind, cleanPath(hit.p), detail, source, tag];
}

/**
 * Answer the endpoint. Route `ENDPOINT` to this. Without the binding it answers
 * 204 and counts nothing, and it never throws into the site's Worker.
 */
export async function handleJourney(request: Request, dataset: JourneyDataset | undefined, options: JourneyHandlerOptions): Promise<Response> {
  if (request.method !== "POST") return done(405, { Allow: "POST" });
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin) return done(403);
  if (!options.hosts.includes(url.hostname)) return done(204);
  if (request.headers.get("Sec-GPC") === "1") return done(204);
  const agent = request.headers.get("User-Agent");
  if (!agent || NOT_A_PERSON.test(agent)) return done(204);
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return done(413);

  let blobs: string[] | null = null;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return done(413);
    blobs = readHit(JSON.parse(body));
  } catch {
    return done(400);
  }
  if (!blobs) return done(400);
  try {
    dataset?.writeDataPoint({ indexes: [options.site], blobs, doubles: [1] });
  } catch (error) {
    console.error("journeys: the data point was not written", error instanceof Error ? error.message : "unknown error");
  }
  return done(204);
}
