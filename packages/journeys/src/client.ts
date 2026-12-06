/**
 * The browser half. It stores nothing on the device and creates no identifier:
 * each event is a page path, a kind and, on the arrival page, where the visitor
 * came from. Whether statistics are allowed is asked before anything is read.
 */
import { ENDPOINT, FORM_NAME, TAPS, type Hit, type Tap } from "./contract.js";
import { cleanPath } from "./paths.js";
import { campaignTag, classifySource, sameSite } from "./source.js";

export interface JourneyOptions {
  /** The site's Visit statistics switch: false stops everything before anything is read. */
  allowed?: () => boolean;
  /** Hosts (or `host/path` prefixes) whose links mean "book". Replaces the defaults. */
  bookLinks?: string[];
  endpoint?: string;
}

export interface Journeys {
  /** For taps that are not link clicks (a button that opens a booking page). */
  tap(kind: Tap): void;
  formStart(name: string): void;
  /** For forms that post with JavaScript: mark them `data-journey-send="manual"` and call this on send. */
  formSend(name: string): void;
}

export const BOOK_LINKS = ["book.squareup.com", "squareup.com/appointments", "app.squareup.com/appointments", "square.site", "fresha.com", "booksy.com", "treatwell.co.uk", "calendly.com"];

/** What a link is, or null. A same-site path of /book (or /book/...) is a booking link too. */
export function classifyTap(href: string, base: string, bookLinks: readonly string[] = BOOK_LINKS): Tap | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.protocol === "tel:") return "call";
  if (url.protocol === "mailto:") return "email";
  if (url.protocol === "whatsapp:") return "whatsapp";
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "wa.me" || host === "api.whatsapp.com" || host === "chat.whatsapp.com") return "whatsapp";
  if (
    /^maps\.(google\.[a-z.]{2,6}|app\.goo\.gl|apple\.com)$/.test(host) ||
    (/^google\.[a-z.]{2,6}$/.test(host) && url.pathname.startsWith("/maps")) ||
    (host === "goo.gl" && url.pathname.startsWith("/maps"))
  ) {
    return "directions";
  }
  const books = bookLinks.some((entry) => {
    const [h = "", ...rest] = entry.split("/");
    return (host === h || host.endsWith(`.${h}`)) && url.pathname.startsWith(`/${rest.join("/")}`);
  });
  if (books) return "book";
  if (sameSite(base, url.href) && /^\/book(\/|$)/.test(url.pathname) && !/^\/book(\/|$)/.test(new URL(base).pathname)) return "book";
  return null;
}

interface Element_ {
  closest(selector: string): Element_ | null;
  getAttribute(name: string): string | null;
}

/** Call once per page load. Safe to call where there is no browser: it does nothing. */
export function startJourneys(options: JourneyOptions = {}): Journeys {
  const none: Journeys = { tap() {}, formStart() {}, formSend() {} };
  if (typeof window === "undefined" || typeof document === "undefined") return none;
  const { allowed = () => true, bookLinks = BOOK_LINKS, endpoint = ENDPOINT } = options;

  // Global Privacy Control is treated as an objection; automated browsers are our own monitors and captures.
  const off = (): boolean => {
    const n = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (n.globalPrivacyControl === true || n.webdriver === true) return true;
    try {
      return !allowed();
    } catch {
      return true;
    }
  };

  const send = (hit: Hit): void => {
    if (off()) return;
    const body = JSON.stringify(hit);
    try {
      // credentials "omit": no cookie travels with the count.
      void fetch(endpoint, { method: "POST", body, keepalive: true, credentials: "omit" }).catch(() => {});
    } catch {
      /* a count is never worth an error on the page */
    }
  };

  const page = (): string => cleanPath(location.pathname);
  /** Held in memory for this page only. */
  const arrival = (): Pick<Hit, "s" | "u"> => {
    const source = classifySource({ url: location.href, referrer: document.referrer });
    if (!source) return {};
    const tag = campaignTag(location.href);
    return tag ? { s: source, u: tag } : { s: source };
  };

  const event = (hit: Omit<Hit, "p" | "s" | "u">): void => {
    if (!off()) send({ ...hit, p: page(), ...arrival() });
  };

  const last = new Map<Tap, number>();
  const tap = (kind: Tap): void => {
    const now = Date.now();
    if (now - (last.get(kind) ?? -Infinity) < 1000) return;
    last.set(kind, now);
    event({ k: "tap", t: kind });
  };
  const started = new Set<string>();
  const formStart = (name: string): void => {
    if (!FORM_NAME.test(name) || started.has(name)) return;
    started.add(name);
    event({ k: "form_start", n: name });
  };
  const formSend = (name: string): void => {
    if (FORM_NAME.test(name)) event({ k: "form_send", n: name });
  };

  const view = (): void => {
    if (off()) return;
    // A reload or a back step repeats the original referrer and would record a move nobody made.
    const [nav] = (typeof performance !== "undefined" ? performance.getEntriesByType("navigation") : []) as Array<{ type?: string }>;
    if (nav?.type === "reload" || nav?.type === "back_forward") return;
    const from = sameSite(location.href, document.referrer) ? cleanPath(new URL(document.referrer).pathname) : null;
    event(from === null ? { k: "view" } : { k: "view", f: from });
  };
  if ((document as Document & { prerendering?: boolean }).prerendering) document.addEventListener("prerenderingchange", view, { once: true });
  else view();

  const closest = (target: unknown, selector: string): Element_ | null => (target as Element_ | null)?.closest?.(selector) ?? null;

  document.addEventListener(
    "click",
    (e) => {
      const el = closest(e.target, "[data-journey-tap], a[href]");
      if (!el) return;
      const marked = el.getAttribute("data-journey-tap");
      if (marked !== null) {
        if ((TAPS as readonly string[]).includes(marked)) tap(marked as Tap);
        return;
      }
      const kind = classifyTap(el.getAttribute("href") ?? "", location.href, bookLinks);
      if (kind) tap(kind);
    },
    true,
  );
  document.addEventListener("focusin", (e) => {
    const form = closest(e.target, "form[data-journey-form]");
    if (form) formStart(form.getAttribute("data-journey-form") ?? "");
  });
  document.addEventListener(
    "submit",
    (e) => {
      const form = closest(e.target, "form[data-journey-form]");
      if (form && form.getAttribute("data-journey-send") !== "manual") formSend(form.getAttribute("data-journey-form") ?? "");
    },
    true,
  );

  return { tap: (kind) => tap(kind), formStart, formSend };
}
