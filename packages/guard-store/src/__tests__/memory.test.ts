/** The rules, with the clock in the test's hands. */
import { describe, expect, it } from "vitest";
import { guardStore, LIST_MAX, LIST_MEMBER_MAX, memoryGuardStore, type Limit } from "../index.js";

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

describe("write if absent, and take", () => {
  it("leaves a held value alone, and writes once it has gone", async () => {
    const { store, pass } = setup();
    // The shape a cache uses: a short hold after a change, so that a slow reader cannot put the old answer back.
    await store.write("page", "hold", 60);
    expect(await store.writeIfAbsent("page", "old", 3600)).toBe(false);
    expect(await store.read("page")).toBe("hold");
    pass(60);
    expect(await store.writeIfAbsent("page", "new", 3600)).toBe(true);
    expect(await store.writeIfAbsent("page", "newer", 3600)).toBe(false);
    expect(await store.read("page")).toBe("new");
  });

  it("gives a value once, and none that has ended", async () => {
    const { store, pass } = setup();
    expect(await store.take("code")).toBeNull();
    await store.write("code", { a: 1 }, 60);
    expect(await store.take("code")).toEqual({ a: 1 });
    expect(await store.take("code")).toBeNull();
    expect(await store.writeIfAbsent("code", 2, 60)).toBe(true);
    pass(60);
    expect(await store.take("code")).toBeNull();
  });
});

describe("timed list", () => {
  const list = () => {
    const clock = setup();
    return { ...clock, held: clock.store.timedList("held", 100), t: clock.now() };
  };

  it("gives what is due, earliest first, up to the limit, and keeps it until removed", async () => {
    const { held, t } = list();
    await held.add(["c"], t + 3000);
    await held.add(["b", "a"], t + 1000);
    await held.add(["d"], t + 3001);
    expect(await held.due(t + 999, 10)).toEqual([]);
    expect(await held.due(t + 3000, 10)).toEqual(["a", "b", "c"]);
    expect(await held.due(t + 3000, 2)).toEqual(["a", "b"]);
    await held.remove(["a", "c", "never there"]);
    expect(await held.due(t + 9000, 10)).toEqual(["b", "d"]);
    await held.remove(["b", "d"]);
    expect(await held.due(t + 9000, 10)).toEqual([]);
  });

  it("moves a member either way, or only earlier with keepEarliest", async () => {
    const { held, t } = list();
    await held.add(["a"], t + 5000, true);
    await held.add(["a"], t + 8000, true);
    expect(await held.due(t + 5000, 10)).toEqual(["a"]);
    await held.add(["a"], t + 2000, true);
    expect(await held.due(t + 2000, 10)).toEqual(["a"]);
    await held.add(["a"], t + 8000);
    expect(await held.due(t + 7999, 10)).toEqual([]);
    expect(await held.due(t + 8000, 10)).toEqual(["a"]);
  });

  it("ends each member keepSeconds after its own time", async () => {
    const { held, pass, t } = list();
    await held.add(["early"], t);
    await held.add(["late"], t + 60_000);
    pass(99);
    expect(await held.due(t + 60_000, 10)).toEqual(["early", "late"]);
    pass(1);
    expect(await held.due(t + 60_000, 10)).toEqual(["late"]);
    // An ended member does not hold back a new one.
    await held.add(["early"], t + 200_000, true);
    expect(await held.due(t + 200_000, 10)).toEqual(["late", "early"]);
    pass(200);
    expect(await held.due(t + 200_000, 10)).toEqual([]);
  });

  it("does not keep a member whose end has passed", async () => {
    const { held, t } = list();
    await held.add(["a"], t - 100_000);
    expect(await held.due(t, 10)).toEqual([]);
  });

  it("is apart from other lists, and from values of the same name", async () => {
    const { store, held, t } = list();
    await held.add(["a"], t);
    await store.write("held", 1, 60);
    expect(await store.timedList("other", 100).due(t, 10)).toEqual([]);
    expect(await store.take("held")).toBe(1);
    expect(await held.due(t, 10)).toEqual(["a"]);
  });

  it("refuses bad input, and takes a batch whole or not at all", async () => {
    const { store, held, t } = list();
    await held.add(Array.from({ length: LIST_MAX }, (_, i) => `m${i}`), t);
    await expect(held.add(["m0", "one more"], t)).rejects.toThrow(`at most ${LIST_MAX}`);
    expect(await held.due(t, LIST_MAX + 1)).toHaveLength(LIST_MAX);
    await held.add(["m0"], t + 1);
    await expect(held.add(["ok", "x".repeat(LIST_MEMBER_MAX + 1)], t)).rejects.toThrow(RangeError);
    await expect(held.add([""], t)).rejects.toThrow(RangeError);
    await expect(held.add(["a"], 1.5)).rejects.toThrow(RangeError);
    await expect(held.due(t, 0)).rejects.toThrow(RangeError);
    await expect(store.timedList("held", 0).add(["a"], t)).rejects.toThrow(RangeError);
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

  it("never repeats a write if absent or a take, and repeats a list call when the object was moving", async () => {
    let calls = 0;
    const dropped = async () => {
      if (++calls === 1) throw Object.assign(new Error("connection lost"), { retryable: true });
      return [];
    };
    const store = guardStore(binding(() => ({ writeIfAbsent: dropped, take: dropped, listDue: dropped })));
    await expect(store.writeIfAbsent("a", 1, 60)).rejects.toThrow("connection lost");
    expect(calls).toBe(1);
    calls = 0;
    await expect(store.take("a")).rejects.toThrow("connection lost");
    expect(calls).toBe(1);
    calls = 0;
    expect(await store.timedList("a", 60).due(1, 1)).toEqual([]);
    expect(calls).toBe(2);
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
      const object = { read: answer("read", "kept"), write: answer("write"), remove: answer("remove"), claim: answer("claim", true), release: answer("release", true), sliding: answer("sliding"),
        writeIfAbsent: answer("writeIfAbsent", true), take: answer("take", "kept"), listAdd: answer("listAdd"), listDue: answer("listDue", []), listRemove: answer("listRemove") };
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

    it("asks for a write if absent or a take once, and gives it the whole time", async () => {
      const { calls, store } = slow(70, 70);
      expect(await store.writeIfAbsent("a", 1, 60)).toBe(true);
      expect(await store.take("a")).toBe("kept");
      await expect(store.take("a")).rejects.toThrow("in 100 ms");
      expect(calls).toEqual(["writeIfAbsent", "take", "take"]);
    });

    it("asks a list's due again, but a change to it only once with the whole time", async () => {
      const { calls, store } = slow(70, "never", 1, 70);
      const list = store.timedList("a", 60);
      await list.add([], 1);
      await list.remove([]);
      await list.add(["m"], 1);
      expect(await list.due(1, 1)).toEqual([]);
      await list.remove(["m"]);
      expect(calls).toEqual(["listAdd", "listDue", "listDue", "listRemove"]);
      await expect(list.add(["m"], 1)).rejects.toThrow("in 100 ms");
      await expect(list.remove(["m"])).rejects.toThrow("in 100 ms");
      expect(calls.slice(4)).toEqual(["listAdd", "listRemove"]);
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
