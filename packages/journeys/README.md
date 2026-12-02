# @domandigital/journeys

Cookieless site measurement for client sites, as daily totals:

- page-to-page moves, from the same-site page the visitor came from
- how the visitor arrived (`google-profile`, `search`, `social`, `direct`, `other`) and the campaign tag
- form starts and sends (these are attempts; the form handlers count delivery)
- taps on call, WhatsApp, directions, book and email

Nothing is stored on the visitor's device and no identifier is created. The
browser posts to the site's own Worker, which writes one Workers Analytics
Engine data point per event. A nightly job in dd-netcup-config
(`client-metrics/journeys.py`) adds them up into
`<client>/analytics/journeys/<day>.json` in the client's capsule, beside the
visits series.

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

if (pathname === ENDPOINT) return handleJourney(request, env.JOURNEYS, { site: "<registry slug>", hosts: ["www.example.co.uk"] });
```

```jsonc
// wrangler.jsonc
"analytics_engine_datasets": [{ "binding": "JOURNEYS", "dataset": "dd_journeys" }]
```

Before the first deploy, check the account can use Analytics Engine: a
`SHOW TABLES` query to its SQL API should answer 200. An account that answers
403 may need Analytics Engine switched on in the dashboard first.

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

Cloudflare keeps the individual rows for three months; we keep daily totals.
Cloudflare receives the visitor's IP address to answer the request, so the
notice names Cloudflare as processor. This package writes no IP address, user
agent, cookie or query string.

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
  improvements; nothing is billed or paid from them.
