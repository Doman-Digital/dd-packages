/** The rules, with the clock in the test's hands. */
import { describe, expect, it } from "vitest";
import { guardStore, memoryGuardStore, type Limit } from "../index.js";

const sliding: Limit = { name: "contact", max: 3, windowSeconds: 60, window: "sliding" };
const fixed: Limit = { ...sliding, window: "fixed" };

function setup() {
  let at = 1_000_000;
  return { store: memoryGuardStore(() => at), pass: (seconds: number) => void (at += seconds * 1000), now: () => at };
}
const times = async (n: number, call: () => Promise<{ success: boolean }>) => {
  const out: boolean[] = [];
  for (let i = 0; i < n; i++) out.push((await call()).success);
  return out;
};

describe("sliding window", () => {
  it("lets max through in any window, then frees one place as the oldest leaves", async () => {
    const { store, pass } = setup();
    await store.hit(sliding, "a");
    pass(30);
    expect(await times(3, () => store.hit(sliding, "a"))).toEqual([true, true, false]);
    pass(30);
    expect(await times(2, () => store.hit(sliding, "a"))).toEqual([true, false]);
  });

  it("does not count a refused hit, so waiting always helps", async () => {
    const { store, pass } = setup();
    await times(20, () => store.hit(sliding, "a"));
    pass(60);
    expect((await store.hit(sliding, "a")).success).toBe(true);
  });

  it("says when the next place opens", async () => {
    const { store, pass, now } = setup();
    const first = now();
    await store.hit(sliding, "a");
    pass(10);
    await times(2, () => store.hit(sliding, "a"));
    expect(await store.hit(sliding, "a")).toEqual({ success: false, remaining: 0, reset: first + 60_000 });
  });

  it("refuses a limit too large to keep a timestamp for each hit", async () => {
    await expect(setup().store.hit({ ...sliding, max: 1001 }, "a")).rejects.toThrow(RangeError);
  });
});

describe("fixed window", () => {
  it("starts at the first hit, does not move, and ends on time", async () => {
    const { store, pass, now } = setup();
    const start = now();
    await store.hit(fixed, "a");
    pass(59);
    expect(await times(3, () => store.hit(fixed, "a"))).toEqual([true, true, false]);
    expect((await store.hit(fixed, "a")).reset).toBe(start + 60_000);
    pass(1);
    expect(await store.hit(fixed, "a")).toEqual({ success: true, remaining: 2, reset: now() + 60_000 });
  });
});

describe("both windows", () => {
  it.each([sliding, fixed])("peek records nothing ($window)", async (limit) => {
    const { store } = setup();
    for (let i = 0; i < 5; i++) expect(await store.peek(limit, "a")).toMatchObject({ success: true, remaining: 3 });
    await times(3, () => store.hit(limit, "a"));
    expect(await store.peek(limit, "a")).toMatchObject({ success: false, remaining: 0 });
  });

  it.each([0, 1.5, Number.NaN])("refuses a max of %s", async (max) => {
    await expect(setup().store.hit({ ...fixed, max }, "a")).rejects.toThrow(RangeError);
  });

  it("keeps ids, names and window kinds apart", async () => {
    const { store } = setup();
    await times(3, () => store.hit(sliding, "a"));
    expect((await store.hit(sliding, "b")).success).toBe(true);
    expect((await store.hit(fixed, "a")).success).toBe(true);
    expect((await store.hit({ ...sliding, name: "other" }, "a")).success).toBe(true);
  });
});

describe("claims and values", () => {
  it("lets only its holder release a claim, and never one that has passed to someone else", async () => {
    const { store, pass } = setup();
    expect(await store.claim("job", 30, "a")).toBe(true);
    expect(await store.release("job", "b")).toBe(false);
    expect(await store.claim("job", 30, "b")).toBe(false);
    expect(await store.release("job", "a")).toBe(true);
    expect(await store.claim("job", 30, "b")).toBe(true);
    pass(30);
    expect(await store.release("job", "b")).toBe(false);
    expect(await store.claim("job", 30, "c")).toBe(true);
    expect(await store.release("job", "b")).toBe(false);
    expect(await store.claim("job", 30, "d")).toBe(false);
  });

  it("cannot release a claim that named no holder", async () => {
    const { store } = setup();
    await store.claim("run", 300);
    expect(await store.release("run", "a")).toBe(false);
    expect(await store.claim("run", 300)).toBe(false);
  });

  it("forgets a removed value, and takes a new one", async () => {
    const { store } = setup();
    await store.write("link", { a: 1 }, 60);
    await store.remove("link");
    await store.remove("link");
    expect(await store.read("link")).toBeNull();
    await store.write("link", { a: 2 }, 60);
    expect(await store.read("link")).toEqual({ a: 2 });
  });

  it("claims once until it expires", async () => {
    const { store, pass } = setup();
    expect([await store.claim("run", 300), await store.claim("run", 300)]).toEqual([true, false]);
    pass(300);
    expect(await store.claim("run", 300)).toBe(true);
  });

  it("returns a value until it expires, then null", async () => {
    const { store, pass } = setup();
    expect(await store.read("v")).toBeNull();
    await store.write("v", { n: [1, 2] }, 60);
    expect(await store.read("v")).toEqual({ n: [1, 2] });
    pass(60);
    expect(await store.read("v")).toBeNull();
  });
});

