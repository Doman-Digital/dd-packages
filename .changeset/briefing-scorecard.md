---
"@domandigital/briefing": minor
---

Adds the monthly scorecard (Part of DOM-19274). `RawInput.scorecard` is optional and, when present, passes through to
`briefing.scorecard`: tiles with a value, last month's figure and the days covered, a `measured | starting` status with a
starts-when line, and `actions[]` owned by `us | together | you`. The copy gate checks every tile sentence and fails a
falling or weak tile with no actions, more than one ask, or a lead that is not one to three of the tiles. `tileTrend` and
`tileFalling` say which way a tile moved, with no arrow when the months cover different days. A briefing without a
scorecard builds exactly as before.
