/**
 * The Client Briefing data model. The output types (`Briefing` and what it
 * holds) are the brief of 8 October 2026, Step 2, with field names kept. The
 * input types (`RawInput`, `ClientConfig`) are what the box posts and what is
 * written by hand per client.
 */

// ---------------------------------------------------------------- output

export type Status = "ok" | "attention" | "issue";

/** Where a raw entry goes. Every entry lands in exactly one. */
export type Bucket = "needs-you" | "live" | "ready" | "maintenance";

/**
 * Client impact, used for ranking: visible to their customers, then security,
 * then privacy, then everything else. The brief's union plus `other`, which is
 * "everything else" given a name.
 */
export type ChangeKind = "visible" | "security" | "privacy" | "other" | "maintenance";

export type Action = { label: string; url: string };

export type Approval = {
  id: string;
  /** SHA-256 of the exact content being approved. A changed hash asks again. */
  version: string;
  title: string;
  why: string;
  /** Opens the review page. Never records a decision. */
  review: Action;
  secondary?: Action;
};

export type MilestoneStatus = "ready" | "waiting" | "next" | "planned";
export type Milestone = { label: string; status: MilestoneStatus };

export type Launch = {
  date: string;
  /** The countdown renders only when "confirmed". */
  state: "proposed" | "confirmed";
  milestones: Milestone[];
  /** "Wednesday 13 January". */
  dateLong: string;
  /** Days from the send date (Europe/London) to the launch. Confirmed only. */
  daysLeft?: number;
  /** "Awaiting your confirmation" while proposed. */
  pill?: string;
  /** "The countdown starts once you confirm." while proposed. */
  line?: string;
};

export type Change = {
  id: string;
  title: string;
  outcome: string;
  kind: ChangeKind;
  supersedes?: string[];
  /** Only ever on a visible change. */
  image?: { url: string; alt: string };
};

export type Uptime = {
  passed: number;
  total: number;
  failed: number;
  failures: { startedAt: string; minutes: number }[];
  intervalMinutes: number;
  /** "Every check passed" or "2 checks failed". */
  summary: string;
  /** The answer in words: "Every check found your site working". */
  headline: string;
  /** What is being counted, from the glossary. */
  meaning: string;
  /** Small print naming how the count was made. */
  smallPrint: string;
};

export type Speed = {
  median: number;
  runs: number;
  spread: number;
  band: "fast" | "middle" | "slow";
  /** "Fast. 90 and above is the top band." */
  bandLine: string;
  /** The answer in a word: "Fast", "Middling" or "Slow". */
  headline: string;
  /** What the word means for a visitor, then what is being measured, from the glossary. */
  meaning: string;
  /** "Middle result of 5 phone tests on 8 October." */
  smallPrint: string;
  /** Present only when the move beats the site's spread and held for two sends. */
  change?: { from: number; to: number; direction: "up" | "down" };
};

export type Search =
  | { state: "low-data"; title: string; sentence: string }
  | { state: "numbers"; clicks: number; impressions: number; topQueries: string[]; line: string; meaning: string };

/**
 * One day of visits, from Cloudflare Web Analytics, which counts every page load whatever the visitor chose on a consent
 * banner. `date` is YYYY-MM-DD. (The field is still called `sessions`; it has never been a Google Analytics session count
 * since the founder's ruling of 1 December 2026, DOM-19056.) `sessions` is null on a day Cloudflare did not measure (no
 * page load of the client's public hosts): a gap in the series, never a zero.
 */
export type DailyVisits = { date: string; sessions: number | null };

/** Where a visits figure was counted. Only Cloudflare Web Analytics is shown to a client as visits. */
export type VisitsSource = "cloudflare-web-analytics" | "ga4";

/** `daily` is present when the box sent a day-by-day series; the email draws it as a chart. */
export type Visits = { sessions: number; daily?: DailyVisits[] };

/**
 * One Maps rank grid as the monthly Business Profile audit ran it (dd-agent-kit maps-grid.mjs, DOM-19117): where the
 * client's Google profile shows in a live Google Maps search made from a square of spots. `kind` "shop" is one square
 * around a shop that shows its address (7 by 7 by default); "towns" is a small square around each town a business that
 * travels to its customers serves (3 by 3 each). `points` is the spots planned per phrase. `answered` counts the spots
 * where the search came back; a spot with no answer is left out and never counted as a miss.
 */
export type MapsGrid = {
  /** YYYY-MM-DD, the day the grid was run. */
  date: string;
  kind: "shop" | "towns";
  points: number;
  /** For kind "towns": the towns, in the client's words. */
  towns?: string[];
  /** For kind "shop": false when customers do not visit the business, so the words say "around you". Absent means they do. */
  premises?: boolean;
  phrases: { phrase: string; answered: number; top3: number; ranks?: MapsRanks; rivals?: MapsRival[] }[];
};