describe("a store that cannot answer", () => {
  const binding = (get: () => unknown) => ({ idFromName: (name: string) => name, get, jurisdiction() { return this; } });

  it("rejects when the call fails", async () => {
    const store = guardStore(binding(() => ({ sliding: async () => { throw new Error("down"); } })));
    await expect(store.hit(sliding, "a")).rejects.toThrow("down");
  });

  it("asks once more, of a fresh stub, when the object was moving, and never repeats a claim", async () => {
    let stubs = 0;
    const failing = (flags: object, failures: number) => {
      stubs = 0;
      const answer = async () => {
        if (stubs <= failures) throw Object.assign(new Error("connection lost"), flags);
        return { success: true, remaining: 1, reset: 0 };
      };
      return guardStore(binding(() => (stubs++, { sliding: answer, claim: answer })));
    };
    expect((await failing({ retryable: true }, 1).hit(sliding, "a")).success).toBe(true);
    expect(stubs).toBe(2);
    await expect(failing({ retryable: true }, 9).hit(sliding, "a")).rejects.toThrow("connection lost");
    expect(stubs).toBe(2);
    for (const flags of [{}, { retryable: true, overloaded: true }]) {
      await expect(failing(flags, 1).hit(sliding, "a")).rejects.toThrow("connection lost");
      expect(stubs).toBe(1);
    }
    await expect(failing({ retryable: true }, 1).claim("run", 300)).rejects.toThrow("connection lost");
    expect(stubs).toBe(1);
  });

  it("rejects when the call never returns", async () => {
    const store = guardStore(binding(() => ({ sliding: () => new Promise(() => {}) })), { timeoutMs: 20 });
    await expect(store.hit(sliding, "a")).rejects.toThrow("in 20 ms");
  });

  describe("with tries: 2", () => {
    /** Answers each call after the given wait in ms; "never" is no answer at all. */
    const slow = (...waits: (number | "never")[]) => {
      const calls: string[] = [];
      const answer = (name: string, value?: unknown) => () => {
        const wait = waits[calls.length] ?? "never";
        calls.push(name);
        return new Promise((done) => { if (wait !== "never") setTimeout(() => done(value), wait); });
      };
      const object = { read: answer("read", "kept"), write: answer("write"), remove: answer("remove"), claim: answer("claim", true), release: answer("release", true), sliding: answer("sliding") };
      return { calls, store: guardStore(binding(() => object), { timeoutMs: 50, tries: 2 }) };
    };

    it("asks for a value again when no answer came", async () => {
      const { calls, store } = slow("never", 1, "never", 1, "never", 1);
      expect(await store.read("a")).toBe("kept");
      await store.write("a", 1, 60);
      await store.remove("a");
      expect(calls).toEqual(["read", "read", "write", "write", "remove", "remove"]);
    });

    it("rejects once every try is used up", async () => {
      const { calls, store } = slow();
      await expect(store.read("a")).rejects.toThrow("in 50 ms");
      expect(calls).toEqual(["read", "read"]);
    });

    it("asks for a claim or a release once, and gives it the whole time", async () => {
      const { calls, store } = slow(70, 70);
      expect(await store.claim("a", 60, "me")).toBe(true);
      expect(await store.release("a", "me")).toBe(true);
      expect(calls).toEqual(["claim", "release"]);
      await expect(store.claim("a", 60)).rejects.toThrow("in 100 ms");
    });

    it("keeps a limit to one try and the short time", async () => {
      const { calls, store } = slow();
      await expect(store.hit(sliding, "a")).rejects.toThrow("in 50 ms");
      expect(calls).toEqual(["sliding"]);
    });

    it("does not repeat an error, and refuses a number of tries that makes no sense", async () => {
      let asked = 0;
      const broken = binding(() => ({ read: async () => { asked += 1; throw new Error("down"); } }));
      await expect(guardStore(broken, { tries: 3 }).read("a")).rejects.toThrow("down");
      expect(asked).toBe(1);
      for (const tries of [0, 1.5, Number.NaN]) expect(() => guardStore(broken, { tries })).toThrow(RangeError);
    });
  });

  it("rejects, and does not quietly store elsewhere, when the EU cannot be asked for", async () => {
    const plain = { idFromName: (name: string) => name, get: () => ({ claim: async () => true }) };
    await expect(guardStore(plain).claim("x", 1)).rejects.toThrow("jurisdiction support");
    const refusing = { ...plain, jurisdiction: () => { throw new Error("not allowed"); } };
    await expect(guardStore(refusing).claim("x", 1)).rejects.toThrow("not allowed");
  });

  it("never names an object after what it was given", async () => {
    const names: string[] = [];
    const spy = { idFromName: (name: string) => (names.push(name), name), get: () => ({ claim: async () => true }), jurisdiction() { return this; } };
    await guardStore(spy).claim("203.0.113.9", 1);
    await guardStore(spy, { salt: "s" }).claim("203.0.113.9", 1);
    expect(names.every((name) => /^[0-9a-f]{64}$/.test(name))).toBe(true);
    expect(names[0]).not.toBe(names[1]);
  });
});
