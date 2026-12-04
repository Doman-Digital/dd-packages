---
"@domandigital/briefing": minor
---

Adds the monthly scorecard (Part of DOM-19274).

`RawInput.scorecard` is optional and, when present, passes through to `briefing.scorecard`. A briefing without a scorecard
builds exactly as before.

Each tile has a value, last month's figure, the days each covers (`previousDaysCovered` is required whenever there is a
previous figure), a `measured | starting` status with a starts-when line, and `actions[]` owned by `us | together | you`.
An `us` action starts with the verb, because the label "We do" carries the "we".

`tileArrow` is the arrow the email draws, on any move. `tileTrend` and `tileFalling` decide whether a move is beyond the
noise and so needs an action. Neither gives a result when the months cover different days.

The copy gate checks every tile sentence. It fails a falling or weak tile with no actions, more than one ask, or a lead
that is not one to three of the tiles.
