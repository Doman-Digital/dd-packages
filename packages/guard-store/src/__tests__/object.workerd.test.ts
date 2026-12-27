/** The real Durable Object on Cloudflare's engine: many calls at once, and real expiry, in this Worker and in one of its own. */
// @ts-expect-error the module exists only inside workerd
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { guardStore, type GuardStoreNamespace, type Limit } from "../index.js";

const bindings = env as { GUARD_STORE: GuardStoreNamespace; OTHER_WORKER: GuardStoreNamespace };

describe.each(["GUARD_STORE", "OTHER_WORKER"] as const)("bound as %s", (binding) => {
  const store = guardStore(bindings[binding]);
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const allowed = (results: { success: boolean }[]) => results.filter((r) => r.success).length;

  describe.each(["sliding", "fixed"] as const)("%s window", (window) => {
    const limit: Limit = { name: "burst", max: 10, windowSeconds: 1, window };

    it("lets exactly max through when 25 arrive at once, and opens again after the window", async () => {
      const burst = () => Promise.all(Array.from({ length: 25 }, () => store.hit(limit, window)));
      expect(allowed(await burst())).toBe(10);
      expect((await store.peek(limit, window)).success).toBe(false);
      expect((await store.hit(limit, `${window}-other`)).success).toBe(true);
      await wait(1100);
      expect(allowed(await burst())).toBe(10);
    });
  });

  it("gives a claim to exactly one of 25 callers, and again once it expires", async () => {
    const race = async () => (await Promise.all(Array.from({ length: 25 }, () => store.claim("run", 1)))).filter(Boolean).length;
    expect(await race()).toBe(1);
    await wait(1100);
    expect(await race()).toBe(1);
  });

  it("keeps a value, replaces it, and lets it expire", async () => {
    await store.write("v", { a: 1 }, 60);
    await store.write("v", { a: 2 }, 1);
    expect(await store.read("v")).toEqual({ a: 2 });
    await wait(1100);
    expect(await store.read("v")).toBeNull();
  });

  it("passes a bad limit back as an error", async () => {
    await expect(store.hit({ name: "bad", max: 0, windowSeconds: 1, window: "fixed" }, "a")).rejects.toThrow("max must be a whole number from 1");
  });

  it("releases a claim for its holder only, and forgets a removed value", async () => {
    expect(await store.claim("lock", 60, "a")).toBe(true);
    expect(await store.release("lock", "b")).toBe(false);
    expect(await store.release("lock", "a")).toBe(true);
    expect(await store.claim("lock", 60, "b")).toBe(true);
    await store.write("removed", { n: 1 }, 60);
    await store.remove("removed");
    expect(await store.read("removed")).toBeNull();
  });
});
