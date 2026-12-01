---
"@domandigital/briefing": minor
---

Fewer words, more pictures (founder, 1 December 2026). `RawInput.analytics.daily` takes visits day by day, and the built briefing carries it as `health.visits.daily` (days inside the period only, whole counts, nothing when every day is zero) so the email can draw a chart. New `WORD_CAPS` (headline 12, subhead 20, note 40), `CHANGE_LINE_WORDS` (20), `wordCount` and `overLength`: the build adds a `long-line` flag to the founder's preview for anything over its cap and never refuses a briefing for length. Everything else the builder makes is unchanged (DOM-17623).
