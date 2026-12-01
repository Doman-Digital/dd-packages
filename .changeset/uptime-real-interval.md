---
"@domandigital/briefing": patch
---

The uptime tile names the real check interval of the monitor. The meaning line reads "Every minute we open your site..." or "Every 5 minutes we open your site...", and the small print says "Checked every minute" rather than "every 1 minutes". New exports `uptimeMeaning` and `everyInterval`; `GLOSSARY.uptime.meaning` is now true at any interval.
