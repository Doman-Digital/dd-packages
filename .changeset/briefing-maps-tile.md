---
"@domandigital/briefing": minor
---

A Maps tile from the monthly Maps rank grid (DOM-19117). `RawInput.maps` takes `{ latest, previous? }`, each a `MapsGrid` (`date`, `kind` "shop" or "towns", `points`, `towns`, and per phrase the spots that answered and how many put the client in Google's top three on the map). The build writes `health.maps`: one line per phrase, the phrase in single quotes, with the change since the earlier grid when the two measured the same thing (a change of one spot, `MAPS_NOISE_SPOTS`, reads "about the same"), a small print line and one line on what helps. Unanswered spots are never counted as misses, a phrase with none is left off, a grid over 45 days old at the send is left out, and each of those raises the new `maps-left-out` flag on the preview. `GLOSSARY.maps` is new, and the copy gate now refuses the supplier's name and "map pack" in client copy. A briefing without `maps` builds exactly as before.
