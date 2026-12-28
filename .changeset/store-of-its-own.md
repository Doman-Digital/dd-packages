---
"@domandigital/guard-store": minor
---

`tries` asks again for `read`, `write` and `remove` when no answer comes in time. The README shows how to keep the store in a small Worker of its own, bound with `script_name`, so that the first use of a name no longer loads a whole app (DOM-19622).
