---
"@domandigital/briefing": minor
---

A day Cloudflare did not measure is a gap, not a zero. `DailyVisits.sessions` may be `null`; the build keeps such a day in `visits.daily` so the email can leave a gap there, and a series with no measured day above zero still draws no chart.
