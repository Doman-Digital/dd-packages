# @domandigital/synthetic

## 0.7.0

### Minor Changes

- 8e12b08: `reportLimiterUnreachable(reporter, { form, error })`: a form handler calls it when its rate-limit store throws or cannot be reached. It sends the existing `misconfigured` beacon with a short scrubbed note, `limiter_store_unreachable: <reason>`, once a minute at most per client and form, never throws, and changes no response. `sendBeacon` accepts an optional `detail` on `misconfigured` beacons for the same note (DOM-19110).

## 0.6.0

### Minor Changes

- 6705e4c: `rejectionResponse(verified)`: a request that carries the DD Checks test headers and fails verification is now refused with a ready 403 (503 when the replay store is down) instead of being handled as a visitor's submission. The body holds machine codes only. A request with no test headers is untouched, and the `synthetic_rejected` beacon is still sent from the rejected result (DOM-487).

## 0.5.0

### Minor Changes

- 0d14cf8: `enquiryNotice`: the Resend tags and "real job?" link a form adds to its notice to the business, for DD Checks enquiry counts (DOM-18576).

## 0.4.0

### Minor Changes

- 90fdaa5: Adds `checksReplayGuard`, a replay guard that asks DD Checks whether a test run id has been seen, so a site needs no replay store of its own.

## 0.3.0

### Minor Changes

- c31349e: `fakeResend()`: a stand-in for Resend for a client's own pull request and deploy test runs, so they send no real email and use none of anyone's allowance. It answers `POST /emails` and `GET /emails/<id>` as Resend does and `GET /messages?runId=` as DD Checks' canary read does, refuses any address that is not a canary's, and can answer `daily_quota_exceeded` to test an allowance alert. Web Fetch only, so it runs in a Worker as well as in Node.

## 0.2.2

### Patch Changes

- e4db92a: The README examples, code comments and changelog entries no longer name clients. They describe the site instead, for example "a client electrician site". No runtime behaviour changes.

## 0.2.1

### Patch Changes

- 0dba997: Sites made with create-site deploy their preview to Cloudflare only. `scripts/gates/deploy-preview.mjs` no longer has a Vercel branch or looks for `.vercel/project.json`, `preview.host` in `site.programme.json` is `cloudflare` or null, the `host` answer prompt suggests `cloudflare`, and `docs/site-programme.md` and the README say so. A site that still sets `preview.host` to `vercel` now stops at Stage 06 with a message naming the host; remove the key or set it to `cloudflare`. The synthetic README and a craft comment no longer name Vercel; no behaviour changes in those two.

## 0.2.0

### Minor Changes

- 7c2f815: Security review (DD Checks C38). `verify` and `verifyRequest` refuse a body over `maxBodyBytes` (default 1 MiB) as a `shape` rejection before hashing, reading a streamed body only up to the cap. `upstashReplayGuard` times out after 2 s and so fails closed. `synthetic_rejected` beacons are throttled to one per client, form and reason a minute, so forged traffic cannot flood dd-checks. See `docs/synthetic-threat-model.md`.

## 0.1.0

### Minor Changes

- 7a03bb5: First release: the signed synthetic-submission protocol (DD Checks C7). `sign` and `verify` for the `X-DD-Synth` headers with published test vectors, a required replay guard, shape check, frozen `synthetic` context, canary recipient lock, `turnstileConfigCheck`, `sendBeacon` and `sendPurgeReceipt`, and a scrubber for Sentry events and logs. Web Crypto only.
