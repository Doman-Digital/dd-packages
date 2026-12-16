# @domandigital/craft

## 0.26.0

### Minor Changes

- 9e286bf: `@domandigital/craft/enquiry`: `buildEnquiryRoutes(contact, typed, options)` returns the tap-to-call, WhatsApp and started-email links a failed enquiry form shows, in that order, leaving out any route the business does not publish. `includeMessage: false` keeps the visitor's free text out of the started messages on a form that can hold health details. Malformed links from a facts file throw (DOM-19371).

## 0.25.0

### Minor Changes

- c31349e: The phone measure and the every-viewport sweep fail a sideways row (a carousel, a strip of chips or cards) that also scrolls up and down: `rowscroll`. Setting `overflow-x: auto` turns a visible `overflow-y` into `auto`, so a row whose items are a few pixels taller than the row takes the thumb's vertical swipe instead of the page.

## 0.24.3

### Patch Changes

- 30eb1c2: Allow an explicitly recorded founder-reviewed hypothesis as a provisional job basis. Require a named reviewer, dated decision, founder source and untested limitations. Keep customer evidence warnings visible and all other direction checks active.

## 0.24.2

### Patch Changes

- e161ac0: <!-- copy-ok: names the phrase the release starts reporting --> `stock-phrase` (catalogue 2026.10.10) now reports "under one roof", the same cliché as "one-stop shop" in other words. It reached a prospect card draft on 10 November 2026 because the list only had "one-stop shop".

## 0.24.1

### Patch Changes

- 0334a04: CHARACTER.md no longer names a client in a sentence that wrapped across two lines. The name guard now reads a two-word name split by a line break, in the tests and in the tarball check.

## 0.24.0

### Minor Changes

- 472408d: The calibration captures and the reviewer corpus move to a private repository, and craft names no client, client person, staff member or reviewer. `calibration/` and `reviews/` now live in Doman-Digital/dd-craft-corpus; the tests that read them find it through `CRAFT_CORPUS_DIR` or a `dd-craft-corpus` checkout beside dd-packages, and skip with a note when it is absent. The shape calibration scripts find it the same way and stop, saying where to put it, when it is missing, and `scripts/blind/prepare.mjs` reads each site's null-model brief from the run's config (`nullBrief`). The docs that ship (README, PRINCIPLES, COPY, CHARACTER, REGISTERS, CHANGELOG) describe clients and reviewers by trade and role instead of by name. A new guard, `scripts/deny-check.mjs`, checks every shipped file, the rest of the package and the packed tarball against salted hashes of the names, and goes red on a canary to prove it works. No API changes.

## 0.23.2

### Patch Changes

- 1e4bcb5: <!-- copy-ok: names the shapes the release starts reporting --> A new review-tier copy tell, `absolute-negation` (catalogue 2026.10.9), reports a verbless fragment that opens on never, nothing, nobody or "no" + noun after a clause break: "A guardian consents by email; never pre-ticked", "Pay per user per month; no servers", "nothing to buy or run", "Nothing on-site to join", "no duplicates". A 92EL deck passed the gate with them. It never blocks. A sentence with a subject and a verb ("Players never open the lists", "Nothing is copied by hand"), an instruction ("Never share your password"), a Harvard citation with no date ("ICO, no date") and a "No" form answer pass, and a fragment the blocking `no-x-no-y`, `no-x-badge` or `negative-reassurance` already reports is not reported twice.

## 0.23.1

### Patch Changes

- 297ee1b: `trailing-contrast` no longer goes quiet on a sentence that follows one `not-just-but` blocks (DOM-1358, catalogue 2026.10.8). The check that keeps one sentence from being reported twice looked back a fixed 80 characters and could reach the sentence before; it now reads only the sentence the match sits in. Found by running the released `copy-check` over the 92EL lines: "Edge matters for game servers, not registration." went unreported when it came straight after the gerund pair.

## 0.23.0

### Minor Changes

- 6890c34: <!-- copy-ok: names the shapes the release starts catching --> Contrastive negation catches the shapes a 92EL report passed the gate with (DOM-1358, catalogue 2026.10.7). **This tightens the gate:** `not-just-but`, which blocks, now covers the parallel gerund ("renting Microsoft's services, not running servers") as well as the parallel participle; its 45 estate hits were read first and every one in shipped copy is the real template. A new review-tier tell, `trailing-contrast`, reports the softer forms COPY.md had left to the read-through: a noun after ", not" closing a sentence ("Edge matters for game servers, not registration"), "not a legal one", and a gerund "instead of" a gerund ("renting computing instead of owning it"). It never blocks, because a genuine disclaimer has the same shape, and it stays quiet where `not-just-but` already reports. Plain negation is untouched: "It is not tested at national scale", "not yet automated", "Nothing is copied by hand". A second new review-tier tell, `parallel-pair`, reports verbless parallel pairs, the staccato triplet's two-part cousin: "One form, seven workflows", "Same site, same £8,000.", "Pay per user, per month", and a verbless list used as a tagline ("Service account, match-day reminders, analytics."). A plain list of names, a sentence with a verb, a subtitle and a numeric result line pass. It never blocks, because a short slide label is often fine.

## 0.22.1

### Patch Changes

- 68f65c3: <!-- copy-ok: names the phrases the release starts catching --> craft learns from a studio reviewer's design and copy reviews (catalogue 2026.10.5). A 73-note review of the new Doman Digital site is the first record in a reviewer corpus (`reviews/` in the private corpus repository since 0.24.0; the schema test keeps each record to `design-review.schema.json`), and CHARACTER.md writes up the principles it teaches. `design-review.schema.json` gains optional fields for a reviewer's own record: `reviewer`, `date`, `source` and `rulings` on the review, and `source`, `verdict`, `founderRuling`, `principle` and `tells` on a note; `REVIEW_VERDICTS` is exported. Two new review-tier tells: `hero-cta-pair` (source and rendered) reports two buttons side by side in a hero, found in 140 of 140 null-build heroes, and `confession-line` reports copy that scopes a business by what it has not done or will not do ("What this is and is not", "we have not yet built", "our experience so far is one practice"). `plain-english`, already blocking, now covers the whole family the founder banned on 20 October 2026: bare "plainly" and "in plain terms/language/words", with licence text ("plainly marked") let through. `review-phrase` adds "plain" as a self-description ("a plain recommendation").

## 0.22.0

### Minor Changes

