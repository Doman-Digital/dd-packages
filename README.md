# dd-packages

Doman Digital's public npm packages, in one repo.

**Status:** live on npm; each package publishes from here when its changeset merges.
**Used by:** every Doman Digital and client site, and the tooling in claude-kit.

| Package | | |
|---|---|---|
| [`@domandigital/create-site`](packages/create-site) | The first thing that runs on a new client site | [npm](https://www.npmjs.com/package/@domandigital/create-site) |
| [`@domandigital/briefing`](packages/briefing) | The editorial rules for a client briefing: what it says, in what order, and the copy gate | [npm](https://www.npmjs.com/package/@domandigital/briefing) |
| [`@domandigital/craft`](packages/craft) | The house design and copy standards, and the checks that enforce them | [npm](https://www.npmjs.com/package/@domandigital/craft) |
| [`@domandigital/guard-store`](packages/guard-store) | Rate limits, one-time claims and short-lived values in a Durable Object, in place of Redis | [npm](https://www.npmjs.com/package/@domandigital/guard-store) |
| [`@domandigital/graph`](packages/graph) | Schema.org entity-graph builders | [npm](https://www.npmjs.com/package/@domandigital/graph) |
| [`@domandigital/gbp`](packages/gbp) | Google Business Profile OAuth + reviews client | [npm](https://www.npmjs.com/package/@domandigital/gbp) |
| [`@domandigital/sanity-copy`](packages/sanity-copy) | craft's copy rules as Sanity Studio field warnings | [npm](https://www.npmjs.com/package/@domandigital/sanity-copy) |
| [`@domandigital/journeys`](packages/journeys) | Cookieless site routes, arrival sources, form starts and taps, as daily totals | [npm](https://www.npmjs.com/package/@domandigital/journeys) |
| [`@domandigital/seo`](packages/seo) | Route policy, link graph, coverage and redirect validators | [npm](https://www.npmjs.com/package/@domandigital/seo) |
| [`@domandigital/sentry`](packages/sentry) | One Sentry setup for browser, Worker and Next.js sites, and the release and source-map step | [npm](https://www.npmjs.com/package/@domandigital/sentry) |
| [`@domandigital/synthetic`](packages/synthetic) | Signed synthetic-submission protocol for client forms | [npm](https://www.npmjs.com/package/@domandigital/synthetic) |
| [`@domandigital/room-3d`](packages/room-3d) | Walk mode and the download-for-an-AI pack for three.js room models; served as plain ES modules from a pinned commit through jsDelivr (private) | not published |
| [`@domandigital/buyer-panel`](packages/buyer-panel) | Synthetic buyer panel: AI buyers browse a site, a separate model grades the traces (private, run from the box) | not published |

Each package versions and publishes independently (see `.changeset/config.json`),
so nothing is released that did not change.

No published package has a third-party runtime dependency. `buyer-panel` is private and is the exception: it drives Playwright and calls Claude. `sanity-copy` depends on
`craft` and `sentry` on `synthetic`, siblings here; everything else depends on
nothing at runtime. `sentry`'s optional peers (`@sentry/nextjs`, the `sentry`
CLI) are the site's own installs.

Previously separate repos (`dd-graph`, `dd-gbp`, `dd-seo`), each with its
own CI and release workflow to maintain. Consolidated 2026-08-16, with full
commit history preserved per package via `git subtree` -- see each package's
own commit history for its pre-consolidation log.

## Starting a client site

```bash
pnpm create next-app@latest acme && cd acme   # or: pnpm create astro@latest acme
pnpm create @domandigital/site
```

See [`packages/create-site`](packages/create-site) for what it writes and why.
For an organisation repo, `dd new` in Doman-Digital/dd-ci-standards runs both
steps, adopts the rulebook and registers the repo.

`.github/workflows/starters.yml` makes the Next.js and Astro starters from
scratch every night at 03:43 UTC, exactly as `dd new` does, builds them and runs
`dd doctor` on them. A red starter posts to the ops Slack channel
(`scripts/slack-post.mjs`, the same call as dd-repo-registry's estate sweep). It
needs the `SLACK_BOT_TOKEN` and `SLACK_OPS_CHANNEL` Actions secrets on this repo.

## Development

```bash
pnpm install
pnpm run typecheck    # every package
pnpm run test         # every package
pnpm run build        # every package
```

Scope any command to one package: `pnpm --filter @domandigital/graph test`.

## Releasing

```bash
pnpm changeset
```

picks the package(s), the bump type, and the changelog summary. Push it on a
PR; `release.yml` opens a "Version Packages" PR bumping the affected
package(s) and their `CHANGELOG.md`. Merging that PR publishes to npm via
trusted publishing (OIDC, no stored token), with a provenance attestation,
and tags each published package `<name>@<version>`.

## Checking what npm will ship

```bash
pnpm -r run build && pnpm run check:tarballs
```

Packs every package, runs publint and attw on each tarball, installs them
into clean ESM and CommonJS projects, and loads every export and bin. CI and
`release.yml` both run it. [`docs/releasing.md`](docs/releasing.md) covers
the whole release path, trusted publishing for a new package, and why the
toolchain is pinned where it is (pnpm 9 and Changesets 2 until they move
together).

## License

Apache-2.0. See each package's own `LICENSE`.
