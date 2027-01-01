import type { GuardStoreRpc } from "./object.js";
import {
  claim,
  fixedWindow,
  listAdd,
  listDue,
  listRemove,
  readValue,
  release,
  removeValue,
  slidingWindow,
  takeValue,
  writeValue,
  writeValueIfAbsent,
  type GuardStorage,
  type LimitResult,
} from "./rules.js";

export interface Limit {
  /** Names the counter, for example `contact:hour`. Two limits with one name share a counter. */
  name: string;
  max: number;
  windowSeconds: number;
  /**
   * `sliding`: at most `max` accepted in any window, refused hits not counted, `max` up to 1000.
   * `fixed`: every hit counted until the window ends, any size.
   */
  window: "sliding" | "fixed";
}

export interface GuardStore {
  /** Counts one request against `limit` for `id` and says whether it is within it. */
  hit(limit: Limit, id: string): Promise<LimitResult>;
  /** The same answer, recording nothing. */
  peek(limit: Limit, id: string): Promise<LimitResult>;
  /** True the first time `key` is claimed within `ttlSeconds`, false after that. Name a `holder` to release it early. */
  claim(key: string, ttlSeconds: number, holder?: string): Promise<boolean>;
  /** Ends `holder`'s claim early. False when it has already ended, or belongs to someone else. */
  release(key: string, holder: string): Promise<boolean>;
  /** The value last written, or null when there is none or it has expired. */
  read<T>(key: string): Promise<T | null>;
  /** Keeps a small value that survives a structured clone. Never the only copy of anything: it expires. */
  write(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Forgets a value before it expires. */
  remove(key: string): Promise<void>;
  /** Writes only when no value is held, and says whether it did. */
  writeIfAbsent(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  /** The value, forgotten in the same step so that only one caller gets it, or null. */
  take<T>(key: string): Promise<T | null>;
  /** Members that each have a time and end `keepSeconds` after it. Small queues only: see `LIST_MAX`. */
  timedList(key: string, keepSeconds: number): TimedList;
}

export interface TimedList {
  /** Puts `members` at time `at`, in epoch milliseconds. With `keepEarliest`, a member already there only moves earlier. */
  add(members: string[], at: number, keepEarliest?: boolean): Promise<void>;
  /** Up to `limit` members timed at or before `before`, earliest first. They stay until removed or ended. */
  due(before: number, limit: number): Promise<string[]>;
  remove(members: string[]): Promise<void>;
}

/** The parts of a Durable Object binding this uses. */
export interface GuardStoreNamespace {
  idFromName(name: string): unknown;
  get(id: any): unknown;
  jurisdiction?(name: "eu"): GuardStoreNamespace;
}

export interface GuardStoreOptions {
  /** Where the objects live. `eu` unless set to null. */
  jurisdiction?: "eu" | null;
  /** A call that takes longer rejects. Defaults to 3000. */
  timeoutMs?: number;
  /**
   * How often `read`, `write`, `remove` and a timed list's `due` are asked, `timeoutMs` each, when no answer comes.
   * Defaults to 1. A first call that only seemed lost can still land, even after a later change to the same key, so use
   * it for keys that are written once, such as a link with a random token. `claim`, `release`, `writeIfAbsent`, `take`
   * and a timed list's `add` and `remove` are not asked again for being late, and may take all of that time together.
   * `hit` and `peek` keep to one `timeoutMs`, because a limit that is late should let people through.
   */
  tries?: number;
  /** Mixed into every key before it is hashed, so an IP address cannot be found by trying them all. */
  salt?: string;
}

class NoAnswer extends Error {}

/** Object names are hashes: no IP address, email or user id is ever stored as a name. */
async function objectName(kind: string, key: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([salt, kind, key]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function placed(namespace: GuardStoreNamespace, jurisdiction: "eu" | null): GuardStoreNamespace {
  if (!jurisdiction) return namespace;
  if (!namespace.jurisdiction) throw new Error("this binding has no jurisdiction support");
  try {
    return namespace.jurisdiction(jurisdiction);
  } catch (error) {
    // `wrangler dev` and the Workers test runner have no jurisdictions. Cloudflare itself never gives this answer.
    if (/not implemented in workerd/.test(String(error))) return namespace;
    throw error;
  }
}

/**
 * The store behind a binding. Every method rejects when the store cannot answer, and the caller decides what that means:
 * a form should let the visitor through and report it, because a lost enquiry costs more than an extra one.
 */
export function guardStore(namespace: GuardStoreNamespace, options: GuardStoreOptions = {}): GuardStore {
  const { jurisdiction = "eu", timeoutMs = 3000, tries = 1, salt = "" } = options;
  if (!Number.isInteger(tries) || tries < 1) throw new RangeError("tries must be a whole number from 1");

  /** One question, and one more for `retryable` errors only. Rejects with NoAnswer after `patience` ms. */
  async function ask<T>(kind: string, key: string, call: (object: GuardStoreRpc) => Promise<T>, again = true, patience = timeoutMs): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new NoAnswer(`guard store gave no answer in ${patience} ms`)), patience);
    });
    const answer = async () => {
      const ns = placed(namespace, jurisdiction);
      const id = ns.idFromName(await objectName(kind, key, salt));
      try {
        return await call(ns.get(id) as GuardStoreRpc);
      } catch (error) {
        // An object that is moving or restarting drops the call. Cloudflare marks that `retryable`, and asks for a fresh
        // stub. An overloaded object is left alone: another call only adds to its queue.
        const flags = error as { retryable?: unknown; overloaded?: unknown } | null;
        if (!again || flags?.retryable !== true || flags.overloaded === true) throw error;
        return call(ns.get(id) as GuardStoreRpc);
      }
    };
    try {
      return await Promise.race([answer(), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Values and reading a list, never a count or a claim: asked up to `tries` times while no answer comes. */
  async function askUntilAnswered<T>(kind: "value" | "list", key: string, call: (object: GuardStoreRpc) => Promise<T>): Promise<T> {
    for (let left = tries - 1; ; left -= 1) {
      try {
        return await ask(kind, key, call);
      } catch (error) {
        if (left <= 0 || !(error instanceof NoAnswer)) throw error;
      }
    }
  }

  const count = (limit: Limit, id: string, record: boolean) =>
    ask(`limit:${limit.window}`, JSON.stringify([limit.name, id]), (object) => object[limit.window](limit.max, limit.windowSeconds, record));

  /** For calls whose second answer would be wrong: asked once, with the time all the tries would have had. */
  const askOnce = <T>(kind: string, key: string, call: (object: GuardStoreRpc) => Promise<T>) => ask(kind, key, call, false, timeoutMs * tries);

  return {
    hit: (limit, id) => count(limit, id, true),
    peek: (limit, id) => count(limit, id, false),
    // Never asked twice: if the first call landed and only its answer was lost, a second would refuse the rightful caller.
    claim: (key, ttlSeconds, holder) => askOnce("claim", key, (object) => object.claim(ttlSeconds, holder)),
    release: (key, holder) => ask("claim", key, (object) => object.release(holder), true, timeoutMs * tries),
    read: <T>(key: string) => askUntilAnswered("value", key, (object) => object.read() as Promise<T | null>),
    write: (key, value, ttlSeconds) => askUntilAnswered("value", key, (object) => object.write(value, ttlSeconds)),
    remove: (key) => askUntilAnswered("value", key, (object) => object.remove()),
    // Once, for the same reason as a claim: a second call would find the first one's work and give the wrong answer.
    writeIfAbsent: (key, value, ttlSeconds) => askOnce("value", key, (object) => object.writeIfAbsent(value, ttlSeconds)),
    take: <T>(key: string) => askOnce("value", key, (object) => object.take() as Promise<T | null>),
    // A change to a list is not asked again when late: a first `add` that lands after a `remove` would bring a member back.
    timedList: (key, keepSeconds) => ({
      add: async (members, at, keepEarliest = false) => {
        if (members.length > 0) await ask("list", key, (object) => object.listAdd(members, at, keepSeconds, keepEarliest), true, timeoutMs * tries);
      },
      due: (before, limit) => askUntilAnswered("list", key, (object) => object.listDue(before, limit)),
      remove: async (members) => {
        if (members.length > 0) await ask("list", key, (object) => object.listRemove(members), true, timeoutMs * tries);
      },
    }),
  };
}

/** The same rules in this process's memory, for unit tests and local development. Never for production: each isolate has its own. */
export function memoryGuardStore(now: () => number = Date.now): GuardStore {
  const objects = new Map<string, { storage: GuardStorage; queue: Promise<unknown> }>();

  function run<T>(kind: string, key: string, call: (storage: GuardStorage) => Promise<T>): Promise<T> {
    const name = JSON.stringify([kind, key]);
    let object = objects.get(name);
    if (!object) {
      const data = new Map<string, unknown>();
      const storage: GuardStorage = {
        get: async <V>(k: string) => structuredClone(data.get(k)) as V | undefined,
        put: async (k, value) => void data.set(k, structuredClone(value)),
        deleteAll: async () => data.clear(),
        setAlarm: async () => {},
      };
      object = { storage, queue: Promise.resolve() };
      objects.set(name, object);
    }
    const { storage } = object;
    const result = object.queue.then(() => call(storage));
    object.queue = result.catch(() => {});
    return result;
  }

  const count = (limit: Limit, id: string, record: boolean) =>
    run(`limit:${limit.window}`, JSON.stringify([limit.name, id]), (storage) =>
      (limit.window === "sliding" ? slidingWindow : fixedWindow)(storage, now(), limit.max, limit.windowSeconds, record),
    );

  return {
    hit: (limit, id) => count(limit, id, true),
    peek: (limit, id) => count(limit, id, false),
    claim: (key, ttlSeconds, holder) => run("claim", key, (storage) => claim(storage, now(), ttlSeconds, holder)),
    release: (key, holder) => run("claim", key, (storage) => release(storage, now(), holder)),
    read: <T>(key: string) => run("value", key, (storage) => readValue(storage, now()) as Promise<T | null>),
    write: (key, value, ttlSeconds) => run("value", key, (storage) => writeValue(storage, now(), value, ttlSeconds)),
    remove: (key) => run("value", key, (storage) => removeValue(storage)),
    writeIfAbsent: (key, value, ttlSeconds) => run("value", key, (storage) => writeValueIfAbsent(storage, now(), value, ttlSeconds)),
    take: <T>(key: string) => run("value", key, (storage) => takeValue(storage, now()) as Promise<T | null>),
    timedList: (key, keepSeconds) => ({
      add: async (members, at, keepEarliest = false) => {
        if (members.length > 0) await run("list", key, (storage) => listAdd(storage, now(), members, at, keepSeconds, keepEarliest));
      },
      due: (before, limit) => run("list", key, (storage) => listDue(storage, now(), before, limit)),
      remove: async (members) => {
        if (members.length > 0) await run("list", key, (storage) => listRemove(storage, now(), members));
      },
    }),
  };
}