- 3902169: The every-viewport measure counts phone screens to the footer (DOM-1052, part of DOM-772): page height at 375 x 667 over 667, with lazy images loaded. `screens` sets a length budget per route, route pattern or prefix (`{ "/": 6.5, "/services/*": 6, "/areas/[town]": 5, "*": 9 }`, the most specific wins), on `measureViewports`, `measureRoute`, `measureSite` and `viewports.json`. A route over its budget fails a new `screens` check ("page too long for a phone"), baselined like the others; with no budget the count is only reported. `ViewportsResult.screens` and the measured file carry the count, `craft viewports` and `craft phone-first --measured` print it for every route, and `screenBudgetFor`, `checkScreenBudgets` and `formatScreens` are exported. One client home page ran 12.7 phone screens against a target of 6.5.

## 0.21.0

### Minor Changes

- bcbdbb8: `craft phone-first` now enforces the portal standard's phone lessons itself (DOM-1053, from DOM-1044's `phone-faults.md`). **This tightens the gate: a portal that upgrades can fail where it passed before.** Four checks:
  
  - **The baseline only shrinks.** The run compares `phone-first.baseline.json` with the base branch's copy (`origin/main`, the pull request's target branch, or `--base <ref>`) and fails on an entry main does not have, or a higher count. An entry with a non-empty `reason` is a named exception and may be added or raised; the new optional `reason` field is kept by `--update-baseline`, and old baselines read unchanged. The runner must see the base branch (`fetch-depth: 0`); if it cannot, the gate fails rather than skips.
  - **Every route is measured.** With `--measured`, every Next `app/**/page.tsx` route (from `appDir`, or a `source` folder called `app`, or `routesManifest`) must be among the measured routes, or in `excludeRoutes` with a reason. Add the routes of a redirect-only page to `excludeRoutes`.
  - **Field floor 48px** (tightening): a text field, select or textarea under 48px tall fails the `field` check, to match portal standard rule 5. The gate failed only under 44px before. Set `floors: { fieldHeightPx: 44 }` to keep the old floor; the default is 48. `measurePhone` now takes `floors` too.
  - **Tailwind 3 `var()` opacity:** on an app whose `tailwindcss` is v3, `/NN` opacity on an arbitrary `var()` colour (`bg-[var(--bg-1)]/95`) fails the source scan, because Tailwind 3 emits no CSS for it. The `tailwind` key in `phone-first.json` overrides the detected version.
  
  A portal adopting this version fixes its new findings where they are (a field gets `min-h-12`), or records a named exception with a reason; it cannot grow the baseline to make the upgrade pass.

### Patch Changes

- 140142f: New review-tier copy tell `matey-register` (catalogue 2026.10.4) reports the put-on, over-familiar British voice that COPY.md's "Register: British and professional" section bans: "Alright Dave,", "Oi Carlo", "mate" as a form of address, "no worries", "not fussed", "we'll get you sorted", "proper" as an intensifier, "chuffed", "give me a shout", "when you get a sec", "Right then,"; and clipped speech that drops the small words: "take look on these", "give it go", "Quick one:", "built you a site". Ordinary uses pass: "proper planning", "a sorted list", "the right then left turn", "a mate who knows", "give us a ring". It prints for review and never blocks, following the house rule that a new tell starts in review.

## 0.20.5

### Patch Changes

- 6047f0e: `chatbot-residue` now finds "Certainly, here is…" at the start of any sentence that follows a full stop or exclamation mark, not only at the start of a line. An email opening "I hope this email finds you well! Certainly, here is the handover request." passed `craft copy --gate` before this. A question mark still does not count, so an FAQ answer such as "Do you work weekends? Absolutely, here are our hours." passes. New review-tier tell `stock-email-line` (catalogue 2026.10.3) reports the stock lines of a form email: "I hope this email finds you well", "hope you're having a great week", "let me know if you have any questions", "don't hesitate to contact us". It prints for review and never blocks, following the house rule that a new tell starts in review.

## 0.20.4

### Patch Changes

- cc6c0b4: Document opening-photo selection using the follow-up on one client's opening photographs: compare photographic strength, crop and sequence before service variety or slide count, with stakeholder preference kept separate from unmeasured customer outcomes.

## 0.20.3

### Patch Changes

