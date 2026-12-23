// The review deployment of a scaffolded Astro site: the wrangler review environment, and the Worker that
// frames only by the portal there and nowhere else. The live environment must pass through untouched.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
// @ts-expect-error template module is intentionally untyped
import { validateProtectedConfig } from "../../templates/shared/scripts/gates/protected-preview.mjs";
import type { Answers } from "../answers";
import { renderWrangler } from "../render/wrangler";
import { run } from "../run";
import { captureIo, cleanup, makeProject, writeAnswers } from "./fixtures";

const roots: string[] = [];
afterAll(() => roots.forEach(cleanup));
afterEach(() => vi.unstubAllGlobals());

const PORTAL = "https://portal.domandigital.co.uk";
const PAGE = "<!doctype html><html><head><title>Acme</title></head><body>Hello</body></html>";
const BRIDGE = "/* bridge from the portal */";

async function scaffold(): Promise<string> {
  const root = makeProject("astro");
  roots.push(root);
  const { io } = captureIo(root);
  expect(await run(["--yes", "--no-gate", "--skip-install", "--answers", writeAnswers(root)], io)).toBe(0);
  return root;
}

const wranglerOf = (): any => JSON.parse(renderWrangler({ siteUrl: "https://acme-electrical.example" } as Answers, "2026-12-14"));
const workerOf = async (root: string) => (await import(pathToFileURL(join(root, "worker/review.mjs")).href)).default;

/** A site's assets as the Worker sees them: a page with the given headers. */
const assets = (headers: Record<string, string>) => ({
  fetch: async () => new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8", ...headers } }),
});
const SITE_HEADERS = { "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'" };

describe("wrangler review environment", () => {
  test("only the review environment sets REVIEW_PORTAL_ORIGIN and answers on workers.dev; the live top level does not", () => {
    const config = wranglerOf();
    expect(config.env.review.vars.REVIEW_PORTAL_ORIGIN).toBe(PORTAL);
    expect(config.vars).toBeUndefined();
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(false);
    expect(config.env.review.workers_dev).toBe(true);
    expect(config.env.review.name).toBe(`${config.name}-review`);
    expect(config.routes).toBeUndefined();
    expect(config.env.review.routes).toBeUndefined();
  });

  test("the scaffold writes no wrangler config, so no Worker appears without a registered deploy path (CF-001)", async () => {
    const root = await scaffold();
    expect(existsSync(join(root, "wrangler.jsonc"))).toBe(false);
    expect(existsSync(join(root, "worker/review.mjs"))).toBe(true);
  });

  test("a site with its own worker/review.mjs keeps it, --force included, and --check does not call it drift", async () => {
    const root = makeProject("astro");
    roots.push(root);
    const own = "// The site's own review deployment.\nexport const withReview = (response) => response;\n";
    mkdirSync(join(root, "worker"));
    writeFileSync(join(root, "worker/review.mjs"), own);
    const answers = ["--yes", "--no-gate", "--skip-install", "--answers", writeAnswers(root)];
    expect(await run([...answers, "--force"], captureIo(root).io)).toBe(0);
    expect(readFileSync(join(root, "worker/review.mjs"), "utf8")).toBe(own);
    const { io, out, err } = captureIo(root);
    await run([...answers, "--check"], io);
    const said = [...out, ...err].join("\n");
    expect(said).toMatch(/worker\/review\.mjs is the site's own/);
    expect(said).not.toMatch(/differs from the house template: worker\/review\.mjs/);
  });

  test("the scaffolded worker/review.mjs, once edited, is still drift", async () => {
    const root = await scaffold();
    const path = join(root, "worker/review.mjs");
    writeFileSync(path, `${readFileSync(path, "utf8")}\n// edited\n`);
    const { io, out, err } = captureIo(root);
    expect(await run(["--yes", "--no-gate", "--skip-install", "--answers", writeAnswers(root), "--check"], io)).toBe(3);
    expect([...out, ...err].join("\n")).toMatch(/differs from the house template: worker\/review\.mjs/);
  });

  test("the review environment passes the protected-staging check, and a route on it is refused", async () => {
    const config = wranglerOf();
    const hostname = "staging.acme.example";
    const accountId = "0".repeat(32);
    const protection = { gateKey: "acme", hostname, accountId, workerName: "acme-staging", appName: "acme", teamDomain: "acme.cloudflareaccess.com", reviewerGroupId: "00000000-0000-0000-0000-000000000000", probePaths: ["/", "/about", "/favicon.ico"] };
    const staged = { ...config, name: "acme-staging", account_id: accountId, workers_dev: false, preview_urls: false, routes: [{ pattern: hostname, custom_domain: true }] };
    expect(() => validateProtectedConfig(staged, protection)).not.toThrow();
    const withRoute = { ...staged, env: { review: { ...config.env.review, routes: [{ pattern: "acme.example/*" }] } } };
    expect(() => validateProtectedConfig(withRoute, protection)).toThrow();
  });
});

describe("review Worker", () => {
  test("the live environment passes every response through unchanged", async () => {
    const worker = await workerOf(await scaffold());
    const env = { ASSETS: assets(SITE_HEADERS) };
    const response = await worker.fetch(new Request("https://acme.example/"), env);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'self'; frame-ancestors 'none'");
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
    expect(await response.text()).toBe(PAGE);
  });

  test("the review environment frames by the portal only, and injects the bridge with its version", async () => {
    const worker = await workerOf(await scaffold());
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(url === `${PORTAL}/website-review.js` ? BRIDGE : "", { status: url === `${PORTAL}/website-review.js` ? 200 : 404 })));
    const env = { ASSETS: assets(SITE_HEADERS), REVIEW_PORTAL_ORIGIN: PORTAL, REVIEW_VERSION: "abc1234" };
    const response = await worker.fetch(new Request("https://review.acme.example/"), env);
    expect(response.headers.get("X-Frame-Options")).toBeNull();
    expect(response.headers.get("Content-Security-Policy")).toBe(`default-src 'self'; frame-ancestors ${PORTAL}`);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect(html).toContain(`<script src="/website-review.js" data-portal-origin="${PORTAL}" data-review-version="abc1234" defer></script></head>`);
    const bridge = await worker.fetch(new Request("https://review.acme.example/website-review.js"), env);
    expect(bridge.headers.get("Content-Type")).toContain("javascript");
    expect(await bridge.text()).toBe(BRIDGE);
  });

  test("a page with no policy is framed by the portal only, and no version means no bridge tag", async () => {
    const worker = await workerOf(await scaffold());
    vi.stubGlobal("fetch", vi.fn(async () => new Response(BRIDGE)));
    const response = await worker.fetch(new Request("https://review.acme.example/"), { ASSETS: assets({ "X-Frame-Options": "SAMEORIGIN" }), REVIEW_PORTAL_ORIGIN: PORTAL });
    expect(response.headers.get("Content-Security-Policy")).toBe(`frame-ancestors ${PORTAL}`);
    expect(response.headers.get("X-Frame-Options")).toBeNull();
    expect(await response.text()).toBe(PAGE);
  });

  test("a malformed portal origin fails closed", async () => {
    const worker = await workerOf(await scaffold());
    const response = await worker.fetch(new Request("https://review.acme.example/"), { ASSETS: assets(SITE_HEADERS), REVIEW_PORTAL_ORIGIN: `${PORTAL}/` });
    expect(response.status).toBe(500);
  });
});
