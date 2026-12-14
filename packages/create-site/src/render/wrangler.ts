// The site's wrangler config (Astro sites only), written when the site has none. It serves dist/ from a
// Worker (worker/review.mjs). The live environment is the top level and sets no review variable; the
// `review` environment is the only one that sets REVIEW_PORTAL_ORIGIN, so only it may be framed.
// The README's review deployments section says how it is switched on.

import type { Answers } from "../answers.js";

/** The portal that runs website reviews. Its origin is the only one a review page may be framed by. */
export const REVIEW_PORTAL_ORIGIN = "https://portal.domandigital.co.uk";

/** Worker names: lowercase letters, digits and hyphens, from the business's own domain. */
export function workerName(siteUrl: string): string {
  const host = new URL(siteUrl).hostname.replace(/^www\./, "");
  return host.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function renderWrangler(answers: Answers, today: string): string {
  const name = workerName(answers.siteUrl);
  const config = {
    name,
    compatibility_date: today,
    main: "worker/review.mjs",
    assets: { directory: "./dist", binding: "ASSETS", run_worker_first: true },
    workers_dev: true,
    env: {
      review: {
        name: `${name}-review`,
        workers_dev: true,
        vars: { REVIEW_PORTAL_ORIGIN },
      },
    },
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}