- 6800957: Compare carousel purposes before diagnosing duplication, avoid selecting a design by edit size alone, and allow explicit protected-staging placeholders while retaining outstanding publication requirements.
- d0d9234: Decision confidence: reviewing a proposed change, with attribution to a studio reviewer and the provenance of the principle (a phone-layout review on 15 October 2026) in CHARACTER.md and PRINCIPLES.md. New `craft direction review --notes design-review.json` weighs feedback against the visitor's job in `art-direction.json`. Each note keeps the observation, the visitor problem under it, the proposed solution, the evidence and the smallest defensible change apart, and judges the suggestion and the recommendation separately. The problem is observed, inferred, preference or unknown: only something inspected (a screenshot, rendered behaviour, source, a measurement, the page's content) makes it observed, a report from an audit, stakeholder or customer makes it inferred, and a claim at a width nobody looked at stays unknown. A recommendation is a confirmed correction, a design hypothesis, an optional refinement or no change, and a review can end on "no change is recommended". Changes climb a ladder from copy to restructure; a structural step or an addition (carousel, script, dependency, animation, testimonial, call to action, repeated content) has to say why every smaller step was not enough. A second carousel is not supported where a gallery exists, information is not removed without an observed cost, a reasoned section order is not overridden by a preference, repetition and similarity to other sites are not defects without a stated cost to the visitor, and a change that needs a fact nobody supplied is held rather than written in. `craft direction validate` also raises an inferred identity finding when a job that worries about who the visitor would deal with first meets a person after three or more sections, and asks for a name and a line, not a biography moved up or a portrait. New `differentiation` lens, `design-review.schema.json`, and exports `assessReview`, `isStructural` and the review types. Fixtures: a calibration review of a plumbing homepage plus clinic and salon reviews, which reach different outcomes for different reasons.
- bb9b233: Decision confidence. A page in `art-direction.json` can now record `confidence`: the widths its decisions were examined at (`mobile`, `tablet`, `desktop`) and the evidence it offers (`proof`: work, people, credentials, reviews, experience or outcomes, each with a section, `first-look` or `on-request` depth, and a reason tied to the customer's job). `craft direction validate` reads it and prints findings tagged observed, inferred or unknown, each with the lens it belongs to (relevance, hierarchy, evidence, identity, action, disclosure, mobile) and why it matters to that visitor. There is no score and no conversion claim, and nothing is required: a file without `confidence` validates and reports exactly as before, and no evidence kind, founder portrait, slideshow, phone number or section order is ever demanded. A finding made on one width is never carried to another; widths nobody examined are reported as unknown. `craft direction research` asks where the visitor looks, what would settle it and what the next step is, without assuming a phone or a portrait. Exports `assessConfidence`, `validateConfidence`, `viewportOf` and the new types; the JSON Schema gains `confidence`. CHARACTER.md, PRINCIPLES.md, STANDARD.md section 10 and the README describe it, and three fixtures (sole-trader plumber, private physiotherapy practice, appointment-based salon) show one principle giving three different answers.
- 0dba997: Sites made with create-site deploy their preview to Cloudflare only. `scripts/gates/deploy-preview.mjs` no longer has a Vercel branch or looks for `.vercel/project.json`, `preview.host` in `site.programme.json` is `cloudflare` or null, the `host` answer prompt suggests `cloudflare`, and `docs/site-programme.md` and the README say so. A site that still sets `preview.host` to `vercel` now stops at Stage 06 with a message naming the host; remove the key or set it to `cloudflare`. The synthetic README and a craft comment no longer name Vercel; no behaviour changes in those two.

## 0.20.2

### Patch Changes

- 5199c0e: `measureRoute(open, options)` measures every viewport for a page only the caller can open, such as a portal screen behind a sign-in: the phone half in a page the caller opens in `PHONE`, the wide half in one it opens in `DESKTOP` (now exported), merged and written once for `craft phone-first --measured`, as `measureSite` does for a public page (DOM-835).

## 0.20.1

### Patch Changes

- e8ec697: `review-phrase` reports "clear" and "clearly" (catalogue 2026.10.1). "A clear next step" and "clear pricing" promise clarity instead of giving it, so every use is now printed for a person to read. It never blocks: the house decision of 14 October 2026 is review first, and a move to the blocking tier waits until the existing uses across the estate are read. Review-tier phrases that end in a letter now match whole words only, so "clearance" and "clearer" pass, and "great questions" is no longer reported where "great question" is.
- a1f2b6b: Two new review-tier copy tells (catalogue 2026.10.2). `sales-tagline` reports advert lines such as "so your budget goes where it counts", "real results" and "pages that convert". `outcome-promise` reports a hoped-for result written as if delivered: "we'll turn that into enquiries", "once the first areas are working", "competitors you can outdo", "exactly what convinces". Ordinary statements of the work ("we'll rewrite your rewiring page", "once the fuse board is fitted") pass. Both print for review and never block, following the house rule that a new tell starts in review.

## 0.20.0

### Minor Changes

- 63dfae5: Every viewport, and a phone optimised beyond fit (DOM-787, part of DOM-772). `@domandigital/craft/phone` gains `measureViewports(page, options)`, `measureSite(browser, options)` and a `craft viewports` command beside `craft phone-first`. They take a page through the ladder (320, 375, 390, 430, landscape 844 x 390, 768, 1024, 1280, 1440, 1920, phone first in order and in every report) and a width sweep from 320 to 1920 in 16 to 32px steps, resizing the one loaded page in place. At any width: sideways scroll, visible text over other visible text and a cut-off page title, with the exact widths that fail. On a short phone (375 x 667): the main action (`mainAction`, a selector, global or per route) on the first screen or pinned; fixed and sticky layers over a quarter of the screen; images more than 2.5 times their displayed width or narrower than it; phone, email and number fields with the wrong `type` or `inputmode`; personal-data fields with no `autocomplete`; UK phone numbers in the text that are not `tel:` links. On a landscape phone: header and fixed layers over half the height. At 1440 and 1920: body lines over 80 characters and stretched images. Every threshold has a house default (`DEFAULT_THRESHOLDS`) and can be overridden. The new checks are baselined like the 375px ones: they use the same `phone-first.baseline.json` and `craft phone-first --measured`, and `measurePhone` and the existing baseline format work as before. STANDARD.md section 10 gains "Optimised for the phone" and "Every viewport is intended".

## 0.19.3

### Patch Changes

- 95af0f3: `craft phone-first` folds digits only in an element's text, so `<h1>` stays `<h1>` in a baseline, and says how many of a breach it found ("3 of them", "2 found, the baseline allows 1") (DOM-775).

## 0.19.2

### Patch Changes

- 4ebd2d5: The phone-first gate for portals (DOM-775). `@domandigital/craft/phone` measures a route at 375px from inside a portal's own signed-in Playwright suite (sideways scroll against the layout viewport, a missing device-width viewport meta, targets under 44px, fields under 16px, text under 12px, a cut-off title), and `craft phone-first` judges those routes and the source's max-width queries and Tailwind `max-*` variants against a baseline that only shrinks.
- 51cded2: `measurePhone` leaves out what is parked off the page until it is needed, such as a skip link before focus or a closed drawer, as create-site's measure.mjs does (DOM-775).

## 0.19.1

### Patch Changes

- 5056c6a: STANDARD.md: a new section 10, "The phone is the base layout" (DOM-774): base styles are the phone and wider layouts use `min-width` only, 375px is the floor every surface is designed and measured at, touch targets are at least 44 x 44 CSS px, form fields at least 16px, reviews start from the phone capture, and performance is judged on the mobile Lighthouse profile. What is not a rule is now section 11 and says layout stays free at every width; the numbers are section 12. The older sections lose their em dashes to the house copy check, with the wording unchanged. Docs only.
- 00d79a0: `craft copy` reads `title` and `description` in Markdown front matter. A dash or a stock phrase in an agent description or a page title is reported on that line, and `copy-ok` on the line or the line above still suppresses it. Other front matter keys stay unread, and fenced code stays unread.

## 0.19.0

### Minor Changes

- 09b49ac: Fingerprint version 3: the estate comparison now measures ground temperature and section structure (DOM-637). A warm cream and a cool porcelain page used to score as the same "grey ground" because hue barely counts at a ground's chroma; `groundDistance` adds a temperature gap (warm, neutral, cool from hue, scaled by chroma) on top of ΔE, and shared grounds are named with it ("cream ground", "cool grey ground", "warm dark ground"). Two new distance parts, `rhythm` (the page's bands of light and dark in running order, the opening counted twice) and `hero` (text placement and width, headline class and size, which side the picture sits), give structure a quarter of the weight; `DISTANCE_WEIGHTS` is now accent 0.2, type 0.2, ground 0.1, shape 0.1, motion 0.05, effects 0.1, layout 0.1, rhythm 0.1, hero 0.05, and a part only one side measures is left out rather than counted as different, so version 1 and 2 fingerprints in a register or null model compare without being re-snapshotted. Shared traits name the structure too: "light hero then dark band", "left-aligned serif hero, photo right", "same running order". `craft snapshot` and `craft audit` take `--scheme light|dark` to ask the page for one colour scheme, and a snapshot's images record `left`. New exports: `groundDistance`, `groundTemperature`, `temperatureName`, `groundLabel`, `rhythmOf`, `rhythmDistance`, `heroDistance`, `bandOf`, `TEMPERATURE_FULL`, `TEMPERATURE_NAMED`, `TEMPERATURE_WEIGHT`, `OPENING_BANDS` and the `FingerprintHero`, `HeroImage`, `LightnessBand` and `Temperature` types. Calibrated on a UK electrician's site against a UK plumber's stone and porcelain light modes (`calibration/estate/2026-10-09-temperature/`); the existing register's pair ordering keeps a Kendall tau of 0.83 and no pair crosses the sibling line.

