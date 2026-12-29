import {
  claim,
  expire,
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

/** What the Durable Object answers over RPC. */
export interface GuardStoreRpc {
  fixed(max: number, windowSeconds: number, record: boolean): Promise<LimitResult>;
  sliding(max: number, windowSeconds: number, record: boolean): Promise<LimitResult>;
  claim(ttlSeconds: number, holder?: string): Promise<boolean>;
  release(holder: string): Promise<boolean>;
  read(): Promise<unknown>;
  write(value: unknown, ttlSeconds: number): Promise<void>;
  remove(): Promise<void>;
  writeIfAbsent(value: unknown, ttlSeconds: number): Promise<boolean>;
  take(): Promise<unknown>;
  listAdd(members: string[], at: number, keepSeconds: number, keepEarliest: boolean): Promise<void>;
  listDue(before: number, limit: number): Promise<string[]>;
  listRemove(members: string[]): Promise<void>;
}

const storageOf = (object: unknown) => (object as { ctx: { storage: GuardStorage } }).ctx.storage;

/**
 * The Durable Object class, built on the `DurableObject` the Worker imports. It is passed in because
 * `cloudflare:workers` exists only inside a Worker, and this package also loads in Node for a site's build and tests.
 *
 *     import { DurableObject } from "cloudflare:workers";
 *     import { guardStoreOn } from "@domandigital/guard-store";
 *     export class GuardStore extends guardStoreOn(DurableObject) {}
 *
 * There is one object per key. An object handles one call at a time while it reads and writes its storage, so each
 * count and each claim is exact without a lock. An alarm deletes the object's data when its record ends.
 */
export function guardStoreOn<Base extends abstract new (...args: any[]) => object>(DurableObject: Base): Base & (abstract new (...args: any[]) => GuardStoreRpc) {
  abstract class GuardStore extends DurableObject implements GuardStoreRpc {
    fixed(max: number, windowSeconds: number, record: boolean) {
      return fixedWindow(storageOf(this), Date.now(), max, windowSeconds, record);
    }
    sliding(max: number, windowSeconds: number, record: boolean) {
      return slidingWindow(storageOf(this), Date.now(), max, windowSeconds, record);
    }
    claim(ttlSeconds: number, holder?: string) {
      return claim(storageOf(this), Date.now(), ttlSeconds, holder);
    }
    release(holder: string) {
      return release(storageOf(this), Date.now(), holder);
    }
    read() {
      return readValue(storageOf(this), Date.now());
    }
    write(value: unknown, ttlSeconds: number) {
      return writeValue(storageOf(this), Date.now(), value, ttlSeconds);
    }
    remove() {
      return removeValue(storageOf(this));
    }
    writeIfAbsent(value: unknown, ttlSeconds: number) {
      return writeValueIfAbsent(storageOf(this), Date.now(), value, ttlSeconds);
    }
    take() {
      return takeValue(storageOf(this), Date.now());
    }
    listAdd(members: string[], at: number, keepSeconds: number, keepEarliest: boolean) {
      return listAdd(storageOf(this), Date.now(), members, at, keepSeconds, keepEarliest);
    }
    listDue(before: number, limit: number) {
      return listDue(storageOf(this), Date.now(), before, limit);
    }
    listRemove(members: string[]) {
      return listRemove(storageOf(this), Date.now(), members);
    }
    alarm() {
      return expire(storageOf(this), Date.now());
    }
  }
  return GuardStore;
}
