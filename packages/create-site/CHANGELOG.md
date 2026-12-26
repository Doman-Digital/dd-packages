# @domandigital/create-site

## 0.14.2

### Patch Changes

- 7c9ce76: The protected staging check reads Cloudflare with the command names the `cf` tool uses now (`organizations list`, `access groups list`). The old names print help and no data, so a staging deploy stopped before it could check the sign-in.

## 0.14.1

### Patch Changes

- b154ee0: The comment in the generated `consent.ts` describes the tools that need consent without naming any of them. A site whose own test forbids tracker names in its source can now take the house file unchanged. No code changes. A site already started takes the new file with `create-site --force`, or `--check` reports it as different.
  
  A site that already had its own `worker/review.mjs` before create-site wrote one keeps it. It is listed as the site's own, `--force` leaves it alone and `--check` no longer reports it as drift. The scaffolded file is recognised by its first comment and is still checked.

## 0.14.0

### Minor Changes

- 5b027ea: A site that is one person's own. Put `person` in the answers file (a name, or `{ name, alternateName, jobTitle, homeLocation, profilePath, slug }`) and `site.facts.ts` gets a `person` block; an existing site adds that block to its own facts file. The shared `page-graph.ts` then builds every page around the Person, with no Organization or LocalBusiness node, and marks up the page at `profilePath` (default `/`) as a ProfilePage. No managed file is edited by hand, so `--check` stays clean. A business site's JSON-LD is unchanged.
  
  New sites take `@domandigital/graph` `^0.8.0`, which the updated `page-graph.ts` needs: an existing site bumps graph when it takes this template.

## 0.13.1

### Patch Changes

- 9e286bf: A new site installs `@domandigital/craft@^0.26.0`, which adds `@domandigital/craft/enquiry` (DOM-19371).

## 0.13.0

### Minor Changes

- 74fc01a: Every new Astro site is scaffolded with `worker/review.mjs`, the review deployment for the portal's Website reviews. It does nothing on the live site. In a `review` environment that sets `REVIEW_PORTAL_ORIGIN` it lets the portal, and only the portal, frame the page, and serves the portal's review bridge from the site's own origin, read from the portal at run time so there is no second copy. `renderWrangler` gives the config to paste in once the site's deploy path is registered; the README's review deployments section says how (DOM-18103).

## 0.12.3

### Patch Changes

- c31349e: New sites install craft ^0.25.0, which adds the sideways-row check to the phone measure.

## 0.12.2

### Patch Changes

- 7534441: The protected-preview gate matches Access destination hosts without building a regular expression from registry data, so semgrep's `detect-non-literal-regexp` rule no longer blocks the pull request of every site that installs the gate. Matching is unchanged.

## 0.12.1

### Patch Changes

- 3b5a7ed: Handover mode no longer lists pages a handed-over site does not have. The generated route policy now adds its press, legal and resources entries only when that piece is installed: every piece in a new build, and only the pieces named with `--with` in a handover. A handover with no `--with` no longer gets a `/press` entry that failed the site's sitemap coverage check. Programme builds are unchanged.

## 0.12.0

### Minor Changes

- e51ab59: A site cannot be started without passing its programme. A real run now calls `dd-programme gate` (Stage 05 accepted) and refuses, writing nothing, when it fails or when dd-programme is not installed. `--no-gate` (or `DD_CREATE_SITE_NO_GATE=1`, for the nightly starter job) skips it and the start label records the skip.
  
  New `.dd/site-start.json` says how the site was started: `mode`, `programme`, the gate result and, for a handover, the reason and the visible pieces added. It describes the site; the proof is `create-site --check` passing.
  
  New `--handover --reason "..." --programme DOM-123 [--with credit,consent,analytics,legal,press,resources]` starts an existing live site copied in as Astro. It adds the invisible layers only (facts, routes, redirects, JSON-LD, SEO tests, gates) and keeps the client's look and copy. In handover mode the build blocks on facts, reports the direction and mobile-first checks without stopping, and skips tokens, night contrast, the copy deck and the null check. A visible piece is added only when named in `--with`. `--check` keeps the mode from the label.
  
  `site.programme.json` gains `mode`.

### Patch Changes

- 0936ad3: The protected preview guard accepts the registered allow_outside_domain addresses: the live Access policy must be the reviewers group plus exactly those addresses, each with a reason. Any other address, bypass, service token or bare allow still fails.

## 0.11.3

### Patch Changes

- 6ca7b22: Allow registered private staging domains after checking the live Cloudflare Access policy. Keep public Worker and version URLs disabled, require the canonical reviewer group, and check anonymous denial after upload.
  
  Run native package managers directly while retaining Node for JavaScript launchers, so the preview build works with either pnpm installation.
- 745de2a: Support an existing staging environment behind Access while retaining registered, signature-checked callback routes. Reject production settings and unregistered exceptions.

## 0.11.2

### Patch Changes

- 472408d: A new site installs `@domandigital/craft@^0.24.0`, the release that keeps client and staff names out of the package (DOM-1643).
- e4db92a: The README examples, code comments and changelog entries no longer name clients. They describe the site instead, for example "a client electrician site". No runtime behaviour changes.