/**
 * The grid itself, for the picture (DOM-19274): rows north to south, columns west to east, the shop in the centre cell.
 * A number is the Maps position at that spot; null is outside the top 20. Square and odd-sized, one cell per spot.
 */
export type MapsRanks = (number | null)[][];

/** A public Google Maps listing ahead of the client at more of the same measured spots. */
export type MapsRival = { name: string; rating: number; reviews: number; top3: number };

/** `previous` is the newest earlier grid, when there is one; the build compares only like with like. */
export type MapsInput = { latest: MapsGrid; previous?: MapsGrid };

/** One phrase on the Maps tile. `was` is present only when the earlier grid can be compared fairly. */
export type MapsPhrase = {
  phrase: string;
  top3: number;
  spots: number;
  was?: number;
  line: string;
  /** Present only when the input carried a valid grid for this phrase (mapsRanksProblem); the email draws it. */
  ranks?: MapsRanks;
  rivals?: MapsRival[];
};

export type Maps = {
  date: string;
  kind: "shop" | "towns";
  phrases: MapsPhrase[];
  /** What the tile counts, from the glossary. */
  meaning: string;
  /** "Searched from 49 spots around your shop on 1 December." */
  smallPrint: string;
  /** One sentence on what helps a business show higher on the map. */
  helps: string;
};

/**
 * Who carries out a next step on a scorecard tile (founder rule, 2 December 2026: every weak result says what happens next).
 * "us": what we will do. "together": what we will help the client with. "you": what we advise the client to do.
 */
export type ScorecardOwner = "us" | "together" | "you";

/** One next step, drawn from the client's own evidence, never stock advice. */
export type ScorecardAction = {
  owner: ScorecardOwner;
  /**
   * One sentence the client reads after the owner's label ("We do", "Together", "You"). For "us" it starts with the verb,
   * because the label carries the "we": "Find out why directions and taps fell, then report back."
   */
  text: string;
  /**
   * The briefing's one ask, by name (for example "review-replies"). A config never carries the link: the relay mints the
   * signed approval link at render time (coordinator ruling, 4 December 2026). At most one action in a scorecard is an ask.
   */
  ask?: string;
  /** The ask's button once the relay has minted its link. Counts as the ask, like `ask`. */
  button?: Action;
};

/** "measured": the figure is read. "starting": the reader is not live yet, and the tile shows `startsWhen` instead of a number. */
export type ScorecardTileStatus = "measured" | "starting";

/**
 * One tile of the monthly scorecard (the briefing standard, DOM-19095, signed off 4 December 2026). `id` is a row of the tile
 * catalogue, `briefing-tiles` in dd-repo-registry measurement-fields.yaml, which holds the owner question, source, unit and
 * which clients the tile is for. The reader fills the figures; the render draws them.
 */
export type ScorecardTile = {
  /** The catalogue row, kebab-case, for example "gbp-directions". */
  id: string;
  /** What the client reads next to the number, 5 words or so: "asked Google for directions". */
  label: string;
  status: ScorecardTileStatus;
  /** This month's figure. Null while the tile is starting. */
  value: number | null;
  /**
   * The month before's figure: the same days of it, or the whole month when `matched` carries the fair comparison. Null when
   * there is no fair comparison: never a zero.
   */
  previous: number | null;
  /** How many days `value` covers, for example 28 for 1 to 28 November. Null while starting. */
  daysCovered: number | null;
  /**
   * How many days `previous` covers. Required whenever `previous` is set. A different count means no comparison, so no arrow,
   * unless `matched` carries the figures for the days both months have.
   */
  previousDaysCovered?: number | null;
  /**
   * Whole months of different lengths (the founder's calendar, 23 December 2026): `value` and `previous` are whole-month figures,
   * and these are the same two figures over the first `days` days of each, the days both months have. The arrow is judged on them.
   */
  matched?: { value: number; previous: number; days: number };
  /** Which way is good. Default "higher"; a position on Google is better lower. */
  better?: "higher" | "lower";
  /** "pounds" is money in pounds, pence as decimals (2193.2 is £2,193.20). */
  unit?: "count" | "percent" | "score" | "position" | "pounds";
  /** Money given back in the same days, in pounds: shown beside the figure and never taken off it. Pounds tiles only. */
  refunded?: number;
  /** One plain sentence on what the number means for the client. */
  line?: string;
  /** Required while starting: what has to happen before the number shows, in the client's words. */
  startsWhen?: string;
  /** Why the reader judged a result poor although it did not fall (169 reviews waiting for a reply). For the founder's preview. */
  weak?: string;
  /** What happens next. Lint fails a falling or weak tile with none. */
  actions: ScorecardAction[];
};

