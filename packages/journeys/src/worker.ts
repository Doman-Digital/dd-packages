/**
 * The Worker half. Each event adds one to a daily total in the site's own D1
 * database; no row per event is ever written. The request's IP address, user
 * agent, cookies and full URL are never stored. The user agent is read once, to
 * leave out bots and our own monitors, and then dropped.
 *
 * The same path hands a finished day's totals to Doman Digital's nightly reader,
 * and only to a request signed with its key (the site holds the public half).
 */
import { DAILY_CAP, FORM_NAME, KINDS, READ_PUBLIC_KEY, READ_SCHEME, READ_VERSION, SOURCES, TAPS, type Hit, type Total } from "./contract.js";
import { cleanPath } from "./paths.js";
import { isCampaignTag } from "./source.js";

/** The parts of a D1 binding this uses. */
export interface JourneyStatement {
  bind(...values: unknown[]): JourneyStatement;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<{ results: T[] }>;
}

export interface JourneyDatabase {
  prepare(sql: string): JourneyStatement;
  batch(statements: JourneyStatement[]): Promise<unknown>;
}

export interface JourneyHandlerOptions {
  /** The production hostnames. Anything else (staging, previews, localhost) is not counted or read. */
  hosts: readonly string[];
  /** Events counted per UTC day before counting stops. It keeps the account's D1 allowance for everything else. */
  dailyCap?: number;
  /** For tests: the public key the read route trusts (base64, raw Ed25519). */
  readKey?: string;
  /** For tests. */
  now?: () => Date;
}

