# Changelog

## 0.8.0

### Minor Changes

- 5b027ea: Person mode, for a site that is a person rather than a business. `createGraphIds(url, { person: "jo-bloggs" })` makes that Person the site's main entity: WebSite `publisher`, WebPage and CollectionPage `about`, ContactPage `mainEntity`, Article `publisher`, Service `provider` and Review `itemReviewed` point at the Person, and `buildPerson` leaves out `worksFor`, so a graph with no Organization node has no dangling reference. `siteEntityId(ids)` returns that id (`ids.org` on a business site).
  
  New `buildProfilePage`: a ProfilePage whose `mainEntity` is the Person, joined to the WebSite by `isPartOf`. Use it instead of `buildWebPage` on the page about the person. `PersonInput` gains optional `alternateName`, `url` and `homeLocation` (a town, emitted as a Place).
  
  Without the option nothing changes: every builder's output is byte-identical to 0.7.1, which a pinned fixture test now holds.

## 0.7.1

### Patch Changes

- e4db92a: The README examples, code comments and changelog entries no longer name clients. They describe the site instead, for example "a client electrician site". No runtime behaviour changes.

## 0.7.0

### Minor Changes

- 3969544: Check every builder's output against the schema.org vocabulary, and report self-serving review markup.

  - **Output change: `buildService` no longer emits `isPartOf`.** schema.org defines `isPartOf` on CreativeWork only, and a Service is not one, so parsers were already dropping it. The service's WebPage node carries the link to the WebSite.
  - **Output change: `buildWebsite` ignores `speakable`.** schema.org defines `speakable` on Article and WebPage only. `WebsiteInput.speakable` is deprecated; pass `speakable` to the new `WebPageInput.speakable` (or `buildArticle`) instead.
  - `findGraphIssues(graph, { siteEntityId })` reports `self-serving review: aggregateRating on <id>` and `self-serving review: Review of <id> (N×)`. Google makes review markup about the business on its own site ineligible for stars, with no manual action for that alone. Without the option the output is unchanged.
  - `buildFAQPage` is marked `@deprecated` in JSDoc: Google removed the FAQ rich result on 7 May 2026. It still works and the markup is still valid.
  - JSDoc on `buildReview` and `OrganizationInput.aggregateRating` states the self-serving rule.
  - New dev-only test: every builder's keys are checked against a pinned schema.org 30.1 snapshot (`pnpm run snapshot:vocab` regenerates it). It found the two output changes above; reintroducing the old `PostalAddress.locality` bug makes it fail by name.

- 3eb1560: CommonJS consumers now get the CommonJS type declarations. The `exports` map put a top-level `types` (the ESM `.d.ts`) ahead of `require`, so TypeScript resolving a `require` under `node16` stopped at the ESM file ("Masquerading as ESM" in @arethetypeswrong/cli). `types` now sits inside `import` and `require` separately. Runtime behaviour is unchanged.

  Requires Node 22.12 or later (`engines.node`). Node 20 reached end of life on 2026-04-30. Also declares `sideEffects` so bundlers can tree-shake (craft keeps its CSS).