export type ScorecardVisitCount = { label: string; count: number };
export type ScorecardDetails = {
  /** Breakdowns of the same measured visits as the visits tile. Pages can list only the most visited. */
  visits?: { sources: ScorecardVisitCount[]; devices: ScorecardVisitCount[]; pages: ScorecardVisitCount[] };
  /** Reviews grouped by the month they were left, with the number that now have a reply. */
  reviews?: Array<{ month: string; count: number; replied: number }>;
};

/**
 * The monthly scorecard. Optional on the input: a briefing built without one is byte-for-byte what it was before.
 * `lead` names the three big numbers, chosen by the owner's goal (dd-repo-registry `services.briefing.owner_goal`).
 */
export type Scorecard = {
  /** The owner's goal, as confirmed by the founder. */
  ownerGoal: string;
  /** The days compared, YYYY-MM-DD: like for like, for example 1 to 28 November against 1 to 28 October. */
  window: { start: string; end: string; previousStart?: string; previousEnd?: string };
  /** One to three tiles, each named by its id, in the order the email shows them. */
  lead: string[];
  tiles: ScorecardTile[];
  details?: ScorecardDetails;
};

export type TrackRecord = {
  startDate: string;
  uptime?: { passed: number; total: number };
  speedBand?: { then: string; now: string };
  ordersHandled?: number;
  /** The rendered sentence, built from the clauses that qualified. */
  line: string;
};

export type Briefing = {
  client: { name: string; contactFirstName: string; signoffName: string };
  period: { start: string; end: string; sendAt: string };
  status: Status;
  /** "All good", "3 things need you", "Something needs fixing". */
  statusLabel: string;
  preheader: string;
  headline: string;
  subhead: string;
  approvals: Approval[];
  launch?: Launch;
  changes: Change[];
  featureImage?: { url: string; alt: string };
  // Built but not live yet ("ready") is not a section: those entries are in the
  // full log, and the launch milestones say what is ready in the client's words.
  maintenanceCount: number;
  /** Live changes past the cap of three. They are in the full log. */
  moreChangesCount: number;
  /** "Plus 2 more changes and 14 maintenance tasks behind the scenes." Empty when both are 0. */
  maintenanceLine: string;
  health: { uptime: Uptime; speed?: Speed; search: Search; visits?: Visits; maps?: Maps };
  trackRecord?: TrackRecord;
  /** Present only when the input carried one (the briefing standard, DOM-19274). */
  scorecard?: Scorecard;
  note: string;
  urls: { log: string; webView: string };
  /** The order the template renders sections in. Needs you is never pushed down. */
  sections: Section[];
};

export type Section = "status" | "needs-you" | "launch" | "changes" | "health" | "track-record" | "note";

export type FlagCode =
  | "tracking-check"
  | "visits-source"
  | "failed-checks"
  | "unresolved-supersession"
  | "launch-proposed"
  | "launch-date-mismatch"
  | "unmatched-approval"
  | "approvals-over-cap"
  | "missing-client-line"
  | "unreviewed-line"
  | "excluded-query"
  | "speed-runs"
  | "long-line"
  | "maps-left-out";

/** What the founder's preview shows next to the draft. */
export type Flag = { code: FlagCode; message: string; refs?: string[] };

export type LogEntry = {
  ref: string;
  title: string;
  mergedAt: string;
  bucket: Bucket;
  kind: ChangeKind;
  /** Where it went in the briefing. "held": asks the client for something no approval stands for (flagged). */
  shownAs: "approval" | "change" | "overflow" | "ready" | "maintenance" | "superseded" | "merged" | "held";
  /** The group's lead entry, when this entry was merged or superseded. */
  groupedInto?: string;
  /** Why it was classified so: the rule that matched. */
  rule: string;
  text: string | null;
};

/** One supersession: an earlier fact replaced by a later one. */
export type Supersession = { ref: string; by: string; reason: string; from?: string; to?: string };

export type BriefingLog = {
  entries: LogEntry[];
  supersessions: Supersession[];
  excludedQueries: string[];
  derivations: string[];
};

// ---------------------------------------------------------------- input

/** One merged pull request, as the worklog holds it. */
export type RawEntry = {
  repo: string;
  number: number;
  title: string;
  mergedAt: string;
  /** The PR's "For the client" line. "none" means the author said nothing is for the client. */
  forClient: string | null;
  url?: string;
  /** The PR body, read only for its `## Briefing` block. */
  body?: string;
};

/** Where a work log event happened. The closed list matches the relay's `work_event.source` check (dd-relay migration 088). */
export type WorkEventSource = "github" | "linear" | "gsc" | "cloudflare" | "gbp" | "psi" | "deploy" | "workspace" | "claude";

