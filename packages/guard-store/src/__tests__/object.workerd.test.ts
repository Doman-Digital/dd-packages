/** The real Durable Object on Cloudflare's engine: many calls at once, and real expiry, in this Worker and in one of its own. */
// @ts-expect-error the module exists only inside workerd
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { guardStore, LIST_MAX, LIST_MEMBER_MAX, type GuardStoreNamespace, type Limit } from "../index.js";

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

  it("lets exactly one of 25 writers in, and gives a value to exactly one of 25 takers", async () => {
    const writes = await Promise.all(Array.from({ length: 25 }, (_, i) => store.writeIfAbsent("once", i, 60)));
    expect(writes.filter(Boolean)).toHaveLength(1);
    const takes = await Promise.all(Array.from({ length: 25 }, () => store.take<number>("once")));
    expect(takes.filter((value) => value !== null)).toEqual([writes.indexOf(true)]);
  });

  it("writes if absent once a value has expired", async () => {
    await store.write("short", "old", 1);
    expect(await store.writeIfAbsent("short", "new", 60)).toBe(false);
    await wait(1100);
    expect(await store.writeIfAbsent("short", "new", 60)).toBe(true);
    expect(await store.read("short")).toBe("new");
  });

  it("keeps all of 25 members added at once, and the earliest time of each", async () => {
    const list = store.timedList("queue", 60);
    const at = Date.now();
    const names = Array.from({ length: 25 }, (_, i) => `m${i + 10}`);
    await Promise.all(names.map((name) => list.add([name], at + 5000, true)));
    await Promise.all([at + 9000, at + 1000, at + 7000].map((when) => list.add(["m10"], when, true)));
    expect(await list.due(at + 1000, 100)).toEqual(["m10"]);
    expect(await list.due(at + 5000, 100)).toEqual(names);
    await list.remove(names.slice(1));
    expect(await list.due(at + 9000, 100)).toEqual(["m10"]);
  });

  it("ends each list member on its own time, and passes a bad one back as an error", async () => {
    const list = store.timedList("ending", 1);
    const at = Date.now();
    await list.add(["soon"], at);
    await list.add(["later"], at + 60_000);
    await wait(1100);
    expect(await list.due(at + 60_000, 10)).toEqual(["later"]);
    await expect(list.add([""], at)).rejects.toThrow("a member's length must be a whole number");
  });

  it("stores a full list of the longest members", async () => {
    const list = store.timedList("full", 60);
    const at = Date.now();
    // Padded outside Latin-1, so that each character takes two bytes: the largest record a list can be.
    const names = Array.from({ length: LIST_MAX }, (_, i) => String(i).padStart(LIST_MEMBER_MAX, "\u0394"));
    await list.add(names, at);
    expect((await list.due(at, LIST_MAX)).sort()).toEqual([...names].sort());
    await expect(list.add(["one more"], at)).rejects.toThrow("at most");
    await list.remove(names);
    expect(await list.due(at, 1)).toEqual([]);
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
