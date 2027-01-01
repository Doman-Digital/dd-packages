# @domandigital/briefing

## 0.14.1

### Patch Changes

- 1b963a1: A change title no longer stops at a "?" inside a quotation, which left the quote unclosed.

## 0.14.0

### Minor Changes

- ac14d6e: A scorecard tile can be money: `unit: "pounds"`, with `refunded` shown apart and never taken off (card payments through Square).

## 0.13.0

### Minor Changes

- d3842b1: A scorecard tile can show whole months of different lengths: `matched` carries the figures for the days both months have, and the arrow is judged on those.

## 0.12.3

### Patch Changes

- 3787205: A change that is still to come ("When the new checkout goes live", "once this is released", "ready for launch") is held as ready, so a report never lists it as something we did.

## 0.12.2

### Patch Changes

- 8b5c3a5: A Maps grid can say `premises: false`, for a business its customers do not visit. The words then read "around you" instead of "around your shop".

## 0.12.1

### Patch Changes

- a649bce: Let the fixed visit page label "Terms, privacy and cookies" through the jargon rule, in visit breakdown labels only.

## 0.12.0

### Minor Changes

- d81e7b5: Carry verified Google Maps rivals in the full monthly report.

## 0.11.0

### Minor Changes

- 6885886: Carry visit sources, devices, pages and review counts by month in monthly scorecards.

## 0.10.1

### Patch Changes

- adfe0e0: Accept scorecard headlines that name a measured change, even when there are no website changes to report.

## 0.10.0

### Minor Changes

- 2f06822: Adds the monthly scorecard (Part of DOM-19274).
  
  `RawInput.scorecard` is optional and, when present, passes through to `briefing.scorecard`. A briefing without a scorecard
  builds exactly as before.
  
  Each tile has a value, last month's figure, the days each covers (`previousDaysCovered` is required whenever there is a
  previous figure), a `measured | starting` status with a starts-when line, and `actions[]` owned by `us | together | you`.
  An `us` action starts with the verb, because the label "We do" carries the "we". The one ask is named with `ask` (for
  example `review-replies`): a config never carries the link, which the relay mints at render time.
  
  `tileArrow` is the arrow the email draws, on any move. `tileTrend` and `tileFalling` decide whether a move is beyond the
  noise and so needs an action. Neither gives a result when the months cover different days.
  
  Each Maps phrase may carry `ranks`, the grid itself: rows north to south, the shop in the centre, a position from 1 to 20
  or null outside the top 20. A valid grid passes through to `health.maps.phrases[i].ranks` for the email to draw. One that
  is not square and odd-sized, has the wrong number of cells, or disagrees with the top-three count is left off with a flag.
  
  The copy gate checks every tile sentence. It fails a falling or weak tile with no actions, more than one ask, or a lead
  that is not one to three of the tiles.

## 0.9.0

### Minor Changes

- 1e85cb0: A Maps tile from the monthly Maps rank grid (DOM-19117). `RawInput.maps` takes `{ latest, previous? }`, each a `MapsGrid` (`date`, `kind` "shop" or "towns", `points`, `towns`, and per phrase the spots that answered and how many put the client in Google's top three on the map). The build writes `health.maps`: one line per phrase, the phrase in single quotes, with the change since the earlier grid when the two measured the same thing (a change of one spot, `MAPS_NOISE_SPOTS`, reads "about the same"), a small print line and one line on what helps. Unanswered spots are never counted as misses, a phrase with none is left off, a grid over 45 days old at the send is left out, and each of those raises the new `maps-left-out` flag on the preview. `GLOSSARY.maps` is new, and the copy gate now refuses the supplier's name and "map pack" in client copy. A briefing without `maps` builds exactly as before.

## 0.8.1

### Patch Changes

- 635175e: The uptime tile names the real check interval of the monitor. The meaning line reads "Every minute we open your site..." or "Every 5 minutes we open your site...", and the small print says "Checked every minute" rather than "every 1 minutes". New exports `uptimeMeaning` and `everyInterval`; `GLOSSARY.uptime.meaning` is now true at any interval.

## 0.8.0

### Minor Changes

- a8d8274: A day Cloudflare did not measure is a gap, not a zero. `DailyVisits.sessions` may be `null`; the build keeps such a day in `visits.daily` so the email can leave a gap there, and a series with no measured day above zero still draws no chart.

## 0.7.0

### Minor Changes

- fda91bf: A Google Analytics figure is never shown as visits (founder, 1 December 2026, DOM-19056). `RawInput.analytics.source` says where the figure was counted ("cloudflare-web-analytics", or "ga4"; absent means Cloudflare, as every sender so far). The build holds back the visits tile and chart for a "ga4" figure and adds the new `visits-source` flag to the founder's preview. `visitsSummary` takes the source as its fifth argument. The `tracking-check` flag no longer says Google Analytics, and `DailyVisits` is documented as Cloudflare Web Analytics visits.

## 0.6.0

### Minor Changes

- fc2c4f9: Fewer words, more pictures (founder, 1 December 2026). `RawInput.analytics.daily` takes visits day by day, and the built briefing carries it as `health.visits.daily` (days inside the period only, whole counts, nothing when every day is zero) so the email can draw a chart. New `WORD_CAPS` (headline 12, subhead 20, note 40), `CHANGE_LINE_WORDS` (20), `wordCount` and `overLength`: the build adds a `long-line` flag to the founder's preview for anything over its cap and never refuses a briefing for length. Everything else the builder makes is unchanged (DOM-17623).

## 0.5.0

### Minor Changes

- 3378882: Add the `WorkEvent` and `WorkEventSource` types, the shape of one row in the relay's client work log (`work_event`), beside `RawEntry`. Types only: the build does not change.

## 0.4.0

### Minor Changes

- 82cbf0e: The copy gate now flags vulnerabilities, analytics, cookies, privacy page and page views in client copy, with a suggested plain replacement in each finding. A client config can still allow a term that client uses (DOM-1009).

## 0.3.0

### Minor Changes

- 000edcf: Every health tile now explains itself. Adds a glossary (`GLOSSARY`, `speedWords`, `uptimeHeadline`, `searchSentence`) and new fields on the built briefing: `uptime.headline` and `uptime.meaning`, `speed.headline` and `speed.meaning`, and `search.line` and `search.meaning` when there are numbers. The copy gate now reads them, and flags the bare words "availability", "uptime" and "impressions" in client copy unless a client config allows them (DOM-1009).

## 0.2.0

### Minor Changes

- 6fac93b: Accept typed sparse inputs for clients without uptime or search data. Omit
  unavailable health metrics and empty health sections, use a neutral status
  label without uptime data, and retain the complete-input result contract.

## 0.1.1

### Patch Changes

- 871b3fc: A dependency security bump with no `## Briefing` block now uses the house sentence instead of the author's line, so wording such as "the framework the site runs on" no longer fails the jargon lint.

## 0.1.0

### Minor Changes

- d374680: First release: the editorial rules for a client briefing. `buildBriefing(input, config)` classifies a period's merged PRs (with a per-PR `## Briefing` override block), keeps the latest of each superseded or duplicate entry, ranks at most three changes, puts approvals first, works out uptime, speed, search and visits without overstating them, gates the track record behind `trackRecordEnabled`, and fails the build on an empty headline or note and on any copy-gate finding. Returns the briefing, the founder's flags and the full log.
