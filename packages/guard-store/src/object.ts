import { claim, expire, fixedWindow, readValue, slidingWindow, writeValue, type GuardStorage, type LimitResult } from "./rules.js";

/** What the Durable Object answers over RPC. */
export interface GuardStoreRpc {
  fixed(max: number, windowSeconds: number, record: boolean): Promise<LimitResult>;
  sliding(max: number, windowSeconds: number, record: boolean): Promise<LimitResult>;
  claim(ttlSeconds: number): Promise<boolean>;
  read(): Promise<unknown>;
  write(value: unknown, ttlSeconds: number): Promise<void>;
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
    claim(ttlSeconds: number) {
      return claim(storageOf(this), Date.now(), ttlSeconds);
    }
    read() {
      return readValue(storageOf(this), Date.now());
    }
    write(value: unknown, ttlSeconds: number) {
      return writeValue(storageOf(this), Date.now(), value, ttlSeconds);
    }
    alarm() {
      return expire(storageOf(this), Date.now());
    }
  }
  return GuardStore;
}
