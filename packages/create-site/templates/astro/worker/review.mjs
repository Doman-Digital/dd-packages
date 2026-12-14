// The review deployment (website reviews). Scaffolded into every Astro site as worker/review.mjs,
// and run by the wrangler config's main entry. It does nothing unless the `review` environment sets
// REVIEW_PORTAL_ORIGIN, so the live site passes every response through unchanged.
//
// In the review environment only:
//   - the page may be framed by the portal origin and by nothing else (frame-ancestors);
//   - the portal's review bridge (website-review.js) is served from this site's own origin and added to
//     every HTML page, so the site's Content-Security-Policy needs no extra source for it;
//   - the bridge is read from the portal at run time, the same file the portal serves, so there is no
//     second copy to drift;
//   - REVIEW_VERSION (set at deploy, for example to the build commit) is the immutable version an approval
//     is of. It is never guessed: with no version the bridge is not injected.
// Nothing here is indexed (X-Robots-Tag: noindex, nofollow).

export const BRIDGE_PATH = "/website-review.js";
const BRIDGE_TTL_MS = 5 * 60 * 1000;
const PORTAL_ORIGIN = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/;
const NOINDEX = "noindex, nofollow";

let cachedBridge = null;

/** The portal origin, or null outside the review environment. A malformed value throws: fail closed. */
export function reviewPortal(env) {
  const value = env?.REVIEW_PORTAL_ORIGIN;
  if (value === undefined || value === "") return null;
  if (!PORTAL_ORIGIN.test(value)) {
    throw new Error("REVIEW_PORTAL_ORIGIN must be an https origin with no path or trailing slash");
  }
  return value;
}

/** The headers of a review response: framing by the portal only. Every other header is kept. */
export function reviewHeaders(headers, portal) {
  const out = new Headers(headers);
  out.delete("X-Frame-Options");
  out.delete("Cross-Origin-Opener-Policy");
  const frame = `frame-ancestors ${portal}`;
  const policy = out.get("Content-Security-Policy");
  if (policy === null) {
    out.set("Content-Security-Policy", frame);
  } else if (/frame-ancestors[^;]*/i.test(policy)) {
    out.set("Content-Security-Policy", policy.replace(/frame-ancestors[^;]*/i, frame));
  } else {
    out.set("Content-Security-Policy", `${policy.trimEnd().replace(/;$/, "")}; ${frame}`);
  }
  out.set("X-Robots-Tag", NOINDEX);
  return out;
}

/** Adds the bridge tag before </head>. With no version, the page is returned untouched. */
export function injectBridge(html, { portal, version }) {
  const safeVersion = String(version ?? "").replace(/[^\w.:-]/g, "");
  if (!safeVersion) return html;
  const tag = `<script src="${BRIDGE_PATH}" data-portal-origin="${portal}" data-review-version="${safeVersion}" defer></script>`;
  return html.replace(/<\/head\s*>/i, (close) => tag + close);
}

/** The bridge as the portal serves it, cached for a few minutes per portal origin. */
export async function bridgeScript(portal) {
  const now = Date.now();
  if (cachedBridge && cachedBridge.portal === portal && now < cachedBridge.until) return cachedBridge.text;
  const response = await fetch(`${portal}${BRIDGE_PATH}`, { redirect: "error" });
  if (!response.ok) throw new Error(`review bridge unavailable: ${response.status}`);
  const text = await response.text();
  cachedBridge = { portal, text, until: now + BRIDGE_TTL_MS };
  return text;
}

function bridgeResponse(request, text) {
  return new Response(request.method === "HEAD" ? null : text, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Robots-Tag": NOINDEX,
    },
  });
}

export default {
  async fetch(request, env) {
    let portal;
    try {
      portal = reviewPortal(env);
    } catch {
      return new Response("Review environment misconfigured.", { status: 500, headers: { "X-Robots-Tag": NOINDEX } });
    }
    // The live site: nothing added, nothing removed.
    if (portal === null) return env.ASSETS.fetch(request);

    if (new URL(request.url).pathname === BRIDGE_PATH) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD", "X-Robots-Tag": NOINDEX } });
      }
      try {
        return bridgeResponse(request, await bridgeScript(portal));
      } catch {
        return new Response("Review bridge unavailable.", { status: 502, headers: { "X-Robots-Tag": NOINDEX } });
      }
    }

    const response = await env.ASSETS.fetch(request);
    const headers = reviewHeaders(response.headers, portal);
    if (!(headers.get("Content-Type") ?? "").includes("text/html")) {
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    const html = injectBridge(await response.text(), { portal, version: env.REVIEW_VERSION });
    headers.delete("Content-Length");
    return new Response(html, { status: response.status, statusText: response.statusText, headers });
  },
};
