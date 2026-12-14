// The reference wrangler config for an Astro site's review deployment. It is NOT written by the scaffold: a
// Worker needs a deploy path registered in dd-repo-registry (deploys.json, rule CF-001) before it exists, so
// the README gives this config to paste in once that is done. The live top level answers on no workers.dev
// address and sets no review variable; only env.review sets REVIEW_PORTAL_ORIGIN and answers on workers.dev.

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
    workers_dev: false,
    preview_urls: false,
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
