import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classifyTap, startJourneys } from "../client.js";
import type { Hit } from "../contract.js";

const SITE = "https://www.example.co.uk/";

describe("classifyTap", () => {
  it.each([
    ["tel:+441611234567", "call"],
    ["https://wa.me/441611234567?text=Hi", "whatsapp"],
    ["https://api.whatsapp.com/send?phone=44", "whatsapp"],
    ["mailto:hello@example.co.uk", "email"],
    ["https://www.google.com/maps?q=53.4,-2.2", "directions"],
    ["https://maps.app.goo.gl/abc", "directions"],
    ["https://book.squareup.com/appointments/abc", "book"],
    ["https://squareup.com/appointments/book/abc", "book"],
    ["https://example.square.site/", "book"],
    ["/book", "book"],
    ["/book/times", "book"],
    ["/prices", null],
    ["#services", null],
    ["https://www.google.com/search?q=maps", null],
    ["https://squareup.com/help", null],
    ["https://instagram.com/example", null],
  ])("%s is %s", (href, expected) => {
    expect(classifyTap(href, SITE)).toBe(expected);
  });

  it("does not count moves inside the booking pages as new book taps", () => {
    expect(classifyTap("/book/times", `${SITE}book`)).toBeNull();
  });
});

type Listener = (e: { target: unknown }) => void;

function element(match: string, attributes: Record<string, string>) {
  const el = {
    closest: (selector: string) => (selector.includes(match) ? el : null),
    getAttribute: (name: string) => attributes[name] ?? null,
  };
  return el;
}

function browser(over: { url?: string; referrer?: string; type?: string; gpc?: boolean; webdriver?: boolean } = {}) {
  const listeners = new Map<string, Listener>();
  const sent: Hit[] = [];
  const url = new URL(over.url ?? SITE);
  const storage = { getItem: vi.fn(), setItem: vi.fn() };
  let cookieWrites = 0;
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    referrer: over.referrer ?? "",
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    set cookie(_: string) {
      cookieWrites++;
    },
  });
  vi.stubGlobal("location", { href: url.href, pathname: url.pathname });
  vi.stubGlobal("navigator", { webdriver: over.webdriver ?? false, globalPrivacyControl: over.gpc });
  vi.stubGlobal("performance", { getEntriesByType: () => [{ type: over.type ?? "navigate" }] });
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
  const fetch = vi.fn(async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string) as Hit);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetch);
  return {
    sent,
    fetch,
    storage,
    cookieWrites: () => cookieWrites,
    fire: (type: string, target: unknown) => listeners.get(type)?.({ target }),
  };
}

describe("startJourneys", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("counts an arrival with its source and campaign, and sends no cookie", () => {
    const b = browser({ url: `${SITE}?utm_source=google&utm_medium=organic&utm_campaign=gbp_profile` });
    startJourneys();
    expect(b.sent).toEqual([{ k: "view", p: "/", s: "google-profile", u: "google/organic/gbp_profile" }]);
    expect(b.fetch.mock.calls[0]).toEqual(["/api/j", expect.objectContaining({ method: "POST", credentials: "omit", keepalive: true })]);
  });

  it("counts a move between pages from the same-site referrer", () => {
    const b = browser({ url: `${SITE}prices`, referrer: `${SITE}?x=1` });
    startJourneys();
    expect(b.sent).toEqual([{ k: "view", p: "/prices", f: "/" }]);
  });

  it("does not count a reload or a back step as a move", () => {
    for (const type of ["reload", "back_forward"]) {
      const b = browser({ type });
      startJourneys();
      expect(b.sent).toEqual([]);
    }
  });

  it("counts taps once per double tap, with the arrival source on the arrival page", () => {
    const b = browser({ referrer: "https://www.google.com/" });
    startJourneys();
    const call = element("a[href]", { href: "tel:+441611234567" });
    b.fire("click", call);
    b.fire("click", call);
    vi.advanceTimersByTime(1500);
    b.fire("click", call);
    expect(b.sent.filter((h) => h.k === "tap")).toEqual([
      { k: "tap", t: "call", p: "/", s: "search" },
      { k: "tap", t: "call", p: "/", s: "search" },
    ]);
  });

  it("lets markup name or silence a tap", () => {
    const b = browser({ referrer: SITE });
    startJourneys();
    b.fire("click", element("[data-journey-tap]", { "data-journey-tap": "book" }));
    b.fire("click", element("[data-journey-tap]", { "data-journey-tap": "none", href: "tel:1" }));
    expect(b.sent.filter((h) => h.k === "tap")).toEqual([{ k: "tap", t: "book", p: "/" }]);
  });

  it("counts a form start once and each send, and never reads a field", () => {
    const b = browser({ referrer: SITE });
    const journeys = startJourneys();
    const form = element("form[data-journey-form]", { "data-journey-form": "contact" });
    b.fire("focusin", form);
    b.fire("focusin", form);
    b.fire("submit", form);
    b.fire("submit", element("form[data-journey-form]", { "data-journey-form": "booking", "data-journey-send": "manual" }));
    journeys.formSend("booking");
    expect(b.sent.slice(1)).toEqual([
      { k: "form_start", n: "contact", p: "/" },
      { k: "form_send", n: "contact", p: "/" },
      { k: "form_send", n: "booking", p: "/" },
    ]);
  });

  it.each([
    ["the visitor switched statistics off", {}, () => false],
    ["Global Privacy Control is on", { gpc: true }, undefined],
    ["the browser is automated", { webdriver: true }, undefined],
    ["the switch cannot be read", {}, () => { throw new Error("blocked"); }],
  ])("sends nothing when %s", (_, over, allowed) => {
    const b = browser(over);
    startJourneys(allowed ? { allowed } : {}).tap("call");
    b.fire("click", element("a[href]", { href: "tel:1" }));
    expect(b.sent).toEqual([]);
  });

  it("stops as soon as the switch is turned off", () => {
    let on = true;
    const b = browser();
    const journeys = startJourneys({ allowed: () => on });
    on = false;
    journeys.tap("whatsapp");
    expect(b.sent).toHaveLength(1);
  });

  it("stores nothing on the device", () => {
    const b = browser();
    startJourneys().tap("call");
    expect(b.storage.setItem).not.toHaveBeenCalled();
    expect(b.storage.getItem).not.toHaveBeenCalled();
    expect(b.cookieWrites()).toBe(0);
  });

  it("does nothing where there is no browser", () => {
    expect(() => startJourneys().tap("call")).not.toThrow();
  });
});
