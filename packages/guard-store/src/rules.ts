/**
 * The counting rules, over the few storage calls they need. The Durable Object and the in-memory store both run these,
 * so a site's unit tests exercise the same rules as production.
 *
 * Every record carries the time it ends. A record past that time counts as absent, whether or not the alarm that
 * deletes it has run yet.
 */

export interface LimitResult {
  /** True when this request is within the limit. */
  success: boolean;
  /** How many more would be let through now. */
  remaining: number;
  /** Epoch milliseconds when a refused caller can expect to be let through again. */
  reset: number;
}

export interface GuardStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(time: number): Promise<void>;
}

interface Ends {
  ends: number;
}
type FixedWindow = Ends & { count: number };
type SlidingWindow = Ends & { hits: number[] };
type Value = Ends & { value: unknown };
type Claim = Ends & { holder?: string };

const KEY = "record";

/** A sliding window keeps one timestamp per hit, so it is for small limits. */
export const SLIDING_MAX = 1000;

function whole(name: string, value: number, max = Number.MAX_SAFE_INTEGER): void {
  if (!Number.isInteger(value) || value < 1 || value > max) throw new RangeError(`${name} must be a whole number from 1 to ${max}, got ${value}`);
}

async function current<T extends Ends>(storage: GuardStorage, now: number): Promise<T | undefined> {
  const record = await storage.get<T>(KEY);
  return record && record.ends > now ? record : undefined;
}

async function save(storage: GuardStorage, record: Ends): Promise<void> {
  await storage.put(KEY, record);
  await storage.setAlarm(record.ends);
}

/** Counts every hit, refused ones too, until the window ends. The window starts at the first hit. */
export async function fixedWindow(storage: GuardStorage, now: number, max: number, windowSeconds: number, record: boolean): Promise<LimitResult> {
  whole("max", max);
  whole("windowSeconds", windowSeconds);
  const found = await current<FixedWindow>(storage, now);
  const window = found ?? { count: 0, ends: now + windowSeconds * 1000 };
  if (!record) return { success: window.count < max, remaining: Math.max(0, max - window.count), reset: window.ends };
  window.count += 1;
  // The end does not move after the first hit, so neither does the alarm.
  if (found) await storage.put(KEY, window);
  else await save(storage, window);
  return { success: window.count <= max, remaining: Math.max(0, max - window.count), reset: window.ends };
}

/** At most `max` accepted hits in any `windowSeconds`. A refused hit is not counted. */
export async function slidingWindow(storage: GuardStorage, now: number, max: number, windowSeconds: number, record: boolean): Promise<LimitResult> {
  whole("max", max, SLIDING_MAX);
  whole("windowSeconds", windowSeconds);
  const span = windowSeconds * 1000;
  const hits = ((await current<SlidingWindow>(storage, now))?.hits ?? []).filter((at) => at > now - span);
  const success = hits.length < max;
  if (success && record) {
    hits.push(now);
    await save(storage, { hits, ends: now + span } as SlidingWindow);
  }
  return { success, remaining: Math.max(0, max - hits.length), reset: (hits[0] ?? now) + span };
}

/** Set if absent, with an expiry: Redis `SET key holder NX EX ttl`. */
export async function claim(storage: GuardStorage, now: number, ttlSeconds: number, holder?: string): Promise<boolean> {
  whole("ttlSeconds", ttlSeconds);
  if (await current(storage, now)) return false;
  await save(storage, (holder === undefined ? { ends: now + ttlSeconds * 1000 } : { ends: now + ttlSeconds * 1000, holder }) as Claim);
  return true;
}

/** Ends a claim early, for its holder only: a claim that expired and went to someone else is left alone. */
export async function release(storage: GuardStorage, now: number, holder: string): Promise<boolean> {
  const found = await current<Claim>(storage, now);
  if (!found || found.holder !== holder) return false;
  await storage.deleteAll();
  return true;
}

export async function readValue(storage: GuardStorage, now: number): Promise<unknown> {
  return (await current<Value>(storage, now))?.value ?? null;
}

export async function writeValue(storage: GuardStorage, now: number, value: unknown, ttlSeconds: number): Promise<void> {
  whole("ttlSeconds", ttlSeconds);
  await save(storage, { value, ends: now + ttlSeconds * 1000 } as Value);
}

/** Forgets a value before it expires. */
export async function removeValue(storage: GuardStorage): Promise<void> {
  await storage.deleteAll();
}

/** Run by the alarm. A record renewed since the alarm was set is kept, and the alarm set again. */
export async function expire(storage: GuardStorage, now: number): Promise<void> {
  const record = await current(storage, now);
  if (record) await storage.setAlarm(record.ends);
  else await storage.deleteAll();
}
