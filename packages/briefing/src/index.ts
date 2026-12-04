export { buildBriefing, sectionOrder, BriefingBuildError, MAX_APPROVALS } from "./build";

export { classifyEntry, classifyEntries, parseBriefingBlock, refOf, resolveRef } from "./classify";
export type { BriefingBlock, ClassifiedEntry } from "./classify";

export { dedupe, similarity, contentWords, SIMILARITY_THRESHOLD } from "./dedupe";
export type { Group, DedupeResult } from "./dedupe";

export { rankChanges, toChange, maintenanceLine, MAX_CHANGES, KIND_ORDER, SECURITY_FALLBACK } from "./rank";
export type { Ranked } from "./rank";

export {
  computeStatus,
  statusLabel,
  nothingNeededLine,
  preheader,
  headlineReferencesApprovals,
  launchView,
  NOTHING_NEEDED,
  LAUNCH_PROPOSED,
  MILESTONE_LABELS,
} from "./status";

export {
  uptimeFromIncidents,
  speedFromRuns,
  speedBand,
  distinctRuns,
  median,
  searchSummary,
  lowDataSentence,
  visitsSummary,
  dailyVisits,
  MIN_SPEED_RUNS,
  LOW_DATA,
} from "./metrics";
export type { SpeedResult, SearchResult, VisitsResult } from "./metrics";

export {
  lintText,
  lintDates,
  lintBriefing,
  assertLintClean,
  readableFields,
  headlineIsSpecific,
  BriefingLintError,
  NEGATIVE_REASSURANCES,
  DIRECTION_BANNED,
  JARGON,
  JARGON_HINTS,
  ALLOWED_STATUS_LABELS,
  EVENTS,
  WORD_CAPS,
  CHANGE_LINE_WORDS,
  wordCount,
  overLength,
} from "./lint";
export type { LintFinding, LintRule } from "./lint";

export { mapsSummary, mapsLine, mapsArea, mapsWhen, mapsRanksProblem, MAPS_MAX_AGE_DAYS, MAPS_NOISE_SPOTS, MAPS_HELPS, MAPS_RANK_MAX } from "./maps";
export type { MapsResult } from "./maps";

export { isAsk, tileTrend, tileArrow, tileFalling, tileNeedsAction, lintScorecard, scorecardFields, TREND_FLAT_SHARE, TREND_FLAT_MIN, MAX_LEAD_TILES } from "./scorecard";
export type { TileTrend } from "./scorecard";

export { GLOSSARY, speedWords, uptimeHeadline, uptimeMeaning, everyInterval, searchSentence } from "./glossary";
export type { GlossaryEntry, GlossaryKey } from "./glossary";

export { buildTrackRecord, DEFAULT_MIN_MONTHS } from "./track-record";
export type { TrackRecordResult } from "./track-record";

export { londonMidnight, londonDate, londonOffsetMinutes, daysBetween, formatLong, findDates, TIME_ZONE } from "./dates";
export type { DateMention } from "./dates";

export { sha256Hex } from "./hash";

export type * from "./types";
