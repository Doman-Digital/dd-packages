# @domandigital/journeys

Cookieless site measurement for client sites, as daily totals:

- page-to-page moves, from the same-site page the visitor came from
- how the visitor arrived (`google-profile`, `search`, `social`, `direct`, `other`) and the campaign tag
- form starts and sends (these are attempts; the form handlers count delivery)
- taps on call, WhatsApp, directions, book and email

Nothing is stored on the visitor's device and no identifier is created. The
browser posts to the site's own Worker, which adds one to a daily total in the
site's own D1 database. No row per event is written. A nightly job in
dd-netcup-config (`client-metrics/journeys.py`) reads each finished day and
files it as `<client>/analytics/journeys/<day>.json` in the client's capsule,
beside the visits series.

## Wiring a site

**1. Browser**, once per page load:

```ts
import { startJourneys } from "@domandigital/journeys/client";

startJourneys({ allowed: () => statsEnabled() }); // the site's Visit statistics switch
```

Taps are read from the link itself, so most sites need no markup. Two
attributes cover the rest:

| Attribute | Use |
|---|---|
| `data-journey-tap="book"` | a button or link the address does not give away (`none` leaves one out) |
| `data-journey-form="contact"` | a form to count, named as in `monitoring.forms[].name` |
| `data-journey-send="manual"` | the form posts with JavaScript: call `formSend(name)` when it does |

Pass `bookLinks` when the booking service is not in the default list.

**2. Worker**, on `/api/j`:

```ts
import { ENDPOINT } from "@domandigital/journeys";
import { handleJourney } from "@domandigital/journeys/worker";

if (pathname === ENDPOINT) return handleJourney(request, env.JOURNEYS, { hosts: ["www.example.co.uk"] });
```

`GET` on the same path must reach the handler too: it is how the day is read.

```jsonc
// wrangler.jsonc: a database of its own, never one the site already uses
"d1_databases": [{ "binding": "JOURNEYS", "database_name": "dd-journeys-<slug>", "database_id": "<from wrangler d1 create>" }]
```

Create it once with `wrangler d1 create dd-journeys-<slug>` on the client's
account. The first event makes the table, so there is no migration.

**3. Registry**: give the client `journeys: { since: <first live day> }` in
dd-repo-registry, so the nightly job reads it and goes red when it stops.

## Before it goes live: UK PECR

Reading the referrer and the switch counts as access to the device, so this
relies on the statistics exception (PECR Schedule A1 paragraph 5, in force
since 5 February 2026 under SI 2026/82). That needs all of:

- the counts are used only to improve the site, and are not shared except with
  whoever helps do that
- the site's privacy and cookie pages tell the visitor what is counted and why,
  before launch
- a simple, free way to object that they have not used: pass the switch as
  `allowed`. Global Privacy Control is also honoured
- adverts are left out: a paid arrival is `other` and its tag is dropped. Ad
  performance needs consent

What is kept, for the notice to say:

- daily totals in the site's database, with no row per visit
- Cloudflare's D1 keeps a recovery history (7 days on the Free plan, 30 on
  Paid) from which totals can be restored to an earlier minute
- if the Worker has observability on, Cloudflare logs each request, this path
  included, for 3 days (Free) or 7 (Paid)

Cloudflare receives the visitor's IP address to answer the request, so the
notice names Cloudflare as processor. This package stores no IP address, user
agent, cookie or query string. The notice is the client's statement as
controller, so the client agrees its wording.

## The cap and the shared allowance

On the Free plan D1 allows 100,000 rows written a day, and its documentation
speaks of the limit as the account's: once spent, queries fail until 00:00 UTC,
including those of the site's other databases (a booking system, say). One
counted event writes two rows. Counting stops at `dailyCap` (5,000 events a
day by default), so one site's counter writes at most 10,000 rows, and the
day's file says `capped`. The cap is kept in the database, so it holds across
Cloudflare's locations. Give an account hosting several sites a smaller cap.

## Reading a day

`GET /api/j?day=YYYY-MM-DD` answers a finished UTC day as
`{version, day, capped, rows}` to a request signed with Doman Digital's Ed25519
key: `Authorization: DD-Journeys t=<seconds>,sig=<base64>` over
`dd-journeys:1`, the host, the day and the time, one a line. The package holds
the public half, so a site needs no secret, and no token that could read the
account's other databases is needed. The private half is `JOURNEYS_READ_KEY` in
Doppler `dd-workers/prd`.

## Link tags

Every link we control carries `utm_source`, `utm_medium` and `utm_campaign`.
`tagLink(url, placement)` writes them and `tagProblems(url, placement)` says
what is wrong:

| Placement | Tags |
|---|---|
| `google-profile` | `google` / `organic` / `gbp_profile` |
| `instagram-bio` | `instagram` / `social` / `bio` |
| `facebook-bio` | `facebook` / `social` / `bio` |
| `qr` | `qr` / `offline` / the printed piece |
| `email` | the sender / `email` / which message |

## What it does not do

- It cannot follow one person across pages, so a form on a later page has no
  arrival source. `currentSource()` returns `null` there.
- A reload or back step is not counted again.
- Counts are attempts. Delivery and outcomes are counted by the form handlers.
- Anyone can post to a public endpoint with a forged header. The figures guide
  improvements; nothing is billed or paid from them. A flood can fill a day's
  cap, which the `capped` flag shows.

## Optional visit attribution

The separate `@domandigital/journeys/attribution` entry point is off on every
site by default. Importing it runs no tracking. The existing statistics switch
cannot grant permission to follow a visit.

Use only on a reviewed public site with separate, current visitor permission.
Set `privacy` from the site's register, `approved` from its attribution policy and `origin` from
trusted configuration. Give `publicPage` an explicit list of permitted public
paths. Keep private routes and sensitive sites out. This module has no network
client. The first-party Secure cookie is host-only and accompanies requests to
that host. Exclude cookie headers from logs, errors and onward requests. Its
random reference is pseudonymous. Keep it out of reporting.

1. Call `arrive(options)` after permission on each permitted page.
2. Read permission afresh through `consent`. Use `off`, `visit` or `return`.
   A visit ends after 30 minutes idle. Return measurement expires 30 days
   after the first page even when someone visits every day.
3. On withdrawal, downgrade or policy removal call `forgetAttribution()`
   immediately, including when removing the integration. A refusal before
   opt-in leaves the device untouched.
4. Use `currentAttribution(options)` at conversion. Keep the form working when
   this returns null. Never add a conversion because a browser claimed one.
5. On the server, supply `attributionTotals` with one entry per independently
   verified, deduplicated outcome for one client, period and outcome type.
   Supply null for an unknown source. Verify permission independently.
   First source, last known non-direct source and converting visit each sum
   to the outcome total. Assists can overlap. Never add those columns.
   Apply disclosure controls before publishing even aggregate results.
