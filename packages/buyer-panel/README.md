# @domandigital/buyer-panel

A panel of AI buyers who browse a site the way a prospective client would, and a separate model that reads what
happened. It finds places where a site is hard to understand, navigate or trust. **It is a defect-finding layer,
never validation:** it cannot show that real owners trust a site or would pay for it, and a run with no findings
means nothing was found. Human sessions decide releases; this runs before them so they spend their time on what is
left. Decided on DOM-642.

Private: it runs from the ops box, not from npm.

## What a run does

For each profile × device × variant (5 × 2 × 2 = 20 sessions in the DD redesign panel):

1. **First impression from the fold.** The buyer sees one screenshot, the 390-wide phone fold of the start page,
   before any scrolling or task, and answers "In your own words, what does this company do?".
2. **The task.** The buyer gets its task and browses in Playwright (1440 desktop or a 390 iPhone) with five tools:
   click by visible text, scroll, back, type, and `note_problem`. Each action returns a screenshot and the text on
   screen: headings, links, buttons, fields and every other visible line, including text in plain divs and spans (the
   price and duration beside a treatment link). Div and span lines are not de-duplicated, so two rows with one price stay two rows.
   The step budget (25) caps it, because simulated users underestimate effort and frustration; a person
   gives up sooner than a model does.
3. **Evidence.** `note_problem` outlines the element the buyer names and screenshots it. A problem whose element
   cannot be found on the page carries no evidence.
4. **Grading, by a different call.** The evaluator alone gets the journey map's expected answers, the brand facts
   and the known preview-only states, and reads every trace. It records the measures (first impression, Build vs
   Run comprehension, navigation, pricing clarity and invented assumptions, trust, conversion, mobile) and files
   findings. A finding stands only with a screen reference and the exact text of an element on that screen; the
   code checks this and drops the rest. Preview-only states are filed as expected, the buyer's own mistakes as not
   a defect.
5. **Reproduction.** Findings are clustered by underlying defect. A cluster **reproduces** when both runs (both
   variants) of one profile show it, or when two or more profiles do. Only those become Linear issues; the rest stay
   in the report as seen once.

The buyer is a plain API call with a system prompt holding the persona and nothing else: never a Claude Code
session in a repo, which would load the project's own documentation before reading a page.

## Read-only by construction

The panel's browser cannot write to the site it browses (`src/guard.ts`). Every request that is not a GET or HEAD,
every beacon, every WebSocket and every request to a payment host (Stripe, PayPal, Klarna and others, even a GET) is
aborted before it leaves the machine, and every form submission is stopped in the page. Each attempt is kept in
`session.json` (`blocked`, `blockedTotal`) and summarised in the report's "Write guard" section. The buyer is told, after
an action that tripped the guard, that the panel did not send and that this is not a fault in the site; the evaluator
is told the same. The cost: buyers never see a post-submit state (a thank-you screen, a checkout), so a panel for a
live site should list "forms do not send in this run" in `knownStates`. There is no switch to turn the guard off, and
staging is no exception: a staging copy can still mail a real inbox or reach a real third party, so the panel treats
every target the same. A test that a write reaching the server fails the build is in `src/__tests__/guard.test.ts`,
and the Browser workflow requires it to have run by name. The panel that first sent a real enquiry form, the
19 November 2026 run on the DD staging copy, started 16 seconds before the guard merged (DOM-18300).

## Running it

On the ops box, from this folder after `pnpm install && pnpm run build`, under the panel's Doppler config (see
dd-repo-registry `docs/buyer-panel.md`):

```sh
doppler run -p <project> -c <config> -- node dist/cli.js run panels/dd-live-build.json --version auto
```

A prototype that is not on the web can be served on this machine: `target.origin` may be `http://127.0.0.1:<port>` or
`http://localhost:<port>`. Anywhere else the origin must be https.

`--version auto` reads the version the Worker serves (`target.worker` in the panel) and checks it again at the
end; a deploy during the run is recorded in the report. Otherwise `--version` takes the Worker version id, or any
value that starts with at least 8 hex characters: for a target that is not a Worker (a live site on another host),
a date such as `20261014` works and keys the run as `20261014-<minute>`. Narrow a run with `--only clinic,salon`,
`--device phone`, `--variant a`. Re-grade an existing run with `evaluate`, and compare two runs with `diff`:

```sh
doppler run -p <project> -c <config> -- node dist/cli.js evaluate panels/dd-live-build.json <run-id>
doppler run -p <project> -c <config> -- node dist/cli.js diff panels/dd-live-build.json <earlier-run-id> <later-run-id>
```

