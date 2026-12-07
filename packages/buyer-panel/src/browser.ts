import { chromium, devices, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { applyHeaderAccess, headerAccess, probeHeaderAccess, waitOutBounces } from "./access.js";
import type { Device, Panel } from "./config.js";
import { WriteGuard } from "./guard.js";

const { defaultBrowserType: _ignored, ...IPHONE } = devices["iPhone 14"];

/** Desktop is a 1440 laptop screen; the phone is a 390-wide iPhone with the browser's own bars taken off the height. */
export const DEVICE_OPTIONS: Record<Device, Parameters<Browser["newContext"]>[0]> = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  phone: IPHONE,
};

/** The context options for a device, with the panel's own phone viewport when it names one. */
export function deviceOptions(panel: Pick<Panel, "phoneViewport">, device: Device): Parameters<Browser["newContext"]>[0] {
  const base = DEVICE_OPTIONS[device];
  if (device !== "phone" || !panel.phoneViewport) return base;
  return { ...base, viewport: { ...panel.phoneViewport }, screen: { ...panel.phoneViewport } };
}

/** How wide the phone is, for the prompts and the report. */
export const phoneWidth = (panel: Pick<Panel, "phoneViewport">): number => panel.phoneViewport?.width ?? IPHONE.viewport?.width ?? 390;

/**
 * Exchanges the Access service token for Access's own session cookie, outside the browser. The browser only
 * ever holds the cookie (24 hours, this application only), so the service token never reaches a page, a
 * screenshot or a Playwright trace.
 */
