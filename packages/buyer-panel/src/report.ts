import type { Panel } from "./config.js";
import type { SessionRecord } from "./buyer.js";
import type { Cluster, DroppedFinding, GradedFinding, SessionGrade } from "./evaluate.js";
import type { Usage } from "./model.js";
import { PRICES_CHECKED, usd } from "./pricing.js";

export interface RunMeta {
  runId: string;
  panel: string;
  client: string;
  target: string;
  version: string;
  label: string;
  ranAt: string;
  stepBudget: number;
  variants: Panel["variants"];
  /** The evaluator that graded this report: the panel's at the last `evaluate`, not necessarily the one the run started with. */
  evaluator: Panel["evaluator"];
  /** Set when a re-grade used a different evaluator: the one that graded the run first. */
  firstEvaluator?: Panel["evaluator"];
  /** Set when `--allow-opus` let an Opus model grade this report. */
  allowOpus?: boolean;
  /** When the current grading was made. */
  gradedAt?: string;
  brandFactsVersion?: string;
  /** Set when the Worker served a different version at the end of the run than at the start. */
  versionChangedTo?: string;
  usage: { buyers: Usage; evaluator: Usage };
  /** The run's spend cap (--max-usd) and what it cut. Absent in runs from before the cap existed. */
  cap?: { maxUsd: number; hit: boolean; spentUsd: number; cut: string[]; notStarted: string[]; notGraded: string[] };
  /** Set when sessions keep no trace.zip, and why (Access headers mode: a trace records request headers). */
  traces?: string;
  /** Where the run is stored: published to R2 (cloud), or only in the local working copy, with why. */
  storage?: { cloud: boolean; reason?: string };
}

export interface RunReport {
  meta: RunMeta;
  sessions: { id: string; profile: string; device: string; variant: string; endReason: string; steps: number; problems: number; error?: string }[];
  grades: SessionGrade[];
  clusters: Cluster[];
  findings: GradedFinding[];
  dropped: DroppedFinding[];
}

/** "model at temperature 0", plus the first evaluator when this is a re-grade by a different one. */
export function evaluatorLine(m: Pick<RunMeta, "evaluator" | "firstEvaluator" | "gradedAt" | "allowOpus">): string {
  const one = (e: RunMeta["evaluator"]) => `${e.model} at temperature ${e.temperature ?? "default"}`;
  const line = m.firstEvaluator ? `${one(m.evaluator)} (re-graded${m.gradedAt ? ` ${m.gradedAt.slice(0, 10)}` : ""}; first graded by ${one(m.firstEvaluator)})` : one(m.evaluator);
  return m.allowOpus ? `${line} (Opus allowed with --allow-opus)` : line;
}

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n+/g, " ");

