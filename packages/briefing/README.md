# @domandigital/briefing

The editorial rules for a client briefing: the fortnightly email that tells a
client what needs them, what went live, how the site is doing and what is
next. One JSON input in, one briefing out, with the flags the founder sees
before it sends and the full log the client can open.

This package decides what a briefing says. It does not render HTML, send
email, fetch data or store anything. No dependencies; it runs in Cloudflare
Workers and Node 22.12+, and the tests run in both.

## Install

```sh
pnpm add @domandigital/briefing
```

## Use

```ts
import { buildBriefing, BriefingBuildError, BriefingLintError } from "@domandigital/briefing";

const { briefing, flags, log } = buildBriefing(input, config);
```

- `input` is the period's raw data: merged PRs with their "For the client"
  lines and PR bodies, did-log notes, uptime incidents, PageSpeed runs, Search
  Console and Analytics totals, and the outcomes ledger (`RawInput`).
- `config` is the client: names, the approvals waiting, the launch, URLs, and
  the hand-written `headline`, `subhead` and `note` (`ClientConfig`).
- `briefing` is everything the template renders, with `sections` in the order
  to render them.
- `flags` are for the founder's preview only: a tracking check, an unmatched
  approval, a proposed launch date, our own name in a client's search terms.
- `log` lists every entry and where it went, every supersession, and how each
  number was worked out.

The build throws `BriefingBuildError` when the headline or the note is empty
(they are written by a person, never generated) and `BriefingLintError` when
any client-readable string breaks the copy rules.

## Clients with missing sources

`RawInput` and `BuildResult` retain the complete-input contract. For a client
without an uptime monitor or Search Console, use `SparseRawInput` with those
fields omitted. `buildBriefing` then returns `SparseBuildResult`: each missing
metric stays absent from `briefing.health`, and `sections` omits health when
there are no usable metrics. An absent uptime source uses the neutral status
label "Your update" when there are no approvals, rather than "All good".

```ts
import { buildBriefing, type SparseRawInput } from "@domandigital/briefing";

const input: SparseRawInput = { period, entries };
const { briefing } = buildBriefing(input, config);
if (briefing.health.uptime) {
  renderUptime(briefing.health.uptime);
}
```

Renderers must check each optional health field before reading it. The sparse
result cannot be assigned to the legacy `Briefing` type. In particular,
dd-relay's complete-input adapter must gain those checks before accepting
sparse payloads. Keep its current package pin until that adapter is ready.
The hand-written headline, subhead and note must reflect the data available
for that client. Social data is outside this package's current model; it
creates no social block when no account data is supplied.

## The Maps grid picture

Each phrase of `RawInput.maps.latest` may carry `ranks`, the grid itself.

- **Layout:** rows run north to south and columns west to east, with the shop in the centre cell.
- **Cells:** a number is the Maps position at that spot, and null means outside the top 20.

When the grid is valid, it passes through to `health.maps.phrases[i].ranks` for the email to draw. To be valid, it must:

- be square and odd-sized;
- have one cell per planned spot;
- hold only whole positions from 1 to 20, or null;
- agree with the phrase's top-three count.

A grid that fails is left off with a `maps-left-out` flag, and the count still shows. Without `ranks`, the briefing is
unchanged.

## The monthly scorecard

`RawInput.scorecard` is optional. Without it, a briefing builds byte for byte as
before. With it, `briefing.scorecard` carries the reader's tiles unchanged and the
copy gate checks them.

- **Tiles.** Each tile has an `id` (a row of `briefing-tiles` in dd-repo-registry
  `measurement-fields.yaml`), a `label`, `value`, `previous` and `daysCovered`.
- **Status.** A tile is `measured` or `starting`. A starting tile has no number
  and says `startsWhen`.
- **Actions.** Each tile has `actions[]`, and each action is owned by `us`,
  `together` or `you`.
- **One ask.** At most one action is the ask: it names it with `ask` (kebab-case, such as `review-replies`), or carries the `button` the relay mints at render time.
- **Lead.** `lead` names the one to three big numbers, chosen by the owner's goal.

`tileTrend` gives `up`, `down` or `flat`. A move smaller than 10% of last month,
and never fewer than 3, is flat. It gives null when the comparison would be
unfair: the earlier figure is missing, or the two months cover different days.

Whole months differ in length. A tile can show both whole-month figures and carry
`matched`, the same two figures over the days both months have (`days` is the
shorter month). The arrow is judged on those. When the whole months moved the
other way, the move is level, so an arrow never contradicts the numbers beside it.

`tileArrow` is the arrow the email draws, on any move, as the signed-off mock
does. `tileTrend` decides whether a move is beyond the noise. A tile that
compares with last month must say `previousDaysCovered`.