## 0.11.1

### Patch Changes

- 6890c34: A new site installs `@domandigital/craft@^0.23.0`, so its copy gate catches the parallel gerund ("renting X, not running Y") and reports the new `trailing-contrast` tell (DOM-1358).

## 0.11.0

### Minor Changes

- 5aae7a3: Cloudflare Web Analytics rule (DOM-1060). The cookie banner gains a settings view with a Visit statistics switch, on by default and kept apart from the measurement choice. The consent record moves to v2 with a `statistics` field; v1 records still read, with statistics on. A new `<WebAnalytics />` component loads the manual Cloudflare beacon for every visitor unless statistics is off, with the token in `site.facts.ts` (`webAnalytics.token`) and `launch:check` failing until it is set. The privacy and cookie pages carry the shared notice wording.

## 0.10.0

### Minor Changes

- 3902169: `measure.mjs` counts phone screens to the footer for every page and prints it, and `site.programme.json` `measure.screens` sets a budget per page or page pattern (`{ "/": 6.5, "/services/*": 6 }`): a page over its budget fails the build (DOM-1052, part of DOM-772; a client home page ran 12.7 screens against a target of 6.5). New sites install `@domandigital/craft` ^0.22.0, which carries the count. `measure.screens` needs that craft or newer, and the gate says so when it is older.

## 0.9.1

### Patch Changes

- bcbdbb8: New sites install `@domandigital/craft` ^0.21.0 (DOM-1053), so `measure.mjs` holds a text field, select or textarea to 48px tall (portal standard rule 5; the measure failed fields under 44px as targets before).

## 0.9.0

### Minor Changes

- 0dba997: Sites made with create-site deploy their preview to Cloudflare only. `scripts/gates/deploy-preview.mjs` no longer has a Vercel branch or looks for `.vercel/project.json`, `preview.host` in `site.programme.json` is `cloudflare` or null, the `host` answer prompt suggests `cloudflare`, and `docs/site-programme.md` and the README say so. A site that still sets `preview.host` to `vercel` now stops at Stage 06 with a message naming the host; remove the key or set it to `cloudflare`. The synthetic README and a craft comment no longer name Vercel; no behaviour changes in those two.

## 0.8.0

### Minor Changes

- 63dfae5: `measure.mjs` uses craft's every-viewport measure (DOM-787, part of DOM-772): one measure that the portal gates use too. It measures every page at 320, 375, 390, 430, landscape 844 x 390, 768, 1024, 1280, 1440 and 1920, phone first, with a width sweep from 320 to 1920, and keeps its earlier failures (a page that does not answer, sideways scroll, no viewport meta, text under `measure.minFontPx`, targets under 44 x 44, fields under 16px, labels, noindex on a preview). New failures: text over text and a cut-off title at any width; on a short phone, the main action (`measure.mainAction`) off the first screen, fixed layers over a quarter of the screen, oversized or stretched images, wrong keyboards and missing autocomplete, phone numbers that are not `tel:` links; in landscape, fixed layers over half the height; at 1440 and 1920, body lines over 80 characters. `site.programme.json` `measure` gains `mainAction`, `thresholds`, `sweep` and `baseline` (known failures in craft's baseline format, written by `--update-baseline`); a failure names the widths it happens at. New sites install `@domandigital/craft` ^0.20.0, which carries the measure.

## 0.7.1

### Patch Changes

- c88e737: The site measure gate now sees sideways scroll at phone widths (DOM-774). It compared `scrollWidth` with `window.innerWidth`, which grows with the page under mobile emulation, so a 500px-wide page at 375 passed. It now measures against the layout viewport (`clientWidth`), reports a page with no `width=device-width` viewport meta, and treats a target parked past the right edge as off the page, as `@domandigital/craft/phone` does.

## 0.7.0

### Minor Changes

- 5056c6a: Mobile first, gated (DOM-774, part of DOM-772). A new Stage 06 gate, `scripts/gates/mobile-first.mjs`, runs from `prebuild` and fails the build on a `max-width` media query (including the `width <` and `width <=` range syntax) or a Tailwind `max-*:` variant in the site's source, unless the exception is recorded with a reason: `mobile-first-ok: <reason>` on the line or the line above, or the file in `site.programme.json` `mobileFirst.exceptions` as `{ "file", "reason" }`. An exception with no reason fails. `measure.mjs` now measures phone first, at 375 x 812, then 390 x 844, then 1440 x 900, and at the two phone widths also fails a link, button, field or summary under 44 x 44 CSS px (a link inside a sentence is exempt, and a field's label counts as its target) and a text field set under 16px, which Safari on iOS zooms on. `docs/site-programme.md` says phone first at Stages 03 and 06 and lists the new gate; new sites get `mobileFirst: { "exceptions": [] }` in `site.programme.json`, and an existing one without the key is read as having no exceptions.

## 0.6.0

### Minor Changes

