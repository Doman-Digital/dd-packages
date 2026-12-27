---
"@domandigital/guard-store": minor
---

`@domandigital/guard-store/worker` is a Worker that holds the store and nothing else, for a site to bind with `script_name`: the first use of a name no longer loads a whole app. `tries` asks again for `read`, `write` and `remove` when no answer comes in time (DOM-19622).