const MAX_BODY = 1024;
/** How far a signed read's clock may differ from ours, in seconds. */
const SKEW = 300;
/** The row that counts a day's events, for the cap. */
const TALLY = "_hits";
// DD's own probes, then crawlers and tools. Matches the reader's list in dd-netcup-config client-metrics.
const NOT_A_PERSON = /DD-Checks\/|^Gatus\/|UptimeRobot\/|SentryUptimeBot\/|^dd-|\(dd-|claude-kit|trawl|Portal \(admin@|(?<!cu)bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|curl|wget|python|node-fetch|undici/i;

export const SQL = {
  create:
    "CREATE TABLE IF NOT EXISTS journeys (day TEXT NOT NULL, kind TEXT NOT NULL, page TEXT NOT NULL, detail TEXT NOT NULL, " +
    "source TEXT NOT NULL, tag TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind, page, detail, source, tag)) WITHOUT ROWID",
  // ?1 day, ?2 cap. It stops at cap + 1, so past the cap nothing at all is written.
  tally:
    `INSERT INTO journeys (day, kind, page, detail, source, tag, n) VALUES (?1, '${TALLY}', '', '', '', '', 1) ` +
    "ON CONFLICT (day, kind, page, detail, source, tag) DO UPDATE SET n = n + 1 WHERE n <= ?2",
  // ?1 day, ?2 kind, ?3 page, ?4 detail, ?5 source, ?6 tag, ?7 cap
  add:
    "INSERT INTO journeys (day, kind, page, detail, source, tag, n) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 1 " +
    `WHERE (SELECT n FROM journeys WHERE day = ?1 AND kind = '${TALLY}' AND page = '' AND detail = '' AND source = '' AND tag = '') <= ?7 ` +
    "ON CONFLICT (day, kind, page, detail, source, tag) DO UPDATE SET n = n + 1",
  read: "SELECT kind, page, detail, source, tag, n FROM journeys WHERE day = ?1 ORDER BY kind, page, detail, source, tag",
} as const;

const done = (status: number, headers: Record<string, string> = {}): Response =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** The total a posted event adds one to, or null when it is not one of ours. */
export function readHit(raw: unknown): Omit<Total, "n"> | null {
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
  return { kind, page: cleanPath(hit.p), detail, source, tag };
}

const utcDay = (when: Date): string => when.toISOString().slice(0, 10);
const noTable = (error: unknown): boolean => error instanceof Error && /no such table/i.test(error.message);
const reason = (error: unknown): string => (error instanceof Error ? error.message : "unknown error");

async function count(db: JourneyDatabase, day: string, total: Omit<Total, "n">, cap: number): Promise<void> {
  const write = () =>
    db.batch([
      db.prepare(SQL.tally).bind(day, cap),
      db.prepare(SQL.add).bind(day, total.kind, total.page, total.detail, total.source, total.tag, cap),
    ]);
  try {
    await write();
  } catch (error) {
    if (!noTable(error)) throw error;
    // The first event on a new database makes its own table, so a site needs no migration step.
    await db.prepare(SQL.create).run();
    await write();
  }
}

const bytes = (base64: string): Uint8Array<ArrayBuffer> => {
  const text = atob(base64.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
};

/** True when the request carries a current signature for this host and day. */
async function signed(request: Request, host: string, day: string, publicKey: string, now: Date): Promise<boolean> {
  const match = /^DD-Journeys t=(\d{1,12}),sig=([A-Za-z0-9_+/-]{80,100}={0,2})$/.exec(request.headers.get("Authorization") ?? "");
  if (!match) return false;
  const [, time = "", signature = ""] = match;
  if (Math.abs(now.getTime() / 1000 - Number(time)) > SKEW) return false;
  try {
    const key = await crypto.subtle.importKey("raw", bytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    const message = new TextEncoder().encode([READ_SCHEME, host, day, time].join("\n"));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, bytes(signature), message);
  } catch {
    return false;
  }
}

async function read(request: Request, db: JourneyDatabase | undefined, options: JourneyHandlerOptions): Promise<Response> {
  const url = new URL(request.url);
  if (!options.hosts.includes(url.hostname)) return done(404);
  const day = url.searchParams.get("day") ?? "";
  const now = options.now?.() ?? new Date();
  if (!(await signed(request, url.hostname, day, options.readKey ?? READ_PUBLIC_KEY, now))) return done(403);
  // Only a finished day: today's totals would change between two looks.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= utcDay(now)) return done(400);
  // 503 and not an empty day, so a site without its database is never read as a quiet one.
  if (!db) return done(503);

  let rows: Total[];
  try {
    rows = (await db.prepare(SQL.read).bind(day).all<Total>()).results;
  } catch (error) {
    if (!noTable(error)) {
      console.error("journeys: the day was not read", reason(error));
      return done(503);
    }
    rows = [];
  }
  const cap = options.dailyCap ?? DAILY_CAP;
  const body = {
    version: READ_VERSION,
    day,
    capped: rows.some((row) => row.kind === TALLY && row.n > cap),
    rows: rows.filter((row) => row.kind !== TALLY),
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

/**
 * Answer the endpoint. Route `ENDPOINT` to this. Without the database an event is
 * answered 204 and counts nothing, and it never throws into the site's Worker.
 */
export async function handleJourney(request: Request, db: JourneyDatabase | undefined, options: JourneyHandlerOptions): Promise<Response> {
  if (request.method === "GET") return read(request, db, options);
  if (request.method !== "POST") return done(405, { Allow: "GET, POST" });
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin) return done(403);
  if (!options.hosts.includes(url.hostname)) return done(204);
  if (request.headers.get("Sec-GPC") === "1") return done(204);
  const agent = request.headers.get("User-Agent");
  if (!agent || NOT_A_PERSON.test(agent)) return done(204);
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return done(413);

  let total: Omit<Total, "n"> | null = null;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return done(413);
    total = readHit(JSON.parse(body));
  } catch {
    return done(400);
  }
  if (!total) return done(400);
  try {
    if (db) await count(db, utcDay(options.now?.() ?? new Date()), total, options.dailyCap ?? DAILY_CAP);
  } catch (error) {
    console.error("journeys: the event was not counted", reason(error));
  }
  return done(204);
}