- 4f88631: The site programme's gates, as code (DOM-647). A new site gets `scripts/gates/`, lifted from the Doman Digital redesign: the programme issue (Stage 01), `check-direction` against the registered copy, the token generator writing both sides of the sheet, `night-contrast`, the governed-facts check, the copy deck and the null-set check, all run by `prebuild`; `measure` at 1440 and 390; and `deploy:preview`, which sets `PUBLIC_PREVIEW` itself, measures with noindex required and deploys a preview only. With `docs/site-programme.md`, `site.programme.json`, `art-direction.sheets.json`, a `--programme DOM-123` flag, and playwright and tsx as dev dependencies. A scaffolded site no longer builds until its programme exists and Stages 05 and 06 are done.

## 0.5.1

### Patch Changes

- 09b49ac: New sites install `@domandigital/craft` `^0.19.0`, the release whose estate comparison measures ground temperature and section structure.

## 0.5.0

### Minor Changes

- 1c08793: A new site now passes the DD Framework rulebook (`dd doctor`) on the day it is made. The CI workflow pins every action to a commit SHA, runs on the organisation's runner in a private repo (GitHub's in a public one, chosen with the new `--visibility`), and pnpm projects get `minimumReleaseAge` in `pnpm-workspace.yaml` so a release must be a day old before it installs (house packages exempt). Before this, every new site started with SEC-001, CI-001 and SEC-002 findings that become failures on 31 December 2026.
  
  `--check` prints the plan, never prompts, and exits 3 when there is anything to do, a house file that differs from its template included, so CI and the nightly starter job can tell an up-to-date site from a drifted one.
  
  The privacy, cookie, terms and accessibility pages and the cookie banner come over from dd-base (Doman-Digital/dd-library), rewritten to read `site.facts.ts` instead of `{{TOKEN}}` placeholders: a new optional `legal` block holds company number, ICO number, retention, processors, governing law and a review date, and a page leaves out what is null. `launch:check` now fails until the banner is placed and the legal facts every site needs are filled in. The banner stores the choice under the same key dd-base used, offers "Necessary only" and "Accept measurement" with equal weight, and `openCookieSettings()` brings it back.
  
  New sites install `@domandigital/craft` `^0.18.0`, the release that adds `gradientContrast` and `checkPhotoReview`.

## 0.4.0

### Minor Changes

- c77c465: A new site now leaves behind `docs/client-facts.entry.json`: the technology the builder says it uses (host, DNS host, CMS, analytics and tags, error monitoring, email sending), shaped as an entry for Doman Digital's client register. It asks six new optional questions, or reads the same keys from `--answers`. Skipped answers are left out, not guessed; common names are mapped to the register's (`Google Analytics` becomes `ga4`); every tracking tool gets `consent: null` because the builder cannot know when it will run relative to the cookie banner. The entry is a data file, so `--force` never replaces it. The launch checklist gains a line asking for it to be handed over.

### Patch Changes

- ef257c9: New sites install `@domandigital/craft` `^0.17.0`, to follow the craft release that adds `craft register`.

## 0.3.2

### Patch Changes

- 6545c2e: New sites install `@domandigital/craft` at `^0.16.0`, the release that adds `craft calibrate` and `craft null import`.

## 0.3.1

### Patch Changes

- 8b6618b: New sites install `@domandigital/craft@^0.14.0`, the release with `specificity`, the `generic-hero-claim` and `unproven-claim` tells and `craft copy compare`.
- 006c97d: New sites install `@domandigital/craft@^0.15.0`, matching the pending craft minor release.

## 0.3.0

### Minor Changes

- a0724a8: The launch checklist now says, beside each register, what one of its real listings shows of the business's website: a followed link, a nofollow link, the address without a link, or nothing. 12 of the 42 registers were checked on 2026-09-24 this way; the rest say "Not checked" with the reason, usually a CAPTCHA or a bot challenge. `REGISTERS_CHECKED_ON` is gone: entries are checked, the list is not. The RICS entry now points at ricsfirms.com, where its Find a Surveyor listings live.

### Patch Changes

- 72527d6: New sites install `@domandigital/craft@^0.13.0`, the release with the stock component tells and `craft estate compare --component`.

## 0.2.0

### Minor Changes

- f9bc668: Generated sites now check dynamic routes. The route enumerators return `dynamicRoutesOnDisk()` alongside `routesOnDisk()`, the seeded `site.routes.ts` gets a `/prefix/*` policy entry for each dynamic route (Next.js `app/blog/[slug]`, Astro `src/pages/blog/[slug].astro`), and the generated coverage test passes them to seo's `validateCoverage`, so a new dynamic route with no policy fails `seo:check` instead of passing silently.

### Patch Changes

- 3122ba4: New sites install `@domandigital/craft@^0.12.0`, the release where a repo can no longer lower the house blocking tier under `craft copy --gate`.

## 0.1.0

### Minor Changes

- 9bf5c67: New package. `pnpm create @domandigital/site` runs first on a new Next.js or Astro client site: it installs the house packages and writes the files they read. That is the facts file, route policy, backlink register, redirects wired into the framework config, JSON-LD through graph, the designer credit, a press page, the SEO and house-rule tests, and the site's direction, launch checklist and search baseline. It never replaces a data file, refuses cleanly on a project it does not recognise, and reports drift from the house templates on a re-run.
