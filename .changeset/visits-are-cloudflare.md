---
"@domandigital/briefing": minor
---

A Google Analytics figure is never shown as visits (founder, 1 December 2026, DOM-19056). `RawInput.analytics.source` says where the figure was counted ("cloudflare-web-analytics", or "ga4"; absent means Cloudflare, as every sender so far). The build holds back the visits tile and chart for a "ga4" figure and adds the new `visits-source` flag to the founder's preview. `visitsSummary` takes the source as its fifth argument. The `tracking-check` flag no longer says Google Analytics, and `DailyVisits` is documented as Cloudflare Web Analytics visits.