## 0.18.2

### Patch Changes

- 61387cf: CHARACTER.md: a dated calibration entry, "Direction boards, 2026-10-09: fit before distance", with the rules a direction board follows after the DD boards optimised for distance from the null set instead of fit. Docs only.

## 0.18.1

### Patch Changes

- 72c3463: `gradientContrast` no longer blends across a hard stop. A gradient such as `linear-gradient(90deg, #000 50%, #fff 50%)` is painted as a jump from black to white, but 0.18.0 sampled the greys between them and could fail text that clears every colour the browser actually paints. Stop positions are now read, and a stop placed at or before an earlier position starts a hard edge that is not sampled, as in CSS. A painted blend is still sampled between its stops. Found by Codex review on Doman-Digital/dd-drift-guards#8, where the same fix landed.

## 0.18.0

### Minor Changes

- 1c08793: Two build gates from dd-drift-guards are now part of craft, so that repo can be archived. `gradientContrast(text, gradient, beneath)` scores text on a CSS gradient, the case axe-core and Lighthouse leave unscored, against the worst point of the gradient composited over what sits beneath. It samples between the stops as well as at them: the drift-guards version checked the stops only, and passed mid-grey text on a black-to-white gradient that is about 1:1 in the middle. `checkPhotoReview(text, options)` gates a build on the report `halide review --json` wrote, failing a weak image under a passing average, a truncated report and, unless `required: false`, a missing one.

## 0.17.0

### Minor Changes

- ef257c9: Add `craft register`: briefs for writing in four registers (plain, persuasive, warm, literary), and a review-only check that places a document of five paragraphs or more against human baselines for the chosen register. New exports: `registerOf`, `REGISTER_FEATURES`, `REGISTERS`, `registerBrief`, `checkRegister`, `PROFILE`. `REGISTERS.md` ships in the package.

### Patch Changes

- 000f345: `craft calibrate` now says plainly that "flagged" is a look-closer signal, not a verdict that a site is AI-made. No threshold changed.
- 539b760: A labelled page, a null page and an imported page now count as a home page, so `generic-hero-claim` can fire on them. Before, every local `file://` page read as an inner page and the tell could never fire on a labelled or null set. `Snapshot` gains an optional `home`; absent, the URL decides as before. `craft calibrate` takes `home: false` on a label entry, and its per-tell table shows each tell's catalogue generation.

## 0.16.0

### Minor Changes

- 6545c2e: Calibration tooling. `craft null import <dir> --builder <name> --brief "<text>"` builds a null model from pages another builder made (v0, Lovable), each an HTML file or a folder holding a built `index.html`, served on loopback so root-relative assets resolve. `craft null prompt` prints the prompt to give that builder. `craft calibrate <labels.json>` measures a labelled set (`ai`, `human`, `ai-looking`) and reports precision and recall per tell and CHARACTER.md's first three targets; a page it cannot measure is listed and never counts as a pass. `NullModel` gains an optional `builder`. The blind-test protocol for target 5 is in `docs/blind-test.md`.
- cb7317e: Lexical and specificity measurement. New exports `lexicalOf`, `vocabulary`, `vocabularyCounts`, `LEXICAL_FEATURES`, `STUDY_WORDS` and the `LexicalFeatures` and `StudyWord` types compute how often a block uses craft's own tell words and the published excess-use words, and how particular it is (names, places, figures, trade nouns). Every study word carries its source paper. Measured against the frozen human baselines and the Claude set, no feature met the ship rule, so no tell is added and `CATALOGUE_VERSION` is unchanged; the result is in `calibration/copy-shape/report-lexical.md`.

## 0.15.0

### Minor Changes

- 74f0aed: Add art direction version 2 with customer job maps, per-page hierarchy and
  reasons tied to the job. Record and compare declared directions before build,
  print job-only research prompts, and validate order and token drift against
  saved snapshots or preview URLs. Existing version 1 files remain valid with a
  warning; the report requires all three layers before marking reasons decided.

  Estate entries registered before build have no fingerprint. `EstateSite.fingerprint`
  is now optional; rendered comparisons skip those entries until a snapshot is added.

- 006c97d: Expose pure shape measurements for short copy and add resumable calibration
  tooling with frozen human baselines. This is a measurement foundation: no new
  copy tells or blocking rules ship. Incomplete generation cannot approve a
  feature for the catalogue.

## 0.14.0

### Minor Changes

- 8686cf1: Phase N, specificity. `specificity(text, brief?)` counts what only this business could have written: names, places, numbers, prices, dates, contact details and trade nouns, with Title Case and shouted lines read without their capitals and stock figures ("24/7", "100%", "5-star") masked. A brief's own terms are recognised wherever they appear. Snapshots now record each section's `text` and the `firstScreenText` a visitor reads before scrolling, leaving out navigation, buttons, links and footers. Two new tells, both `warn`: `generic-hero-claim` (copy and rendered, home page only: the headline and the line under it name nothing particular) and `unproven-claim` (rendered: a claim of standing such as "trusted" or "fully qualified" with no review, rating, registration number or accreditation in its section or the one either side). `craft copy compare <ours> --competitor <theirs>` lists the hero and service sentences on each page that hold no specific the other page lacks. The catalogue table no longer prints "rendered + rendered" for rendered-only tells.

## 0.13.0

### Minor Changes

