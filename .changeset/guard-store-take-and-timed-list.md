---
"@domandigital/guard-store": minor
---

Adds `writeIfAbsent`, `take` (read and forget in one step) and `timedList`, a small queue whose members each have a time and end by themselves. Existing calls behave as before. A store kept in a Worker of its own must be deployed on this version before a site calls the new methods (DOM-19622).
