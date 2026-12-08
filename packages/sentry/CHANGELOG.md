# @domandigital/sentry

## 0.2.5

### Patch Changes

- Updated dependencies [8e12b08]
  - @domandigital/synthetic@0.7.0

## 0.2.4

### Patch Changes

- Updated dependencies [6705e4c]
  - @domandigital/synthetic@0.6.0

## 0.2.3

### Patch Changes

- Updated dependencies [0d14cf8]
  - @domandigital/synthetic@0.5.0

## 0.2.2

### Patch Changes

- Updated dependencies [90fdaa5]
  - @domandigital/synthetic@0.4.0

## 0.2.1

### Patch Changes

- Updated dependencies [c31349e]
  - @domandigital/synthetic@0.3.0

## 0.2.0

### Minor Changes

- 1c341f5: Adds critical-path reporting. `criticalReporter(captureException)` returns `criticalFailure(path, stage, error, extra?)`, which reports a failure at a checkout, booking or enquiry step at level `fatal` with the tags `critical_path` and `critical_stage`, grouped by path and stage, and never throws. `watchCriticalCsp(document, reporter)` reports a CSP block only while the visitor is on a step marked with `enter()`, once per directive and origin, with the blocked URL cut to its origin. `criticalContext()` builds the same event for a site with its own capture wrapper. Exported from the root, `/browser` and `/cloudflare`.

## 0.1.3

### Patch Changes

- e4db92a: The README examples, code comments and changelog entries no longer name clients. They describe the site instead, for example "a client electrician site". No runtime behaviour changes.
- Updated dependencies [e4db92a]
  - @domandigital/synthetic@0.2.2

## 0.1.2

### Patch Changes

- Updated dependencies [7c2f815]
  - @domandigital/synthetic@0.2.0

## 0.1.1

### Patch Changes

- 2f756fc: Installable: 0.1.0 was published with its `@domandigital/synthetic` dependency as `workspace:^`, which no package manager outside this repo can resolve. 0.1.1 depends on `^0.1.0`. Use 0.1.1; 0.1.0 is deprecated.

## 0.1.0

### Minor Changes

- 2852752: First release: one Sentry setup for browser, Cloudflare Worker and Next.js sites. `browserOptions`, `cloudflareOptions` and `nextClientOptions` / `nextServerOptions` / `nextEdgeOptions` return `Sentry.init` options with the environment (production, staging or preview, from one variable), the release (the commit SHA), a normalised DSN host, no default PII (v10) and a tight `dataCollection` (v11), a scrubber for events, transactions and spans, the shared noise filters and the house sample rates. Next.js also gets `nextBuildOptions` for `withSentryConfig`, `onRequestError` and `captureGlobalError`. `dd-sentry-release upload` / `finalize` is the release and source-map step for Worker and Astro builds. Works with Sentry SDK v10 and v11.