/**
 * One thing done for a client, as the relay's work log holds it (dd-relay `work_event`, DOM-18253). The briefing seam turns each
 * `visibility: "client"` event into a synthetic `RawEntry` (DOM-18255); an `internal` event never reaches a briefing. `detail` is
 * internal and a client cannot see it. `summary` is one sentence a client can read and passes the briefing's copy rules.
 */
export type WorkEvent = {
  /** Unique per tenant. Replaying the same id adds nothing. */
  eventId: string;
  /** ISO 8601. */
  occurredAt: string;
  /** The dd-repo-registry slug (`clients[].id`). */
  client: string;
  source: WorkEventSource;
  actor: string;
  action: string;
  target: string;
  summary: string;
  detail: Record<string, unknown>;
  link: string | null;
  visibility: "client" | "internal";
  /** May hold personal data (a Workspace sign-in). Always `internal`, kept 90 days and never briefed. */
  personal: boolean;
};

export type Incident = { startedAt: string; resolvedAt: string | null; reason?: string };

export type PageSpeedRun = { score: number; fetchTime: string; url: string; strategy: "mobile" | "desktop" };

export type LedgerEntry = {
  periodStart: string;
  periodEnd: string;
  uptime?: { passed: number; total: number };
  speed?: { median: number; spread: number };
  orders?: { count: number; verified: boolean };
};

export type RawInput = {
  period: { start: string; end: string; sendAt: string };
  /** When the data was read. Uptime is counted to this instant when it falls inside the period. */
  asOf?: string;
  entries: RawEntry[];
  /** Did-log notes keyed `repo#number`, used where a PR has no "For the client" line. Not author-written. */
  notes?: Record<string, string>;
  uptime: { monitorId?: string | number; intervalSeconds: number; incidents: Incident[] };
  speed?: {
    runs: PageSpeedRun[];
    /** Medians of earlier sends, oldest first. */
    history?: number[];
    /** The site's recorded run-to-run spread (highest minus lowest under identical conditions). */
    spread?: number;
  };
  search: {
    clicks: number;
    impressions: number;
    queries: { query: string; clicks?: number; impressions?: number }[];
  };
  analytics?: {
    /** Visits over the period, counted by `source`. */
    sessions: number | null;
    /**
     * Where the figure was counted. Absent means Cloudflare Web Analytics (every sender before 0.7.0 sent only that).
     * A figure from "ga4" counts only visitors who accepted cookies, so the build never shows it as visits.
     */
    source?: VisitsSource;
    /** Visits day by day across the period, for the chart. Days outside the period are dropped. */
    daily?: DailyVisits[];
  };
  ledger?: LedgerEntry[];
  /** The latest Maps rank grid and the one before it (DOM-19117). Absent: no Maps tile. */
  maps?: MapsInput;
  /** The monthly scorecard (DOM-19274). Absent: the briefing builds exactly as before. */
  scorecard?: Scorecard;
};

export type ApprovalConfig = {
  id: string;
  title: string;
  why: string;
  /** The exact content being approved. Its hash is the approval's version. */
  content: string;
  review: Action;
  secondary?: Action;
  /** Entries this approval stands for (`repo#number` or `#number`). They become this card, never a change. */
  sources?: string[];
};

export type ClientConfig = {
  slug: string;
  name: string;
  contactFirstName: string;
  signoffName: string;
  /** Hand-written. The build fails when it is empty. */
  headline: string;
  subhead: string;
  /** Hand-written. The build fails when it is empty. */
  note: string;
  approvals: ApprovalConfig[];
  launch?: { date: string; state: "proposed" | "confirmed"; milestones: Milestone[] };
  urls: { log: string; webView: string };
  /** Terms the client uses themselves, so the jargon rule lets them through. */
  allowedTerms?: string[];
  /** Search queries left out of top searches and logged. Default: `["domandigital"]`. */
  searchExclude?: string[];
  /** Off by default. Enable only with measured outcomes for this client. */
  trackRecordEnabled?: boolean;
  /** Default 1 for private client reports. Public or marketing claims still need a year. */
  trackRecordMinMonths?: number;
  /** Orders count only once sales are live. */
  salesLive?: boolean;
};

export type BuildResult = { briefing: Briefing; flags: Flag[]; log: BriefingLog };

/** A client without a monitor or Search Console omits that source, rather than sending zeroes. */
export type SparseRawInput = Omit<RawInput, "uptime" | "search"> & Partial<Pick<RawInput, "uptime" | "search">>;

/** Missing sources stay absent. Existing complete-input callers retain the Briefing contract. */
export type SparseBriefing = Omit<Briefing, "health"> & { health: Partial<Briefing["health"]> };
export type SparseBuildResult = Omit<BuildResult, "briefing"> & { briefing: SparseBriefing };