export async function accessCookie(panel: Panel): Promise<string | undefined> {
  const a = panel.target.access;
  if (!a) return undefined;
  const headers = headerAccess(panel);
  if (headers) {
    // Headers mode has no cookie: check the token once, and each session routes it (access.ts).
    await probeHeaderAccess(panel, headers);
    return undefined;
  }
  const id = process.env[a.idEnv];
  const secret = process.env[a.secretEnv];
  if (!id || !secret) throw new Error(`Access token missing: set ${a.idEnv} and ${a.secretEnv} (run under the panel's Doppler config: dd-repo-registry docs/buyer-panel.md)`);
  const res = await fetch(new URL(panel.target.start, panel.target.origin), {
    redirect: "manual",
    headers: { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret },
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("CF_Authorization="));
  if (res.status !== 200 || !cookie) throw new Error(`Access refused the service token (HTTP ${res.status})`);
  return cookie.split(";")[0]!.slice("CF_Authorization=".length);
}

/**
 * The text a person can see on screen right now, in reading order, one element a line. Runs in the page.
 *
 * Text that sits in a plain div or span (a price and duration beside a treatment link, a tag, a card's blurb) belongs to
 * none of the semantic elements, so a second kind of line, "text", picks it up: any div, span, section, article or small
 * with text of its own that no already-listed element contains. Without it the evaluator was told a prices page had no
 * prices. Those lines are not de-duplicated: two rows with the same price are two rows.
 */
export const VISIBLE_SCRIPT = `(() => {
  const vh = innerHeight, vw = innerWidth, out = [], seen = new Set(), listed = new Set();
  const containers = 'p,li,h1,h2,h3,h4,h5,h6,td,dd,blockquote,figcaption';
  const blocks = containers + ',div,section,article,aside,ul,ol,table,form,header,footer,nav,main';
  const semantic = 'h1,h2,h3,h4,h5,h6,p,li,a,button,summary,label,input,select,textarea,td,th,dt,dd,figcaption,blockquote,[role=button],[role=link],[role=tab],[role=status],[role=alert],img[alt]';
  const plain = 'div,span,section,article,aside,small,strong,em,b,i,time,address';
  const sel = semantic + ',' + plain;
  const hasOwnText = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false; };
  const ownText = (el) => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue + ' '; return t; };
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role');
    let kind = 'text';
    let text = '';
    if (el.matches(plain) && !el.matches(semantic)) {
      if (!hasOwnText(el)) continue;
      let covered = false;
      for (let up = el.parentElement; up && !covered; up = up.parentElement) covered = listed.has(up);
      if (covered) continue;
      // A box that holds other blocks lists only its own words; the blocks inside list theirs.
      const whole = !el.querySelector(blocks);
      text = (whole ? el.innerText : ownText(el)).replace(/\\s+/g, ' ').trim();
      if (!text) continue;
      if (text.length > 1200) text = text.slice(0, 1200) + ' [the panel cut this text here; the page shows it in full]';
      if (whole) listed.add(el);
      out.push('[text] ' + text);
      continue;
    }
    if (/^h[1-6]$/.test(tag)) kind = 'heading ' + tag[1];
    else if (tag === 'a' || role === 'link') kind = 'link';
    else if (tag === 'button' || tag === 'summary' || role === 'button' || role === 'tab') kind = 'button';
    else if (tag === 'img') { kind = 'image'; text = el.getAttribute('alt') || ''; }
    else if (role === 'status' || role === 'alert') kind = role;
    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      const type = tag === 'input' ? (el.getAttribute('type') || 'text') : tag;
      if (type === 'hidden') continue;
      const label = (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || '';
      kind = 'field ' + type;
      // A checkbox or radio has a value ("on") whether or not it is ticked, and listing that as its state made the
      // evaluator report an unticked consent box as pre-ticked. What a person sees is ticked or not.
      const state = (type === 'checkbox' || type === 'radio') ? (el.checked ? ' [ticked]' : ' [not ticked]') : (el.value ? ' = "' + String(el.value).slice(0, 80) + '"' : '');
      text = label.replace(/\\s+/g, ' ').trim() + state;
    } else if (!text) {
      if (kind === 'text' && el.querySelector(containers)) continue;
      text = (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim();
    }
    if (!text) continue;
    if (text.length > 1200) text = text.slice(0, 1200) + ' [the panel cut this text here; the page shows it in full]';
    const key = kind + '|' + text;
    if (seen.has(key)) continue;
    seen.add(key);
    listed.add(el);
    out.push('[' + kind + '] ' + text);
  }
  const max = Math.max(1, document.documentElement.scrollHeight - vh);
  return { lines: out, scrolledPct: Math.round(100 * Math.min(1, scrollY / max)), atBottom: scrollY + vh >= document.documentElement.scrollHeight - 4 };
})()`;

export interface Observation {
  url: string;
  title: string;
  visible: string;
  scrolledPct: number;
  atBottom: boolean;
  screenshot: Buffer;
}

export interface ElementEvidence {
  description: string;
  resolved: boolean;
  box?: { x: number; y: number; width: number; height: number };
  screenshot: Buffer;
}

/**
 * A browser context on the target, signed in to Access by either mode and held read-only by the write guard.
 * `problems` is set in headers mode only, and fills as the routing finds them.
 */
export async function openContext(
  browser: Browser,
  panel: Panel,
  device: Device,
  cookie: string | undefined,
  guard: WriteGuard,
): Promise<{ context: BrowserContext; problems?: string[] }> {
  // Service workers are blocked so that every request passes the guard's route.
  const context = await browser.newContext({ ...deviceOptions(panel, device), locale: "en-GB", timezoneId: "Europe/London", serviceWorkers: "block" });
  const origin = new URL(panel.target.origin).origin;
  if (cookie) {
    await context.addCookies([{ name: "CF_Authorization", value: cookie, domain: new URL(origin).hostname, path: "/", secure: true, httpOnly: true, sameSite: "None" }]);
  }
  const headers = headerAccess(panel);
  const problems = headers ? await applyHeaderAccess(context, headers) : undefined;
  // Installed last on purpose: Playwright runs the newest route first, so the guard sees every request before the
  // Access routing can send it, and hands on only what may go.
  await guard.install(context);
  return { context, problems };
}

/** Fails at once on Access's login page, or on a problem the headers-mode routing found, rather than letting the buyer browse it. */
export function checkPage(page: Page, problems: string[] | undefined): void {
  if (problems?.length) throw new Error(`Access routing: ${problems.join("; ")}`);
  if (new URL(page.url()).hostname.endsWith("cloudflareaccess.com")) throw new Error("Cloudflare Access login page shown: the service token or session cookie was refused");
}

export class BrowserSession {
  private constructor(
    readonly browser: Browser,
    readonly context: BrowserContext,
    public page: Page,
    readonly origin: string,
    /** Headers mode only: problems the Access routing found; any one ends the session. */
    private readonly accessProblems: string[] | undefined,
    /** Whether a trace is being recorded (never in headers mode). */
    readonly tracing: boolean,
    /** Every request that is not a GET or HEAD, every payment host and every form send is stopped here, and kept. */
    readonly guard: WriteGuard,
  ) {}

  /** Opens a browser on the target. In headers mode the trace is never started, because a trace records request headers. */
  static async open(panel: Panel, device: Device, cookie: string | undefined, trace: boolean, guard: WriteGuard): Promise<BrowserSession> {
    const browser = await chromium.launch({ headless: true });
    const { context, problems } = await openContext(browser, panel, device, cookie, guard);
    const tracing = trace && !problems;
    if (tracing) await context.tracing.start({ screenshots: true, snapshots: true });
    const page = await context.newPage();
    return new BrowserSession(browser, context, page, new URL(panel.target.origin).origin, problems, tracing, guard);
  }

  async goto(path: string): Promise<void> {
    await this.page.goto(new URL(path, this.origin).toString(), { waitUntil: "domcontentloaded" });
    await this.settle();
  }

  private async settle(): Promise<void> {
    await this.page.waitForLoadState("load", { timeout: 8000 }).catch(() => undefined);
    if (this.accessProblems) await waitOutBounces(this.page);
    await this.page.waitForTimeout(400);
    checkPage(this.page, this.accessProblems);
  }

  async shot(): Promise<Buffer> {
    return this.page.screenshot({ type: "jpeg", quality: 70, scale: "css", timeout: 15000 });
  }

  async observe(): Promise<Observation> {
    const v = await this.readScreen();
    return {
      url: this.page.url(),
      title: await this.page.title(),
      visible: v.lines.join("\n").slice(0, 9000),
      scrolledPct: v.scrolledPct,
      atBottom: v.atBottom,
      screenshot: await this.shot(),
    };
  }

  /**
   * Reads the screen text. A click can start a navigation after the click's own wait has given up (a slow hop, such as
   * one fetched through the Access route), and then the page is replaced mid-read. That is a page still loading, not an
   * error: wait for it to land and read again.
   */
  private async readScreen(): Promise<{ lines: string[]; scrolledPct: number; atBottom: boolean }> {
    for (let attempt = 1; ; attempt++) {
      try {
        return (await this.page.evaluate(VISIBLE_SCRIPT)) as { lines: string[]; scrolledPct: number; atBottom: boolean };
      } catch (e) {
        if (attempt >= 4 || !/Execution context was destroyed|navigat/i.test((e as Error).message)) throw e;
        await this.page.waitForLoadState("domcontentloaded").catch(() => undefined);
        await this.settle();
      }
    }
  }

  /** Finds what a buyer means by a piece of visible text: an exact link or button first, then looser matches. */
  async resolve(text: string, prefer: "action" | "any" = "action"): Promise<Locator | undefined> {
    const m = await findOnScreen(this.page, text, prefer);
    return m.onScreen[0] ?? m.fallback;
  }

  /**
   * Taps what the buyer names. When more than one thing on screen carries that text (a sticky header button and a
   * form's own button with the same label), the first in the page used to win, which is not what a person looking
   * at the lower one would tap. Now the buyer is told what is there and says which, counting from the top.
   */
  async click(text: string, which?: number): Promise<string> {
    const m = await findOnScreen(this.page, text, "action");
    let loc: Locator | undefined;
    if (m.onScreen.length > 1) {
      if (!which) {
        const where = await Promise.all(m.onScreen.map((l, i) => describePlace(l).then((d) => `${i + 1}. ${d}`)));
        return `${m.onScreen.length} things on screen say "${text}": ${where.join("; ")}. Nothing was tapped. Tap again and say which one (1 is the highest on screen).`;
      }
      loc = m.onScreen[Math.min(Math.max(1, Math.round(which)), m.onScreen.length) - 1];
    } else loc = m.onScreen[0] ?? m.fallback;
    return this.tap(loc, text);
  }

  private async tap(loc: Locator | undefined, text: string): Promise<string> {
    if (!loc) return `Nothing on the page matches "${text}".`;
    const before = this.page.url();
    const popup = this.context.waitForEvent("page", { timeout: 1500 }).catch(() => null);
    try {
      await loc.click({ timeout: 6000 });
    } catch (e) {
      return `Could not click "${text}": ${(e as Error).message.split("\n")[0]}`;
    }
    // A link's navigation can start after the click resolves: wait for the URL to move before reading the screen,
    // or the buyer is shown the old page and concludes the link is broken.
    await this.page.waitForURL((u) => u.toString() !== before, { timeout: 2500, waitUntil: "commit" }).catch(() => undefined);
    const opened = await popup;
    if (opened) {
      await opened.waitForLoadState("domcontentloaded").catch(() => undefined);
      this.page = opened;
      await this.settle();
      return `"${text}" opened a new tab.`;
    }
    await this.settle();
    return this.page.url() === before ? `Clicked "${text}".` : `Clicked "${text}"; the page changed.`;
  }

  async type(field: string, text: string): Promise<string> {
    const p = this.page;
    for (const cand of [p.getByLabel(field), p.getByPlaceholder(field), p.getByRole("textbox", { name: field }), p.getByRole("combobox", { name: field })]) {
      const n = Math.min(await cand.count().catch(() => 0), 5);
      for (let i = 0; i < n; i++) {
        const loc = cand.nth(i);
        if (!(await loc.isVisible().catch(() => false))) continue;
        try {
          const tag = await loc.evaluate((el) => el.tagName.toLowerCase());
          if (tag === "select") await loc.selectOption({ label: text });
          else await loc.fill(text, { timeout: 5000 });
          return `Typed into "${field}".`;
        } catch (e) {
          return `Could not type into "${field}": ${(e as Error).message.split("\n")[0]}`;
        }
      }
    }
    return `No field called "${field}" is visible.`;
  }

  async scroll(direction: "down" | "up"): Promise<string> {
    await this.page.evaluate((d) => window.scrollBy({ top: (d === "down" ? 0.85 : -0.85) * window.innerHeight, behavior: "instant" }), direction);
    await this.page.waitForTimeout(300);
    return `Scrolled ${direction}.`;
  }

  async back(): Promise<string> {
    const r = await this.page.goBack({ waitUntil: "domcontentloaded" }).catch(() => null);
    await this.settle();
    return r ? "Went back." : "There is nothing to go back to.";
  }

  /** A screenshot with the named element outlined, and where it is. Restores the scroll position after. */
  async evidence(description: string): Promise<ElementEvidence> {
    const loc = await this.resolve(description, "any");
    if (!loc) return { description, resolved: false, screenshot: await this.shot() };
    const y = await this.page.evaluate(() => window.scrollY);
    try {
      await loc.scrollIntoViewIfNeeded({ timeout: 3000 });
      const box = (await loc.boundingBox()) ?? undefined;
      await loc.evaluate((el) => {
        (el as HTMLElement).dataset.panelOutline = (el as HTMLElement).style.outline;
        (el as HTMLElement).style.outline = "3px solid #ff0080";
        (el as HTMLElement).style.outlineOffset = "2px";
      });
      const screenshot = await this.shot();
      await loc.evaluate((el) => {
        (el as HTMLElement).style.outline = (el as HTMLElement).dataset.panelOutline ?? "";
      });
      return { description, resolved: true, box, screenshot };
    } catch {
      return { description, resolved: false, screenshot: await this.shot() };
    } finally {
      await this.page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    }
  }

  async close(tracePath?: string): Promise<void> {
    if (tracePath && this.tracing) await this.context.tracing.stop({ path: tracePath }).catch(() => undefined);
    await this.context.close().catch(() => undefined);
    await this.browser.close().catch(() => undefined);
  }
}

/** Where an element sits, in words a buyer can use: header, form or page, and how far down the screen. */
async function describePlace(loc: Locator): Promise<string> {
  return loc
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      const part = el.closest("header, [role=banner]") ? "in the header" : el.closest("footer") ? "in the footer" : el.closest("nav") ? "in the menu" : el.closest("form, .form") ? "in the form" : "on the page";
      const vh = window.innerHeight || 1;
      const band = r.top < vh / 3 ? "near the top" : r.top < (2 * vh) / 3 ? "in the middle" : "near the bottom";
      return `${part}, ${band} of the screen`;
    })
    .catch(() => "on the page");
}

