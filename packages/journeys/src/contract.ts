/**
 * What the browser sends, what the Worker stores and what the nightly reader
 * reads. The reader is `client-metrics/journeys.py` in dd-netcup-config: a
 * change to a day's answer needs a new READ_VERSION and a change there.
 */

/** The same-origin path the browser posts to. Under `/api/` so a static-asset Worker already runs for it. */
export const ENDPOINT = "/api/j";

/** The wrangler binding name every site uses, and the start of its D1 database's name. */
export const BINDING = "JOURNEYS";
export const DATABASE = "dd-journeys";

/**
 * Events counted per UTC day before a site stops. One event writes two rows, so
 * this is at most 10,000 rows of D1's 100,000 a day on the Free plan, which the
 * site's other databases share.
 */
export const DAILY_CAP = 5000;

/** The public half of the key Doman Digital's nightly reader signs with (private half: Doppler, `JOURNEYS_READ_KEY`). */
export const READ_PUBLIC_KEY = "PEgqKaOcqUsPBEdGp96zoJddqSQKkByI/rNXfZJX0mo=";
/** First line of what the reader signs; then the host, the day and the time in seconds. */
export const READ_SCHEME = "dd-journeys:1";
/** The shape of a day's answer: `{version, day, capped, rows: Total[]}`. */
export const READ_VERSION = 1;

/**
 * One daily total, as stored and as read. `detail` is the previous same-site
 * page for a view, the tap kind for a tap, the form name for a form event;
 * `tag` is `utm_source/utm_medium/utm_campaign`.
 */
export interface Total {
  kind: string;
  page: string;
  detail: string;
  source: string;
  tag: string;
  n: number;
}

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