`tileFalling` reads a position the right way round, because lower is better.

The copy gate fails a falling tile, or one the reader marked `weak`, when its
`actions[]` is empty. The fixture `src/__tests__/fixtures/scorecard/client-08-november.json`
is the signed-off November mock in this shape, with identities redacted.

## The rules

**Classify.** Each merged PR becomes *needs you*, *live*, *ready* or
*maintenance*. A line that asks the client something is needs you; a
`chore(deps)` or `fix(deps)` security bump is a live security change, worded
with the house sentence ("We applied a security update to the software your
site runs on.") rather than the author's line, unless a `## Briefing` block
gives a title or outcome; chore, ci, docs, test,
build and refactor titles are maintenance; "not live yet" and "switch over" are
ready. A PR with no client line counts as maintenance and is flagged.

**Override.** An author can be exact with a block in the PR body:

```md
## Briefing
kind: visible
supersedes: #44
title: Your site now runs on a faster setup
outcome: Since Wednesday 7 October, pages open quickly on phones.
image: https://briefings.example/client/home.png | The home page on a phone
```

`kind` is one of `visible`, `security`, `privacy`, `other`, `maintenance`,
`needs-you`, `ready`. An unknown kind, or an image without alt text, throws.

**Group.** The latest entry of a chain wins: one that names another in
`supersedes`, one that moves a date "from X to Y", all security updates in the
period, and two lines that say the same thing. The earlier ones go to the log.

**Rank.** At most three changes: visible first, then security, then privacy,
then everything else, latest first. The rest are counted in one line ("Plus 2
more changes and 14 maintenance tasks behind the scenes."). A feature image
goes above the first change only when that change is visible and has one.

**Approvals.** They come from the config, at most three, each with a SHA-256 of
the exact content being approved. Any approval sets the status to *attention*
and puts needs you straight after the headline. More than three are flagged to
go as their own email.

**Launch.** A proposed date shows "Awaiting your confirmation" and no
countdown. A confirmed date counts the days from the send date in London.

**Numbers.** Uptime is checks passed of checks made. Speed is the median of at
least five distinct PageSpeed runs (cached repeats share a fetch time and count
once); a change is reported only when it beats the measured spread and held
across two sends. Search under 100 impressions or 10 clicks is a sentence, not
numbers, and our own name never appears in top searches. Zero visits beside
real Google clicks holds the visits tile back and raises a tracking check.

**Maps.** `RawInput.maps` carries the latest Maps rank grid and the one before
it (`{ latest, previous? }`, DOM-19117). Each phrase reads "you show in Google's
top three on the map at 3 of 49 spots around your shop", with the change since
the earlier grid only when both grids have the same shape and measured the same
number of spots. Spots with no answer are left out of the count, a phrase with
none is left off, and a grid more than 45 days old at the send leaves the tile
out with a `maps-left-out` flag for the preview. A previous nought reads "none",
and a change of one spot (`MAPS_NOISE_SPOTS`) reads "about the same": two grids
run on the same day differed by that much.

Set `premises: false` on a `shop` grid when customers do not visit the business: the words then say "around you".

**Track record.** Off unless `trackRecordEnabled` is set, and then only with
`trackRecordMinMonths` full months of joined-up data (default 1). Measured
outcomes only: uptime checks, a speed band change, verified orders once sales
are live. Never a count of changes. The founder's ruling of 9 October 2026
allows one full month of a client's own measured data in a private report to
that client. Public or marketing claims still need a year of data.

**Copy gate.** Every client-readable string is checked for negative
reassurance ("no downtime", "nothing changes"), the banned list in
Doman-Digital `docs/DIRECTION.md` section 5, jargon (unless the client's config
allows the term), em dashes, "done", "fixed" or "complete", hours and rates,
status labels outside Live, Ready, Waiting for you, Next, Planned, and two
different dates for one event. The headline has to name a date, a decision or
a change, and has to point at any approvals waiting.

## Tests

```sh
pnpm test
```

One file per module. `fixtures/fortnight.json` is a real client fortnight with
the client's names, product and domain replaced; the unredacted copy is kept
off this public repository. To run the fixture tests on it as well:

```sh
BRIEFING_PRIVATE_FIXTURE=/path/to/fixture.json pnpm vitest run
```

`fixtures/all-clients/` covers all seven payloads from the 11 October 2026
cycle, retaining their metric values and entry counts. Identities, URLs,
queries, personal notes and approval content are redacted. Each expected hash
was built from that redacted fixture using the unchanged complete-input
builder. Tests also remove individual sources and all sources from each
fixture to verify section omission. Those variants describe unavailable
sources for testing; they do not claim that a source is missing in this cycle.
