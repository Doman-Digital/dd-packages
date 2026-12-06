/**
 * What a form adds to the one email it sends the business about an enquiry, so
 * DD Checks can count it and the owner can answer "was this a real job?"
 * (DOM-18576). The contract is DD Checks' "Enquiry counts" section; this is the
 * one place a form builds it.
 *
 * Nothing about the visitor is in a tag: a form name, a source from a closed
 * list, a random ref and a test flag.
 */
import { isCanaryRecipient } from "./canary";

export const MARK_ENDPOINT = "https://status.domandigital.co.uk/mark";
export const ENQUIRY_SOURCES = ["google-profile", "search", "social", "direct", "other"] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export interface EnquiryNoticeOptions {
  /** The client's slug in DD Checks' registry, the one its Resend webhook posts to. */
  client: string;
  /** The form's name in that registry: contact, enquiry, referral. */
  form: string;
  /** Who the email goes to. A canary address marks it a test. */
  to: string | readonly string[];
  /** What the page posted as `came_from`. Anything outside the closed list is left out, never guessed. */
  cameFrom?: unknown;
  /** True for a test sent to the real inbox. */
  test?: boolean;
}

export interface EnquiryNotice {
  /** Resend `tags`, for the REST body or the SDK. */
  tags: { name: string; value: string }[];
  /** Put this in the email, as a link the owner can press. */
  markUrl: string;
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function enquiryNotice(options: EnquiryNoticeOptions): EnquiryNotice {
  const { client, form, to, cameFrom } = options;
  if (!ID.test(client) || !ID.test(form)) throw new TypeError("enquiryNotice: client and form are lower-case slugs");
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const ref = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
  const recipients = typeof to === "string" ? [to] : to;
  const test = options.test === true || recipients.some((address) => isCanaryRecipient(address));
  const source = (ENQUIRY_SOURCES as readonly unknown[]).includes(cameFrom) ? (cameFrom as EnquirySource) : null;
  return {
    tags: [
      { name: "dd_kind", value: "enquiry" },
      { name: "dd_form", value: form },
      { name: "dd_ref", value: ref },
      ...(source ? [{ name: "dd_src", value: source }] : []),
      ...(test ? [{ name: "dd_test", value: "1" }] : []),
    ],
    markUrl: `${MARK_ENDPOINT}/${client}/${ref}`,
  };
}
