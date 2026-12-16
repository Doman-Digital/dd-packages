/**
 * `@domandigital/craft/enquiry`: the ways to reach a business that a failed
 * enquiry form offers instead (DOM-19371, Part of DOM-487).
 *
 * When a form cannot send, the visitor is given tappable routes in the
 * failure message itself: tap to call, WhatsApp with a started message, and
 * an email already started. One builder for every site, so the server's
 * error and the form's own browser-side errors cannot disagree, and a fix
 * lands everywhere at once. It began as one client site's own copy.
 *
 * Pure and dependency-free, so a form's browser script can import it without
 * pulling anything else into the page. The number, WhatsApp link and address
 * come from the site's facts file, never typed by a caller. Building a link
 * sends nothing: what the visitor typed is only handed back to them.
 *
 *     import { buildEnquiryRoutes } from "@domandigital/craft/enquiry";
 *
 *     const routes = buildEnquiryRoutes(
 *       { greetingName: "Dave", phone: { display: "0161 570 1010", e164: "+441615701010" },
 *         whatsapp: "https://wa.me/441615701010", email: "hello@example.co.uk" },
 *       { name: "Sam", message: "Leaking tap" },
 *     );
 *
 * A route a business does not publish is left out: pass no `whatsapp` for a
 * business without one, and no `phone` for a number published for chat only.
 * A form that can hold health details passes `includeMessage: false`, so the
 * started messages carry the visitor's name and contact details but never
 * their free text (draft rule F6).
 */

export type EnquiryRouteKind = "call" | "whatsapp" | "email";

export interface EnquiryContact {
  /** Who the started message greets: the owner's first name, or the business's name. */
  greetingName: string;
  /** The number as the site shows it, and in E.164 form for the tel: link. Leave out for a chat-only number. */
  phone?: { display: string; e164: string };
  /** `https://wa.me/<digits>`, with no query string. Leave out when the business publishes no WhatsApp. */
  whatsapp?: string;
  /** The address the business publishes for enquiries. */
  email?: string;
  /** The subject of the started email. Default "Enquiry from your website". */
  emailSubject?: string;
}

/** Whatever the visitor had typed. Anything that is not a non-empty string is ignored. */
export interface TypedEnquiry {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  postcode?: unknown;
  organisation?: unknown;
  message?: unknown;
}

export interface EnquiryRouteOptions {
  /** Carry the visitor's free text in the started messages. Default true; false on a form that can hold health details. */
  includeMessage?: boolean;
  /** Button words, from the site's copy. Defaults: "Call <number>", "Message on WhatsApp", "Email <address>". */
  labels?: Partial<Record<EnquiryRouteKind, string>>;
}

export interface EnquiryRoute {
  kind: EnquiryRouteKind;
  href: string;
  label: string;
}

const WHATSAPP = /^https:\/\/wa\.me\/\d{7,15}$/;
const E164 = /^\+\d{7,15}$/;
const EMAIL = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/;
const DEFAULT_SUBJECT = "Enquiry from your website";

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The words of a started message, from whatever the visitor had typed. */
export function startedMessage(greetingName: string, typed: TypedEnquiry = {}, options: Pick<EnquiryRouteOptions, "includeMessage"> = {}): string {
  const lines = [`Hello ${greetingName}, I tried your website form and it did not send.`];
  const fields: Array<[string, unknown]> = [
    ["Name", typed.name],
    ["Organisation", typed.organisation],
    ["Phone", typed.phone],
    ["Email", typed.email],
    ["Postcode", typed.postcode],
  ];
  for (const [label, value] of fields) {
    const v = clean(value);
    if (v) lines.push(`${label}: ${v}`);
  }
  const message = options.includeMessage === false ? "" : clean(typed.message);
  if (message) lines.push("", message);
  return lines.join("\n");
}

/**
 * The routes to offer, in the order to show them: call, WhatsApp, email.
 * Throws on a malformed link from the facts file, so a bad value fails the
 * site's build or tests instead of reaching a visitor.
 */
export function buildEnquiryRoutes(contact: EnquiryContact, typed: TypedEnquiry = {}, options: EnquiryRouteOptions = {}): EnquiryRoute[] {
  const body = startedMessage(contact.greetingName, typed, options);
  const labels = options.labels ?? {};
  const routes: EnquiryRoute[] = [];
  if (contact.phone) {
    if (!E164.test(contact.phone.e164)) throw new Error(`enquiry routes: phone.e164 must look like +441615701010, got "${contact.phone.e164}"`);
    routes.push({ kind: "call", href: `tel:${contact.phone.e164}`, label: labels.call ?? `Call ${contact.phone.display}` });
  }
  if (contact.whatsapp) {
    if (!WHATSAPP.test(contact.whatsapp)) throw new Error(`enquiry routes: whatsapp must be https://wa.me/<digits> with no query, got "${contact.whatsapp}"`);
    routes.push({ kind: "whatsapp", href: `${contact.whatsapp}?text=${encodeURIComponent(body)}`, label: labels.whatsapp ?? "Message on WhatsApp" });
  }
  if (contact.email) {
    if (!EMAIL.test(contact.email)) throw new Error(`enquiry routes: email is not an address, got "${contact.email}"`);
    const subject = encodeURIComponent(contact.emailSubject ?? DEFAULT_SUBJECT);
    routes.push({ kind: "email", href: `mailto:${contact.email}?subject=${subject}&body=${encodeURIComponent(body)}`, label: labels.email ?? `Email ${contact.email}` });
  }
  return routes;
}