export function renderReport(r: RunReport, records: SessionRecord[]): string {
  const m = r.meta;
  const byId = new Map(r.findings.map((f) => [f.id, f]));
  const reproducing = r.clusters.filter((c) => c.reproduces);
  const once = r.clusters.filter((c) => !c.reproduces);
  const expected = r.findings.filter((f) => f.verdict === "expected_preview_state");
  const notDefects = r.findings.filter((f) => f.verdict === "not_a_defect");
  const out: string[] = [];
  out.push(
    `# Buyer panel run ${m.runId}`,
    "",
    `**Target** ${m.target} · **version** \`${m.version}\` · **ran** ${m.ranAt} · **panel** ${m.panel}${m.label ? ` · ${m.label}` : ""}`,
    "",
    `**Buyers** ${m.variants.map((v) => `run ${v.id}: ${v.model} at temperature ${v.temperature ?? "default"}`).join("; ")} · **evaluator** ${evaluatorLine(m)} · **step budget** ${m.stepBudget} · **brand facts** v${m.brandFactsVersion ?? "?"}`,
    "",
    ...(m.versionChangedTo ? [`> **Warning:** the site moved to version \`${m.versionChangedTo}\` during this run, so some sessions may have seen the later version.`, ""] : []),
    ...(m.cap?.hit ? [`> **Spend cap reached:** this run passed its ${usd(m.cap.maxUsd)} cap (--max-usd) at ${usd(m.cap.spentUsd)}. Cut while running: ${m.cap.cut.join(", ") || "none"}. Not started: ${m.cap.notStarted.join(", ") || "none"}. Browsed but not graded: ${m.cap.notGraded.join(", ") || "none"}. Findings cover the rest only.`, ""] : []),
    "> A defect-finding layer, never validation. The panel can show where a site is hard to understand, navigate or trust; it cannot show that real owners trust it or would pay for it. A finding that does not appear here was not found, which is not the same as not present.",
    "",
    `Sessions: ${r.sessions.length} (${r.sessions.filter((s) => s.endReason === "finished").length} finished, ${r.sessions.filter((s) => s.endReason === "budget").length} out of steps, ${r.sessions.filter((s) => s.endReason === "capped").length} cut by the spend cap, ${r.sessions.filter((s) => s.endReason === "error").length} errors). Findings: ${r.clusters.length} distinct defects, **${reproducing.length} reproducing**, ${once.length} seen once; ${expected.length} expected preview states; ${notDefects.length} judged the buyer's own error; ${r.dropped.length} dropped for want of evidence.`,
    "",
    `## Reproducing findings (${reproducing.length})`,
    "",
  );
  if (!reproducing.length) out.push("None reproduced.", "");
  reproducing.forEach((c, i) => {
    out.push(`### R${i + 1}. ${c.title}`, "", `\`${c.key}\` · ${c.category} · ${c.severity} · reproduces: ${c.why}`, "", c.summary, "", "| Finding | Screen | Element | Page | Screenshot |", "| --- | --- | --- | --- | --- |");
    for (const id of c.members) {
      const f = byId.get(id);
      if (f) out.push(`| ${f.id} | ${f.ref} | ${esc(f.element.slice(0, 90))} | ${esc(new URL(f.url).pathname)} | \`sessions/${f.session}/${f.screenshot}\` |`);
    }
    const hint = c.members.map((id) => byId.get(id)?.fix_hint).find(Boolean);
    if (hint) out.push("", `Fix hint: ${hint}`);
    out.push("");
  });
  out.push(`## Seen once (${once.length})`, "");
  if (!once.length) out.push("None.", "");
  for (const c of once) out.push(`- **${c.title}** (${c.category}, ${c.severity}; ${c.why}). ${c.summary} Evidence: ${c.members.map((id) => `${id} ${byId.get(id)?.ref ?? ""}`).join(", ")}`);
  out.push("", "## Measures per session", "", "| Session | First impression | Build vs Run | Wrong turns | Dead ends | Pricing | Invented | Trust gaps | Conversion | Mobile issues | Steps | End |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const g of r.grades) {
    const s = r.sessions.find((x) => x.id === g.session)!;
    const ms = g.measures;
    out.push(
      `| ${g.session} | ${ms.first_impression.verdict} | ${ms.service_comprehension.build_vs_run} | ${ms.navigation.wrong_turns} | ${ms.navigation.dead_ends.length} | ${ms.pricing.clarity} | ${ms.pricing.invented.length} | ${ms.trust.missing_evidence.length + ms.trust.contradictions.length} | ${ms.conversion.reached} | ${s.device === "phone" ? ms.mobile.issues.length : "–"} | ${s.steps} | ${s.endReason} |`,
    );
  }
  for (const s of r.sessions.filter((x) => !r.grades.some((g) => g.session === x.id))) out.push(`| ${s.id} | not graded | | | | | | | | | ${s.steps} | ${s.endReason}${s.error ? `: ${esc(s.error)}` : ""} |`);
  out.push("", "## First impressions from the 390 fold", "");
  for (const rec of records) out.push(`- **${rec.id}**: ${esc(rec.firstImpression.answer)}`);
  const invented = r.grades.flatMap((g) => g.measures.pricing.invented.map((x) => ({ ...x, session: g.session })));
  out.push("", `## Invented pricing assumptions (${invented.length})`, "");
  if (!invented.length) out.push("None recorded.");
  for (const x of invented) out.push(`- ${x.session} (${x.step}): the buyer took "${esc(x.claim)}"; the facts say ${esc(x.fact)}`);
  out.push("", `## Expected preview states seen (${expected.length})`, "");
  for (const f of expected) out.push(`- ${f.id} ${f.ref}: ${f.title}`);
  out.push("", `## Dropped for want of evidence (${r.dropped.length})`, "");
  for (const d of r.dropped) out.push(`- ${d.session}: ${d.title} (${d.ref}, ${d.reason})`);
  const blocked = records.flatMap((rec) => (rec.blocked ?? []).map((b) => ({ ...b, session: rec.id })));
  const forms = blocked.filter((b) => b.kind === "form");
  const payments = blocked.filter((b) => b.reason === "payment-host");
  out.push(
    "",
    "## Write guard",
    "",
    `The panel's browser is read-only (src/guard.ts): every non-GET/HEAD request, form submission, beacon, WebSocket and payment-host request is blocked and recorded. ${records.reduce((n, rec) => n + (rec.blockedTotal ?? 0), 0)} attempts blocked in all, mostly the site's own analytics, monitoring and bot-check calls. Form submissions the buyers tried: ${forms.length}. Payment-host requests: ${payments.length}.`,
  );
  for (const a of [...forms, ...payments].slice(0, 30)) out.push(`- ${a.session} step ${a.step}: ${a.reason} ${a.method} ${esc(a.url.slice(0, 100))}`);
  const u = m.usage;
  const tok = (x: Usage) => `${x.calls} calls; ${x.input} input, ${x.cacheRead} cache-read, ${x.cacheWrite} cache-write and ${x.output} output tokens${x.usd === undefined ? "" : `; about ${usd(x.usd)}`}${x.neurons === undefined ? "" : `; ${Math.round(x.neurons)} Workers AI neurons`}`;
  const total = (u.buyers.usd ?? 0) + (u.evaluator.usd ?? 0);
  out.push(
    "",
    "## Cost record",
    "",
    `Buyers: ${tok(u.buyers)}.`,
    "",
    `Evaluator: ${tok(u.evaluator)}.`,
    "",
    `Estimated total ${usd(total)}${m.cap ? ` against a cap of ${usd(m.cap.maxUsd)}` : ""}, from list prices checked ${PRICES_CHECKED} (src/pricing.ts). Input is what was billed at the full input price; cache reads cost a tenth of it and cache writes 1.25 times.`,
    "",
    m.traces
      ? `Each session folder holds session.json (every step, thought, screen text and problem), the screenshots and grade.json. Traces ${m.traces}.`
      : "Each session folder holds session.json (every step, thought, screen text and problem), the screenshots, grade.json and trace.zip (Playwright trace: `npx playwright show-trace trace.zip`).",
    "",
  );
  return out.join("\n");
}
