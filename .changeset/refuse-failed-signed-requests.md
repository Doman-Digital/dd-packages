---
"@domandigital/synthetic": minor
---

`rejectionResponse(verified)`: a request that carries the DD Checks test headers and fails verification is now refused with a ready 403 (503 when the replay store is down) instead of being handled as a visitor's submission. The body holds machine codes only. A request with no test headers is untouched, and the `synthetic_rejected` beacon is still sent from the rejected result (DOM-487).
