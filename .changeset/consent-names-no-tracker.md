---
"@domandigital/create-site": patch
---

The comment in the generated `consent.ts` describes the tools that need consent without naming any of them. A site whose own test forbids tracker names in its source can now take the house file unchanged. No code changes. A site already started takes the new file with `create-site --force`, or `--check` reports it as different.

A site that already had its own `worker/review.mjs` before create-site wrote one keeps it. It is listed as the site's own, `--force` leaves it alone and `--check` no longer reports it as drift. The scaffolded file is recognised by its first comment and is still checked.