- 72527d6: Phase L: component-level sameness.

  - Six rendered tells, all `warn`, read from snapshot version 2: `cta-band-stock` (a centred band on its own colour with one or two buttons), `pricing-trio-popular` (three price cards, one badged "Most popular"), `testimonial-avatar-carousel`, `faq-accordion-closer` (the page ends on a question list), `stats-row` (a row of three to six big figures) and `centred-everything`. A version 1 snapshot never trips them. `CATALOGUE_VERSION` is `2026.09.10`.
  - Tells can now have `surface: "rendered"`: they exist only on a rendered page, so they carry snapshot fixtures and no source fixtures. `runTell` refuses them; use `auditSnapshot`.
  - Snapshot sections gain `badges`, `avatars`, `carousel` and `figures`; fingerprint sections gain `symmetry`, `controls`, `cards`, `background`, `badges`, `avatars`, `carousel` and `figures`.
  - `craft estate compare --component <role>` ranks pairs of sites by how alike one component is and names what they share. `craft estate compare <site> --component <role>` compares one site against the rest. There is no sibling line for components yet, so it ranks and judges nothing.
  - `craft audit --null` scores each component against the same role in the null model (`components` in the JSON).
  - New exports: `RENDERED_TELLS`, `COMPONENT_ROLES`, `PROMO_BADGE`, `componentsOf`, `componentDistance`, `componentShared`, `closestComponents`, `estateComponentPairs`, `componentTypicality`, `componentTypicalities`, and the types `RenderedTell`, `ComponentPair`, `ComponentTypicality`.