`evaluate` grades with the panel's current evaluator, so changing the evaluator and re-running `evaluate` re-grades
a run without browsing again. The report says which model graded it: `meta.evaluator` is the one used, and
`meta.firstEvaluator` (with `gradedAt`) records the one that graded first when they differ.

`diff` asks the evaluator to pair clusters of the two runs and accepts a pair only when it is one to one and the
model gave it high or medium confidence, with a one-line reason. A key paired twice keeps its most confident pair;
a tie keeps neither. Pairs it did not accept are listed under "Matches not accepted" with why, and their clusters
count as gone and new. Clusters are keyed per run, so a diff between runs graded by different evaluators matches
two different sets of wording; re-grade both with the same evaluator first.

### What a run costs

Every model call is priced from the table in `src/pricing.ts` (USD per million tokens, input, output, cache read,
cache write, with the date the prices were checked at the top). Update the table there when a price changes; a model
with no entry is refused when the panel file is loaded, so the cap below never runs blind. The report's cost record
shows each side's calls, tokens (billed input, cache reads, cache writes, output), estimated dollars, and for Workers
AI its neurons.

- **Prompt caching (Claude).** Buyer calls carry cache checkpoints on the system prompt, on the end of the
  conversation and just before the oldest screenshot still in full, so each step re-reads its history from cache at a
  tenth of the input price. Haiku 4.5 caches only from 4,096 tokens, so the first steps run uncached. The buyer prunes
  old screenshots in strides (up to five screens in full, then back to two) so the cache holds between prunes. On
  the same four salon-site sessions this cut input cost by about 40%. The evaluator's long system prompt (journey map and
  brand facts) is cached too, shared by every session graded in the run.
- **`--max-usd <n>` (default 3).** Spend is estimated live from token usage. Past the cap no new session starts,
  running sessions end cleanly (`endReason: capped`), grading stops starting new sessions, and the report names the
  sessions it cut, did not start, or left ungraded. On `evaluate` the cap covers the grading only. A full 20-session
  DD redesign panel (Haiku buyers, Sonnet evaluator) costs about $5, so it needs `--max-usd 5` or more; the default
  suits a narrowed panel (`--only`, `--device`, `--variant`) and stops a full one part-way, with the report saying so.
- **The evaluator is Sonnet.** A panel that names no evaluator is graded by Sonnet 4.6, and so is the DD redesign
  panel. A panel whose evaluator is an Opus model is refused when it loads, on `run` and `evaluate`, unless the
  command passes `--allow-opus`; the report then says "Opus allowed with --allow-opus" beside the evaluator. Opus
  grading cost about $13 of one month's Bedrock spend (DOM-1642).
- **Kill switch.** An AWS budget denies Bedrock to the panel's IAM user when the month's Bedrock spend passes its
  limit (name and limit in dd-repo-registry `docs/buyer-panel.md`). If Bedrock calls suddenly return AccessDenied, it
  has fired: stop and ask, do not work around it. The `--max-usd` cap is the per-run guard.

### Providers

Each variant and the evaluator takes a `provider`:

| provider | models | credentials |
| --- | --- | --- |
| `bedrock` (default) | Claude, through Bedrock's Anthropic SDK | `AWS_*`, `AWS_BEDROCK_REGION` |
| `anthropic` | Claude, first-party API | `ANTHROPIC_API_KEY` |
| `bedrock-converse` | any other Bedrock model, through the Converse API (tested: Qwen3-VL 235B, Kimi K2.5) | `AWS_*` |
| `workers-ai` | Cloudflare Workers AI (tested: Llama 4 Scout, Mistral Small 3.1) | `CLOUDFLARE_AI_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` |

The panel works in Anthropic's message shape everywhere. `src/providers/` translates a request out and the reply back
for the two non-Claude providers (images, tool calls and results, usage), so `buyer.ts` and `evaluate.ts` are the same
whichever model runs. Notes from the adapters: screenshots are moved out of tool results into the same turn (not every
vision model accepts them inside one); a model's second parallel tool call is dropped (the buyer answers one);
Workers AI is always asked for `tool_choice: required`, because Llama 4 Scout otherwise writes a call as prose, which
leaves its one-line thought before an action empty; Mistral Small 3.1 needs a one-line assistant turn between a tool
result and the next user turn. Neither non-Claude provider caches prompts. Cheaper models are not a free swap: see the
bake-off report before changing a panel's models.

### Credentials

