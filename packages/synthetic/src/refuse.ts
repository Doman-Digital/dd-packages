import type { RejectReason, VerifyResult } from "./verify";

/** The codes a refusal body can carry: every rejection reason, plus a site that holds no key. */
export type RefusalCode = RejectReason | "disabled";

/**
 * A request that claims to be a DD Checks run (it carries the test headers)
 * and did not verify is refused here rather than handled as a visitor's
 * submission. A visitor's browser never sends those headers, so a refusal
 * costs no visitor anything; handling the request as an ordinary one would
 * let a failed check act on a site whose form has no other spam check.
 *
 * Returns a ready `Response`, or `null` when the request is one the handler
 * should carry on with: a visitor's request (no test headers) or one that
 * verified. Call it straight after `verifyRequest`, before reading the body
 * or doing any work, and still send the `synthetic_rejected` beacon from the
 * rejected result.
 *
 * The body holds machine codes only, `{"ok":false,"synthetic_rejected":"<code>"}`.
 * The status is 403, or 503 when the replay store could not answer (a fault
 * on the site's side that DD Checks may retry). A site with no key configured
 * refuses a request that carries the headers too (code `disabled`).
 */
export function rejectionResponse(verified: VerifyResult): Response | null {
  if (verified.ok) return null;
  const refused = verified.rejected || verified.reason === "disabled";
  if (!refused) return null;
  const code = verified.reason as RefusalCode;
  return new Response(JSON.stringify({ ok: false, synthetic_rejected: code }), {
    status: code === "replay_guard_unavailable" ? 503 : 403,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