/**
 * Every visible match for a buyer's text that is on screen now, top to bottom, from the strictest kind of match that
 * finds any (exact link or button first, then looser), and the first visible match off screen as a fallback.
 */
export async function findOnScreen(p: Page, text: string, prefer: "action" | "any" = "action"): Promise<{ onScreen: Locator[]; fallback?: Locator }> {
  // The screen text lists a card link with its arrow and full text; its accessible name often has neither.
  const t = text.trim().replace(/^\[[^\]]+\]\s*/, "").replace(/^["“]|["”]$/g, "").replace(/\s*[→›»>]+\s*$/, "").trim();
  if (!t) return { onScreen: [] };
  const words = t.split(/\s+/);
  const heads = [...new Set([t.length > 40 ? t.slice(0, 40) : "", words.length > 5 ? words.slice(0, 4).join(" ") : ""].filter(Boolean))];
  const action = [p.getByRole("link", { name: t, exact: true }), p.getByRole("button", { name: t, exact: true }), p.getByRole("tab", { name: t, exact: true })];
  const loose = [p.getByRole("link", { name: t }), p.getByRole("button", { name: t }), p.getByLabel(t)];
  for (const h of heads) loose.push(p.getByRole("link", { name: h }), p.getByRole("button", { name: h }));
  const anyText = [p.getByText(t, { exact: true }), p.getByText(t), ...heads.map((h) => p.getByText(h))];
  const order = prefer === "action" ? [...action, ...loose, ...anyText] : [...anyText, ...action, ...loose];
  const vh = p.viewportSize()?.height ?? 900;
  let fallback: Locator | undefined;
  for (const cand of order) {
    const n = Math.min(await cand.count().catch(() => 0), 12);
    const here: { loc: Locator; y: number }[] = [];
    for (let i = 0; i < n; i++) {
      const loc = cand.nth(i);
      if (!(await loc.isVisible().catch(() => false))) continue;
      const box = await loc.boundingBox().catch(() => null);
      if (box && box.y + box.height > 0 && box.y < vh) here.push({ loc, y: box.y });
      else fallback ??= loc;
    }
    if (here.length) return { onScreen: here.sort((a, b) => a.y - b.y).map((h) => h.loc), fallback };
  }
  return { onScreen: [], fallback };
}