From the environment, never from flags: the model provider's keys (table above) and the two Access service-token
variables the panel names in `target.access`. Which Doppler config holds them, which IAM user and Access policy they
belong to, and when the token expires are recorded in dd-repo-registry `docs/buyer-panel.md` (private), not in this public repo (DOM-1643).

### Access modes

`target.access.mode` says how the service token gets the browser past Cloudflare Access:

- **`cookie` (the default).** One request outside the browser trades the token for Access's session cookie, and the
  browser only ever holds the cookie. This needs an Access organisation that gives service tokens a cookie.
- **`headers`.** For an organisation that gives them none. The token goes on every request to `target.access.origins`
  (the target origin when the list is absent) and to no other origin. A site whose booking lives on another host lists
  both; a local copy of a site, which needs no token, lists only the booking host. A sign-in provider that bounces the browser away and back goes in `followHosts`, as a host or a `.suffix`:
  its redirects are followed one hop at a time so the hop back keeps the token, and it never receives the token.
  Sessions keep no `trace.zip` in this mode, because a trace records request headers; `run.json` says so under
  `traces`. `src/__tests__/access.test.ts` checks, with two local servers, that the token never reaches another
  origin.

```json
"access": {
  "idEnv": "ACCESS_CLIENT_ID", "secretEnv": "ACCESS_CLIENT_SECRET", "mode": "headers",
  "origins": ["https://preview.example.com", "https://book.example.com"], "followHosts": [".signin.example"]
}
```

## Where runs go

The client capsule is the cloud home for runs: the panel's `archive` is `storage:capsule` (the default in
`panels/dd-live-build.json`). The package does not know the bucket or the folders. It asks `dd-storage` (claude-kit's
resolver) for `local.capsule_dir`, the capsule's local working copy, and writes each run to
`<capsule>/<client>/panel/runs/<runId>/`, with `runId` = the first eight characters of the version and the minute.
Each run holds `run.json`, `report.md`, `report.json` and one folder per session (`session.json` with every step,
thought, screen text and problem; the screenshots; `grade.json`; `trace.zip` for `npx playwright show-trace`).
`<client>/index.json` lists the runs under `panel`, keyed by version, so the next version diffs against this one.

When a run finishes it is published with `dd-storage publish <client>`. If `dd-storage` is not on PATH the run fails
before any session starts. If the cloud cannot be reached (`dd-storage` exits 3, for example with no R2 token), the
run stays in the working copy and the package prints a `NOTICE` on stderr and writes "Local only" at the foot of
`report.md`; `dd-capsule-push` then carries it to R2. `run.json` records the outcome under `storage`. Pass
`--no-publish` to keep a run local on purpose.

A panel's `archive` may also be a folder path, as an offline working copy (`~` and relative paths resolve as usual).
Such a run is reported as local only and `dd-storage` is never called.

## A panel file

`panels/dd-live-build.json` is DD's own panel, on the staging copy of the live build (the retired preview panel,
`dd-redesign.json`, graded against a map that no longer exists and was removed in DOM-18300). A panel names the target, the archive, the step budget, the
devices, two or more variants (model and temperature: real variation, so a finding has to survive it), the
evaluator, the profiles (persona and task, in the buyer's own terms, with none of the business's facts) and the
grading material. Relative paths resolve against the panel file; `~` is the home folder.

The grading files are named so the panel works on any machine. A journey map lives in the client's capsule folder
and is named as `storage:capsule/<client>/panel/inputs/<file>`, resolved at run time in the working copy `dd-storage`
names; the brand facts are named in the repo's own checkout (`~/GitHub/<repo>/...`). A path inside a git worktree is
refused, because worktrees are removed when their session ends. At the start of a run, before any buyer session is
paid for, the panel checks that the map is a file with something in it and that the brand facts hold every section in
`include`, and stops with the reason if not (`checkGrading`, tested in `src/__tests__/panels.test.ts` with each panel
file in `panels/`).

A test plan that names its own phone size sets `"phoneViewport": { "width": 375, "height": 667 }`; without it the
phone is the 390-wide iPhone. A model that rejects sampling (Claude Opus 4.7 on, Sonnet 5.x, Haiku 5.5, Fable) gets
no temperature: leave it out of the variants and the evaluator, and the panel refuses a file that names one. Such a
model always thinks, so each buyer step gets room for it (`max_tokens` 16000, billed only as used).

## The trap it is built around

A model recognises a design pattern from thousands of sites; a real owner may not. Simulated users are patient and
literal and underrate effort. Hence the step budget, the fold-only first impression, the evidence rule, grading by a
separate model with the reference material the buyer never sees, and the rule that only reproducing findings are
filed.