All notable changes to `@domandigital/graph`.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project uses [semantic versioning](https://semver.org/spec/v2.0.0.html).

While the package is `0.x`, a minor bump can carry a type change that surfaces
as a compile error in a consumer. That's intended: the input types are the
contract, and a compile error at upgrade time beats a silently malformed graph
in production.

Releases before 0.5.2 were consumed as git dependencies pinned to a tag. This
file was written retroactively from that tag history, so entries below 0.5.2
describe what shipped rather than what was recorded at the time.

## [Unreleased]

## [0.6.0] - 2026-08-18

### Added

- `ProductInput.offers.availabilityStarts` — an ISO 8601 date or datetime,
  emitted verbatim onto the `Offer` node when set and omitted entirely when
  not. It pairs with a `PreOrder` availability to state _when_ a pre-order
  becomes a sale, which search consumers use to schedule a listing rather
  than treating "available to pre-order" as an open-ended state.

  The value is passed through without parsing. Round-tripping it through a
  `Date` would resolve a launch authored as a local wall-clock time against
  the build machine's timezone, which is exactly the class of bug that makes
  a launch appear an hour early. The consumer owns the timezone decision.

  `availabilityEnds` is deliberately not added. No consumer needs it yet, and
  the pair reads as speculative surface until one does.

## [0.5.2] - 2026-08-16

### Added

- `./package.json` is now exposed in the `exports` map. Tooling that reads a
  dependency's manifest (bundler plugins, version probes) previously hit
  `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- CI on every push and pull request: typecheck, test and build across Node 20,
  22 and 24. Previously the only workflow was the tag-triggered release, so
  nothing checked a commit before it merged.

### Changed

- `engines.node` raised from `>=18` to `>=20`. Node 18 reached end of life in
  April 2025, and the previous range was never exercised by anything.
- README rewritten for npm distribution. The install section still described the
  package as unpublished and documented a `resolve.preserveSymlinks` workaround
  that only ever applied to pnpm git dependencies.

## [0.5.1] - 2026-08-16

### Changed

- Licensed Apache-2.0, with publish metadata (repository, homepage, bugs) and
  `publishConfig` for public access and provenance. First version published to
  the npm registry.

## [0.5.0] - 2026-07-30

### Added

- `ReviewInput.reply` and `ReviewInput.datePublished`. A business's reply to a
  review is emitted as a `Comment` attributed to the sitewide Organization by
  `@id`, using the standard `comment` property `Review` inherits from
  `CreativeWork`. Pairs with `@domandigital/gbp`'s review fetch.

## [0.4.4] - 2026-07-30

### Added

- `WebsiteInput.speakable`, for voice assistants.

## [0.4.3] - 2026-07-30

### Added

- `OrganizationInput.hasMap`, `paymentAccepted` and `currenciesAccepted`.

### Changed

- `OrganizationInput.areaServed` accepts a string array as well as a single
  string. An array emits anonymous `{'@type': 'City', name}` literals, for a
  business that names several towns without modelling each as its own linked
  `Place` node.

## [0.4.2] - 2026-07-29

### Added

- `WebsiteInput.inLanguage`.
- `ProductInput.offers.sellerId`, an `@id` ref to the selling Organization.
  Without it, consumers fell back to a disconnected `Organization` literal,
  which is the exact island defect this package exists to prevent.
- Test coverage for `escapeJsonLdForScript`.

## [0.4.1] - 2026-07-29

### Added

- `ContactPoint.areaServed` and `ContactPoint.availableLanguage`.

## [0.4.0] - 2026-07-29

### Added

- `buildSoftwareApplication` and `SoftwareApplicationInput`, for a SaaS
  product's own marketing site. Reuses the `product` `@id` namespace rather than
  adding a fourth id kind.

## [0.3.3] - 2026-07-29

### Added

- `WebsiteInput.description`.

## [0.3.2] - 2026-07-29

### Added

- `WebsiteInput.potentialAction`, parameterised by `@type` so one field covers a
  booking `ReserveAction`, a site `SearchAction`, or any other.
- `OrganizationInput.areaServedGeoCircle`, a service radius for a mobile or
  local-radius business with no fixed set of named areas.

## [0.3.1] - 2026-07-29

### Fixed

- `BreadcrumbItem.url` is now optional, matching schema.org's own
  `BreadcrumbList` spec. Google's guidance is to omit the URL for the current
  page and for any crumb with no navigable URL, rather than pointing structured
  data at something that doesn't resolve.

## [0.3.0] - 2026-07-29

### Added

- `buildProduct` and `ProductInput`, including `UnitPriceSpecification` for
  day-rate style pricing. Omitting `offers` entirely is supported, for a
  rate-on-application product where a fabricated price would be invalid
  structured data.
- `OrganizationInput.areaServed` as free text.
- `ids.product(slug)`.

## [0.2.7] - 2026-07-29

### Added

- `PersonInput.hasOfferCatalog`, for an independent practitioner whose own
  services belong on their `Person` node rather than the Organization's.

## [0.2.6] - 2026-07-29

### Fixed

- **`buildOrganization` emitted the wrong schema.org property names for
  addresses.** It wrote `locality`, `region` and `country`, where the
  `PostalAddress` vocabulary requires `addressLocality`, `addressRegion` and
  `addressCountry`. Parsers silently ignore unrecognised properties, so any
  graph built with an earlier version has been shipping an address that
  consumers of the JSON-LD could not read. The input field names are unchanged,
  so this is a drop-in upgrade.

  This is the one release in the 0.2.x to 0.5.x range that changes emitted
  output. If you're upgrading from below 0.2.6, expect the rendered JSON-LD to
  differ, correctly.

## [0.2.5] - 2026-07-29

### Added

- `OrganizationInput.foundingDate`.

### Changed

- `aggregateRating.ratingValue` and `reviewCount` accept a string as well as a
  number, so a source literal like `"5.0"` survives verbatim instead of being
  reformatted through JS number coercion.

## [0.2.4] - 2026-07-29

### Added

- `OrganizationInput.openingHours` as free text, distinct from the structured
  `openingHoursSpecification`, for a business with no machine-readable per-day
  hours to offer.

## [0.2.3] - 2026-07-29

### Added

- `OrganizationInput.alternateName`, a public-facing trading name distinct from
  `legalName`.

## [0.2.2] - 2026-07-28

### Added

- `OrganizationInput.identifiers`, emitted as `PropertyValue` rows for a
  Companies House number, a regulator registration and similar.

## [0.2.1] - 2026-07-28

### Added

- `PersonInput.sameAs`.
- `PersonInput.hasCredential`, emitted as
  `EducationalOccupationalCredential`. This is the correct shape for a regulator
  registration or professional-body membership, and is distinct from the weaker
  generic `identifier` shape the existing `credentials` field produces.

## [0.2.0] - 2026-07-28

### Added

- `buildWebPage`, `buildContactPage`, `buildCollectionPage` and `buildReview`,
  with their input types.
- `ids.webpage(path)`. Page identity nodes are inherently page-scoped, the same
  reasoning that already applied to `ids.breadcrumb`.

## [0.1.1] - 2026-07-28

### Changed

- Optional string-ish fields accept `null` as well as `undefined`. Sanity and
  most headless CMSes return unset fields as `null`, so requiring `undefined`
  forced a coercion at every call site. Falsy checks in the builders already
  treated both the same at runtime.

  This surfaced as real compile errors in a consumer within minutes of being
  wired up, which is the intended behaviour of a type-level contract.

## [0.1.0] - 2026-07-28

### Added

- Initial release. Stable root-anchored `@id` vocabulary (`createGraphIds`),
  node builders for Organization, WebSite, Person, Place, Service, Article,
  FAQPage, BreadcrumbList, ItemList and OfferCatalog, graph composition
  (`buildGraph`), `<script>`-safe escaping (`escapeJsonLdForScript`), and
  `findGraphIssues` to catch unresolved `@id` references and duplicate `@id`s
  before they ship.

[Unreleased]: https://github.com/Doman-Digital/dd-packages/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/Doman-Digital/dd-packages/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/Doman-Digital/dd-graph/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Doman-Digital/dd-graph/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Doman-Digital/dd-graph/compare/v0.4.4...v0.5.0
[0.4.4]: https://github.com/Doman-Digital/dd-graph/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/Doman-Digital/dd-graph/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/Doman-Digital/dd-graph/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/Doman-Digital/dd-graph/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/Doman-Digital/dd-graph/compare/v0.3.3...v0.4.0
[0.3.3]: https://github.com/Doman-Digital/dd-graph/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/Doman-Digital/dd-graph/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Doman-Digital/dd-graph/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.7...v0.3.0
[0.2.7]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/Doman-Digital/dd-graph/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Doman-Digital/dd-graph/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Doman-Digital/dd-graph/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Doman-Digital/dd-graph/releases/tag/v0.1.0
