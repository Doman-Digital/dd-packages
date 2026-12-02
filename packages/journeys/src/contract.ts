/**
 * What the browser sends, what the Worker stores and what the nightly reader
 * counts. The reader is `client-metrics/journeys.py` in dd-netcup-config: a
 * change to the blob order here needs a new SCHEMA value and a change there.
 */

/** The same-origin path the browser posts to. Under `/api/` so a static-asset Worker already runs for it. */
export const ENDPOINT = "/api/j";

/** The wrangler binding name and Analytics Engine dataset every site uses. */
export const BINDING = "JOURNEYS";
export const DATASET = "dd_journeys";

/**
 * Data point layout: `index1` is the registry client slug;
 * blob1 schema, blob2 kind, blob3 page, blob4 detail (previous same-site page
 * for a view, tap kind for a tap, form name for a form event), blob5 source,
 * blob6 `utm_source/utm_medium/utm_campaign`; double1 is 1.
 */
export const SCHEMA = "1";

export const KINDS = ["view", "tap", "form_start", "form_send"] as const;
export type Kind = (typeof KINDS)[number];

export const TAPS = ["call", "whatsapp", "directions", "book", "email"] as const;
export type Tap = (typeof TAPS)[number];

export const SOURCES = ["google-profile", "search", "social", "direct", "other"] as const;
export type Source = (typeof SOURCES)[number];

/** A form's name, as in Doman-Digital's `monitoring.forms[].name`: contact, enquiry, booking, ... */
export const FORM_NAME = /^[a-z][a-z-]{0,31}$/;

/** One event, as posted. Nothing in it identifies a person or a device. */
export interface Hit {
  /** kind */
  k: Kind;
  /** page path the event happened on */
  p: string;
  /** views only: the previous page, when it was on this site */
  f?: string;
  /** taps only */
  t?: Tap;
  /** form events only: the form's name */
  n?: string;
  /** how the visitor arrived, when this page is where they arrived */
  s?: Source;
  /** the arrival's campaign tag */
  u?: string;
}
