/**
 * A page path safe to count: no query, no fragment, and no segment that could
 * be somebody's token, reference number or email address.
 */
const MAX_LENGTH = 120;
const MAX_SEGMENTS = 5;
const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

function identifies(segment: string): boolean {
  if (/@|%40/i.test(segment)) return true;
  // Long digit runs are references or phone numbers; a year in a slug is not.
  if (UUID.test(segment) || /\d{6,}/.test(segment) || (/^\d{4,}$/.test(segment) && !/^(19|20)\d\d$/.test(segment))) return true;
  if (segment.length < 16 || segment.includes(".")) return false;
  const digits = (segment.match(/\d/g) ?? []).length;
  // Tokens mix cases or are digit-heavy; real slugs are lower-case words.
  return digits > 0 && (/[A-Z]/.test(segment) || digits / segment.length >= 0.2);
}

export function cleanPath(path: string): string {
  const only = (path.split(/[?#]/)[0] ?? "").replace(/[^A-Za-z0-9\-._~%@/]/g, "");
  const segments = only.split("/").filter(Boolean).slice(0, MAX_SEGMENTS);
  return ("/" + segments.map((s) => (identifies(s) ? ":id" : s)).join("/")).slice(0, MAX_LENGTH);
}