- 8f5dbf6: Phase M: imagery and provenance.

  - Snapshots record every picture on the page as `images`: each `img` and each CSS background large enough to be one, with its source (unwrapped from `/_next/image?url=`, `/_vercel/image` and Cloudflare's `/cdn-cgi/image/`), size, position, section, alt text and a role (`photo`, `illustration`, `icon`, `avatar`, `logo`). At most 60, largest first. Older snapshots have no `images` and are never judged on them.
  - `craft audit` reads the first 256 KB of up to 24 of the larger pictures (20 seconds at most per page) and records `provenance`: the IPTC digital source type when an XMP packet or a C2PA manifest says a trained model made the picture. Only a positive is evidence; a picture with no marker is unknown. `snapshotUrl(url, { provenance: false })` skips the reads.
  - Four rendered tells, all `warn`: `stock-photo` (a stock library or placeholder service, by host or by the library's own file name), `stock-avatar` (placeholder-face services), `ai-image` (the picture's own metadata says a model made it) and `no-real-imagery` (a page of four or more sections with no photograph). `CATALOGUE_VERSION` is `2026.09.11`.
  - New exports: `IMAGERY_TELLS`, `STOCK_PHOTO_HOSTS`, `STOCK_AVATAR_HOSTS`, `stockSource`, `stockAvatarSource`, `scanProvenance`, `PROVENANCE_SCAN_BYTES`, `AI_SOURCE_TYPES`, and the types `SnapshotImage`, `ImageRole`, `ImageProvenance`. From `@domandigital/craft/audit`: `PROVENANCE_MAX_IMAGES`, `PROVENANCE_BUDGET_MS`.

## 0.12.0

### Minor Changes

- 7622bd9: Phase K: snapshot version 2.

  - Every section gains a `role`: `cta-band`, `footer-cta`, `pricing`, `testimonials`, `faq`, `process`, `features`, `team`, `contact`, or its `kind`. `kind` keeps its version 1 meaning, so the rendered tells and the calibrated null models and estate read exactly as before.
  - Every section gains `geometry`: `centredShare`, `mirrorSymmetry`, `whitespaceRatio`, `contentWidthRatio`, `background` and `controls`. The page gains `rhythmVariance` (how much section heights vary).
  - `visual`: colourfulness (Hasler and Süsstrunk), edge density and left-right symmetry, from a screenshot of the first 6000px. None of them passes or fails anything. `snapshotUrl(url, { visual: false })` skips the screenshot; a driver without `page.screenshot` gets no `visual`.
  - `SNAPSHOT_VERSION` is 2. `readSnapshot()` reads version 1 files as version 2 marked `migratedFrom: 1`; every command that loads a saved snapshot uses it, so old snapshots still work.
  - `FINGERPRINT_VERSION` is 2: fingerprints carry `sections` (role, centring, width), and `layoutDistance` compares by role and geometry when both sides have them. Against a version 1 fingerprint it compares by `kind`, exactly as before.
  - New exports: `readSnapshot`, `READABLE_SNAPSHOT_VERSIONS`, `visualMeasures`, `EDGE_STEP`, `layoutDistance`, and the types `SectionRole`, `SectionGeometry`, `SnapshotVisual`, `FingerprintSection`, `RgbaImage`.

- 07d1cf5: From the 2026-09-11 AI-look research. A new tell, `shadcn-card-stock`: the registry Card recipe left unchanged (`warn`). Cal Sans joins the second-wave reflex fonts. The icon-tile tells now see Unicons, MUI icons and Material Symbols as well as Lucide, Heroicons, Phosphor and Tabler. `craft direction validate` warns when a display or body face is missing from the new licence register, or is capped, per-site or unverified there. The register ships as `licences.json` and as `LICENCES` and `faceLicence()`. Catalogue `2026.09.9`.
- c63cded: **Behaviour change:** under `craft copy --gate`, a repo can no longer lower the house blocking tier. A `warn` or `off` in `craft.config.json`, or an `art-direction.json` exception, naming a blocking tell (em dash, contrastive negation, chatbot residue and the rest) is refused and listed as "Exception not applied". Raising a tell still works, runs without `--gate` are unchanged, and a genuine one-off still takes `copy-ok` on its line. `holdHouseBlocks` and `HOUSE_LOCKED` are exported from the house policy.

## 0.11.0

### Minor Changes

- e2ea0e8: Phase I: craft in CI.

  - `craft.config.json`: `ignore` globs, `copyPaths` (where `craft copy` looks when given no path), and `severity` changes per tell. Every severity change needs a `because` of at least a sentence; `off` is applied as an exception, so the report still lists what it silenced. `--config <file>` points elsewhere.
  - `.claude`, `.agents` and `.cursor` are never walked (a path named on the command line is still read).
  - `--baseline <file>` reports only findings the baseline does not hold; `--update-baseline` writes it. Findings are keyed on tell, path and excerpt, not line, and counted.
  - `--sarif <file>` writes SARIF 2.1.0 for GitHub code scanning.
  - Every `--json` output carries `schemaVersion: 1`. The audit JSON adds `pages` and `failed`.
  - `craft audit --pages <sitemap.xml | urls.txt>` and `--viewport 390,768,1440`. A page that will not load is listed as not measured and fails `--strict`.
  - **Behaviour change:** a page that answers with an HTTP error (404, 500) is no longer snapshotted as if it were the page. `snapshotUrls` reports it as an error and `snapshotUrl` throws `HTTP <status>`. Before, a missing page was measured, and reported clean.
  - New exports: `createBaseline`, `applyBaseline`, `parseBaseline`, `findingKey`, `parseCraftConfig`, `applySeverity`, `severityExceptions`, `globToRegExp`, `ignoreMatcher`, `DEFAULT_IGNORE`, `toSarif`, `toJson`, `JSON_SCHEMA_VERSION`.

- 3eb1560: CommonJS consumers now get the CommonJS type declarations. The `exports` map put a top-level `types` (the ESM `.d.ts`) ahead of `require`, so TypeScript resolving a `require` under `node16` stopped at the ESM file ("Masquerading as ESM" in @arethetypeswrong/cli). `types` now sits inside `import` and `require` separately. Runtime behaviour is unchanged.

  Requires Node 22.12 or later (`engines.node`). Node 20 reached end of life on 2026-04-30. Also declares `sideEffects` so bundlers can tree-shake (craft keeps its CSS).

## 0.10.0

### Minor Changes

- cd13c94: `craft copy claims <paths>` lists every sentence holding a price, figure, date or named source, marked sourced or UNSOURCED, for a person to check against the primary source. `findClaims` and `formatClaims` do the same in code. No tell can tell a true figure from a false one; this makes the checking a list instead of a hunt.
- cd13c94: Catalogue 2026.09.8, from reading all 144 review findings on the live DD site. New tell `prompt-context` (review): the model naming its own inputs, "the attached Perplexity research file", 24 real hits in five live articles. Tuned: `inline-label-list` leaves reference and data lists alone (0 of 11 hits were real), `staccato-triplet` no longer crosses a paragraph break, `ing-tail` passes a list of tasks, `repeated-sentence` ignores footnotes repeating a source title.

## 0.9.0

### Minor Changes

- bbf1f54: `chatbot-residue` moves to the house blocking tier. A pasted chat reply (citation tokens, entity markers, "as an AI language model") now fails `craft copy --gate`, `copy-check` and `sanity-copy`. Its estate hits were read first: 15 of 15 real, no false alarms.

## 0.8.1

### Patch Changes

- 74a6fd6: `chatbot-residue` now finds ChatGPT entity markers, such as `entity["company","Bark","services marketplace"]`, which render as visible text where a plain name belongs. Found live on a published article, 2026-09-23. Catalogue version 2026.09.7.

## 0.8.0

### Minor Changes

- 2b6f823: The house copy standard moves into craft. `COPY.md` ships in the package, `craft copy --gate` applies the house policy (the blocking tier fails the run), and `craft tells list --json` publishes each copy tell's house tier so `copy-check` reads the policy instead of keeping its own list. Catalogue 2026.09.4 adds the density tier (`phrase-density`, `aphorism-density`, `contraction-scarcity`, `sentence-rhythm`, `repeated-sentence`, `heading-shape`, `heading-echo`) and four review tells from research (`ing-tail`, `vague-attribution`, `closing-summary`, `false-range`), all warn. The emoji tell now catches sparkles, the green tick box and other emoji in the older symbol blocks.

  Words inside a URL or a Markdown link target are no longer read as copy, so a slug such as `/seamless-booking` no longer blocks.

- 7765dda: Catalogue 2026.09.6, tuned against the Doman Digital site's live Sanity content. `chatbot-residue` reads a run of ChatGPT citation tokens as one finding, through the invisible private-use characters ChatGPT wraps them in. `placeholder` skips a placeholder inside quotation marks, which is a template being taught. `vague-attribution` skips a claim that names its source or carries a footnote or link. `inline-label-list` fires only when the text after the label is six words or fewer, so a definition list passes.
- ef5b85b: Catalogue 2026.09.5. Four more review tells: `chatbot-residue` (pasted chat replies, chat citation tokens, links tracked `utm_source=chatgpt.com`), `placeholder` (`[Insert ...]`, lorem ipsum, `TODO_PLACEHOLDER`, including a placeholder that is a whole element), `question-reveal` and `inline-label-list`. New command `craft copy compare <before> <after>`: the preservation gate, listing the protected facts (prices, numbers, dates, times, phones, emails, links, postcodes, names) a rewrite lost or added, exit 1 if any. Exported as `compareFacts` and `protectedFacts`.

## 0.7.0

### Minor Changes

- dbdef56: Signal 2, the counterfactual. `craft null build --brief "..." --out <dir>` asks `claude -p` for about 20 home pages from the brief alone, renders and fingerprints each, and writes `null.json`. `craft audit <url> --null <dir>` scores how typical a page is against them: the share of the model's own pages that sit further out than this one, typical at 0.10 or above, with the choices it shares with most of them. `craft tells harvest <dir>` lists what recurs across null pages and which tell already catches it, so the next generation of tells comes from what the model builds now. `snapshotUrls` in `@domandigital/craft/audit` snapshots several pages through one browser. The rendered reveal check now also reads the text blocks inside a section, so reveals on cards two levels down are no longer read as a still page.
- f765c69: Signal 3, the estate. `craft estate add <url | snapshot.json> --id <id>` fingerprints a shipped site into `estate.json`; `craft estate compare` lists every pair, or one site against the rest, closest first, and marks siblings: two sites closer together than two pages Claude builds for one brief (0.31, or measured again from `--null`). What a pair shares is named in plain words ("Fraunces headline", "no accent"). `--strict` exits 1 on a sibling. `craft direction propose --estate estate.json` reads the register. The fingerprint no longer takes a small painted patch, such as a floating chat button, for the accent: a painted colour needs a panel's worth of area.
- f3c3dc0: The character report. `craft report <url | snapshot.json>` reads a site against all three signals and the reason rule (`--repo`, `--null`, `--estate`, `--direction`) and gives a verdict: default, mixed, decided, or unproven when something was not measured. The actions come in retrofit order, one per choice, with every reason that points at it. `craft retrofit` writes them as a Markdown checklist that names the art-direction choice settling each change, shows the decided value, and ends with what to leave alone. `characterReport` and `retrofitPlan` are exported. System font keywords such as `ui-monospace` no longer read as CSS variable names.

### Patch Changes

- 235b558: Export the copy catalogue's word and phrase lists as portable JSON
  (`wordListsJson()`, checked in at `word-lists.json`), so a non-TypeScript
  consumer can source from them instead of duplicating them by hand.

  `claude-kit`'s `copy_check.py` hardcoded its own copies of these same lists
  and had drifted from this package (documented in claude-kit's
  `house-style/copy-rules.md`, "Note the enforcement gap"). `word-lists.json` is
  the file that ends the drift: `install/sync-copy-wordlists.sh` on that side
  copies it in verbatim, the same shape `sync-craft-standard.sh` already uses
  for `STANDARD.md`.

  No tell's detection or severity changed. Regenerate the checked-in file with
  `pnpm --filter @domandigital/craft run docs` after editing any list in
  `tells/copy.ts`.

## 0.6.0

### Minor Changes

- 8c6304b: Character, phase A: a tell catalogue, a source scanner, a copy engine, and the `craft` command.

  The standard asks whether a surface is well made. The new CHARACTER.md asks
  whether anyone decided how it looks. A site can pass every craft number and
  still be the indigo-and-Inter answer a model gives any brief.

  - `scanSource(files)` finds 21 design tells in markup, component code and CSS,
    tagged by generation: the first wave (indigo, blue-to-purple gradients, Inter,
    glass panels, hero straight into a trust strip, icon-card grids, reveal on
    every section, pills everywhere, a stock shadcn dump) and the second (cream
    grounds, italic serif display, eyebrow chips, icon tiles, bento grids, radial
    glows, graph-paper backgrounds, marquees, hairline-border cards, intro
    cinematics).
  - It reads classes the way Tailwind does, through `cn()`, `clsx()` and `cva()`,
    and colour in hex, `rgb()`, `hsl()` and `oklch()` in raw CSS, `@theme` blocks
    and arbitrary values. Hue is judged in OKLCh, so a violet set as `#5a35d1` is
    caught.
  - `checkCopy(files)` finds 8 copy tells, including em dashes, "not just X, it's
    Y", staccato triplets and "where X meets Y". The word and phrase lists are
    exported data with a test per entry.
  - `craft scan [--staged]`, `craft copy`, `craft tells list`. Exceptions are
    declared in `art-direction.json` with a `because`; one without a reason is
    not applied and is reported.
  - Every tell ships as `warn`. Nothing blocks until its estate hits have been
    read. Every entry has a flag case per detection path and a pass case, and
    the test proves each one fires on its own.

  STANDARD.md section 10 now hands layout defaults to CHARACTER.md. Still eleven sections.

- 161a771: The house copy rules move into craft, so `copy-check` can become a thin wrapper over `craft copy --json`.

  - Ten tells carry the lists that claude-kit's `copy-check` hardcoded: `ai-phrase`,
    `plainer-word`, `plain-english`, `buzzword`, `negative-reassurance`, `emoji`,
    `no-x-no-y`, `no-x-badge`, `review-phrase` and `vague-word`. `not-just-but` now
    covers every form of contrastive negation the house rules name, including the
    parallel participle ("dispatched from here, not shipped in from Seoul").
    Each word and phrase belongs to exactly one tell, with a test per entry.
    Every tell still ships as `warn`. Catalogue `2026.09.2`, 39 tells.
  - `copy-ok` or `craft-ok` on a finding's line, or the line above, suppresses it.
    Suppressed findings are listed in `report.suppressed`, never hidden.
  - `craft copy` never reads a comment as copy, reads JSX text that runs into an
    expression, reads the text inside HTML held in a string, sees short strings
    for the dash, emoji and badge tells, leaves a lone dash placeholder alone,
    and reads `.jsonl` (a Sanity export) a document per line.
  - Class lists written with arbitrary values (`bg-[var(--bg-elevated)]`) are no
    longer read as prose.

- 8093ad7: Phase B: the rendered page. `craft snapshot`, `craft audit`, rendered detection paths and a fingerprint.

  - `@domandigital/craft/audit` captures a snapshot of a live page in Chromium: faces by
    text and headline, colours by painted area, button shape, sections in running order
    and which wait for a scroll, glass, gradients, glows, grid backgrounds, marquees,
    hairline-shadow cards, the eyebrow chip, and an intro that covers the page at load.
    Playwright is an optional peer dependency; the core import never loads a browser.
    `collectInPage` is exported for any caller already driving a page.
  - 18 tells gain a rendered detection path, with their own flag and pass snapshots,
    proved like every other path. `auditSnapshot(snapshot)` judges a saved snapshot
    without a browser. Catalogue `2026.09.3`.
  - `fingerprint(snapshot)` and `fingerprintDistance(a, b)`: accent and ground in
    OKLCh, display and body faces, roundness, reveal density, effects and running order,
    compared 0 to 1. `nearest()` ranks a set.
  - `craft audit <url | snapshot.json> [--repo dir]` reports the page and its source
    together, with the fingerprint. `HTTPS_PROXY` is honoured.
  - Colour parsing reads `oklab()` and `color(srgb ...)`, which browsers return.
  - First estate baseline recorded in CHARACTER.md and `calibration/estate/2026-09-23/`.

- ee6d6cd: Phase C: `art-direction.json`, the reason rule, and `craft direction init | validate | propose`.

  - A schema for the seven expressive choices (accent, ground, display, body, shape, motif,
    signature), the sources in the client's world they come from, and the tell exceptions
    from phase A. Ships as `art-direction.schema.json` for editors.
  - `validateDirection` applies the reason rule: a reason is a sentence, cites a declared
    source and mentions what that source shows; preferences, mood boards and unconfirmed
    proposals are rejected; a value on the tell catalogue needs an exception. Given a
    fingerprint it warns where the page does not show what the file declares.
  - `initDirection` writes today's choices with empty reasons. `propose` reads dominant
    colours off PNG photos (`paletteFromPixels`, k-means in OKLab) and drafts choices ranked
    away from the reflex band and the estate, every one marked `PROPOSED:` until a person
    rewrites it.
  - An exceptions-only file stays valid.

## 0.5.0

### Minor Changes

- f49922c: A font size in `em` or `%` counts against its own budget, not the type scale's.

  `code { font-size: 0.875em }` does not add a step to a scale. It states one
  relationship — code is 87.5% of whatever it sits in — and applies it wherever
  code appears. Counting it as a step is the same category error section 9 already
  corrected once for the framework's theme: a number that is not part of the
  vocabulary a reader has to hold.

  They are still counted, under `maxRelativeFontSizes` (house value 3), because
  the failure they can cause is real — eight competing ratios is as unreadable as
  eight competing steps. Split, not dropped. A value that stops being reported is
  a value that grows.

  `counts.relativeFontSizes` is new; `counts.fontSizes` now excludes them, so a
  surface using `em` will report a lower scale count than under 0.4.0.

  Only bare ratios move: `0.875em` and `75%` are relative, `0.875rem` is not, and
  neither is a composite like `max(16px, 1em)`.

## 0.4.0

### Minor Changes

- 1b2e8bf: `checkRestraint` resolves token references instead of skipping them.

  The old rule skipped any value starting with `var(`, on the reasoning that a
  token reference is the token layer doing its job rather than a new value. True
  of a hand-written sheet. On a Tailwind v4 sheet it is close to measuring
  nothing: `text-sm` compiles to `font-size: var(--text-sm)` and `rounded-lg` to
  `border-radius: var(--radius-lg)`, and `shadow-[…]` emits no `box-shadow` at
  all — it assigns `--tw-shadow` and lets one shared composite read it.

  Measured on the estate this was hiding, per surface: 19 font sizes reported
  against 28 shipped, 5 shadows against 18, 7 radii against 13. A second surface
  reported `ok: true` on every axis and is over budget on four.

  What changes:

  - A value that is exactly one `var()` is resolved through the token chain to
    the value that renders, and counted.
  - `--tw-shadow` assignments count as shadows; Tailwind's composite plumbing
    value does not, and neither does its `0 0 #0000` initial.
  - `var(--tw-shadow-color, X)` is unwrapped to `X`, so the report names what a
    reader would see.
  - Definitions are read from the whole sheet, including ignored layers, while
    usage is still read only from kept ones. The layer exclusion is unchanged in
    intent and now works: a framework default nothing uses still counts for
    nothing. Used versus unused was always the real distinction; which layer the
    definition sat in never was.
  - New `unresolved-token` warning for a declaration whose token is defined
    nowhere and which carries no fallback. It applies nothing, so it is not
    vocabulary — it is a bug, and it now says so. It found two on first contact.

  **Every consumer's baseline will move**, upward, on surfaces built with a
  utility framework. That is the correction, not a regression.

## 0.3.0

### Minor Changes

- 2075e76: `checkRestraint` measures the surface, not the framework underneath it.

  Two defects, both found by running the checker against a real compiled
  stylesheet — `apps/portal` in the Doman Digital monorepo — rather than against
  its own fixtures.

  **It rejected `EASE.inOut`, one of its own canonical curves.** The ease-in test
  compared only the first control point (`y1 < x1`), which is true of every
  ease-in-_out_ as well. So the standard failed its own checker on any surface
  that adopted the token the standard recommends. Section 7's objection to ease-in
  is about the end of the movement — a curve that accelerates into its final
  position reads as the interface pulling away — so the test is now the end
  tangent: rejected when the curve covers more ground per unit time arriving than
  it averaged. `EASE.out`, `EASE.inOut`, `EASE.drawer`, `EASE.reveal`, Tailwind's
  default and `linear` all pass; the `ease-in` keyword's curve, the portal's old
  `--ease-exit`, and a back-loaded custom curve are all still rejected.

  **It counted the framework's reset and theme as house vocabulary.** Tailwind v4
  alone contributes three font sizes nobody chose (`small` at 80%, `sub`/`sup` at
  75%, `code` at 1em) and two timing functions, which was enough to report a
  surface as over its font-size budget for values its author never wrote.
  `@layer theme` and `@layer base` are now excluded by default via a new
  `ignoreAtLayers` option; pass `[]` to count everything, as before.

  **Its reduced-motion check read the rest of the file, not the block.** It sliced
  from the first `@media (prefers-reduced-motion: reduce)` to the end of the sheet,
  so every rule after that point counted as being inside it. On a real sheet that
  meant `[data-craft-lcp] { animation: none }` — this package's own section 7 rule,
  correctly outside any media query — was reported as a section 8 violation. The
  scan is now brace-matched to each block's own body, and reads every such block
  rather than only the first.

  **CSS-wide keywords are no longer counted as vocabulary.** `inherit` and
  `initial` were already excluded; `unset`, `revert` and `revert-layer` were not,
  and `revert` appears in compiled output. A declaration that defers to the cascade
  names no value, so it is not a step of anything.

## 0.2.0

### Minor Changes

- 6462b3a: Use the `text-wrap-style` longhand, and stop applying orphan control to every
  `li`.

  `text-wrap` is shorthand for `text-wrap-mode` + `text-wrap-style`, so
  `text-wrap: pretty` silently resets the mode to `wrap`. `white-space: nowrap` is
  itself shorthand setting `text-wrap-mode: nowrap`, so the shorthand defeated it
  along with any `text-overflow: ellipsis` truncation that relied on it.

  Caught by a visual regression suite: `li { text-wrap: pretty }` expanded a
  breadcrumb that truncates to one line into three lines and pushed the page 40px
  taller. The longhand sets only the style, so an element that asked not to wrap
  still does not.

  `li` is now scoped to `.craft-prose li`. Breadcrumbs, navs, tab strips and menus
  are all `li` and none of them are body copy.

## 0.1.0

### Minor Changes

- 000eb90: Initial release: OKLCh colour, contrast, motion tokens and the base stylesheet.

  Colour ramps snap to anchors byte-identically, so an existing site adopts craft
  without a visual diff. Semantic tokens are derived with measured WCAG 2.x _and_
  APCA-W3 contrast, and `accentFork` returns the step nearest the brand accent that
  clears both bars, emitting the measured ratios as a CSS comment.

  Motion ships one vocabulary for CSS and JS (`EASE` / `EASE_TUPLE` hold identical
  control points), replacing three ease curves that were wrong in the shared layer:
  two byte-identical curves under different names, and an `ease-in` exit.

  `craft.css` collapses reduced-motion durations rather than using `animation:
none`, which strands forwards-filled entrances at `opacity: 0`.

- 0b6d77e: Type, space, density, restraint, Tailwind adapters and STANDARD.md.

  Fluid type and space scales after Utopia, always with a `rem` term so browser
  text-size settings still apply (a bare-`vw` size fails WCAG 1.4.4 at 200% zoom).
  Both accept pinned literals, so a live site adopts the scale without its type or
  spacing moving.

  Section rhythm ships three sizes rather than the five that shipped previously
  with zero consumers. Density is three steps on a 4px grid, set once on a shell
  via `[data-density]`.

  `checkRestraint` is pure over strings — no filesystem, no parser, no
  dependencies — so a guard, a CI check and an editor all run it on the same input
  and agree. It catches accumulation, which a differentiation guard structurally
  cannot see: a guard passes anything that differs from its siblings, however ugly.

  STANDARD.md's canonical numbers are asserted against `HOUSE_BUDGET`, `EASE` and
  `DURATION_MS` on every run, so the document cannot become a second source of
  truth that reads as authoritative while being stale.
