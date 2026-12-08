---
"@domandigital/synthetic": minor
---

`reportLimiterUnreachable(reporter, { form, error })`: a form handler calls it when its rate-limit store throws or cannot be reached. It sends the existing `misconfigured` beacon with a short scrubbed note, `limiter_store_unreachable: <reason>`, once a minute at most per client and form, never throws, and changes no response. `sendBeacon` accepts an optional `detail` on `misconfigured` beacons for the same note (DOM-19110).
