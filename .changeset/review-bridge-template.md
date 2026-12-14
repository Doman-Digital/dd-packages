---
"@domandigital/create-site": minor
---

Every new Astro site is scaffolded with `worker/review.mjs`, the review deployment for the portal's Website reviews. It does nothing on the live site. In a `review` environment that sets `REVIEW_PORTAL_ORIGIN` it lets the portal, and only the portal, frame the page, and serves the portal's review bridge from the site's own origin, read from the portal at run time so there is no second copy. `renderWrangler` gives the config to paste in once the site's deploy path is registered; the README's review deployments section says how (DOM-18103).
