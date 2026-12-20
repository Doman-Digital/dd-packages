---
"@domandigital/create-site": minor
---

A site that is one person's own. Put `person` in the answers file (a name, or `{ name, alternateName, jobTitle, homeLocation, profilePath, slug }`) and `site.facts.ts` gets a `person` block; an existing site adds that block to its own facts file. The shared `page-graph.ts` then builds every page around the Person, with no Organization or LocalBusiness node, and marks up the page at `profilePath` (default `/`) as a ProfilePage. No managed file is edited by hand, so `--check` stays clean. A business site's JSON-LD is unchanged.

New sites take `@domandigital/graph` `^0.8.0`, which the updated `page-graph.ts` needs: an existing site bumps graph when it takes this template.
