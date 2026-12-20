// The site's facts, shaped for @domandigital/graph. Written by
// @domandigital/create-site. graph owns JSON-LD emission; this adapter only
// maps site.facts.ts onto OrganizationInput (or PersonInput, for a site that
// is a person), which is why it lives here and not in a package (graph
// PRINCIPLES.md, principle 6).
//
// Two rules are enforced in code rather than remembered:
//   - sameAs lists only profiles marked "live". A profile still to claim is
//     not evidence of anything.
//   - An accreditation appears only once it has a register link and a date
//     someone checked it. Unchecked claims do not reach search engines.

import type { OrganizationInput, PersonInput } from "@domandigital/graph";

export type Day = "Mo" | "Tu" | "We" | "Th" | "Fr" | "Sa" | "Su";

export type OpeningHours = { days: Day[]; opens: string; closes: string };

export type Accreditation = {
  /** As the scheme names it, e.g. "NICEIC Approved Contractor". */
  name: string;
  /** The body, e.g. "NICEIC". */
  scheme: string;
  number: string | null;
  /** The client's own entry on the public register. */
  registerUrl: string | null;
  /** ISO date a person last checked the entry. */
  verifiedOn: string | null;
};

export type ProfileKind =
  | "google-business-profile"
  | "bing-places"
  | "apple-business-connect"
  | "directory"
  | "trade-register"
  | "companies-house"
  | "social";

export type Profile = {
  kind: ProfileKind;
  name: string;
  url: string | null;
  status: "to-claim" | "claimed" | "live";
};

/** A company the site sends personal data to, as the privacy and cookie pages list it. */
export type Processor = {
  name: string;
  /** What it does for the site, e.g. "hosting", "enquiry email". */
  purpose: string;
  /** Sets cookies in the visitor's browser. Measurement ones load only after consent. */
  setsCookies: boolean;
};

/**
 * For a site that is one person's own, not a business's. The JSON-LD then
 * centres on this Person: no Organization or LocalBusiness node, the
 * WebSite published by the person, and the page at profilePath marked up as
 * a ProfilePage about them.
 */
export type PersonFacts = {
  /** The id's stable part, e.g. "jo-bloggs". Never change it once live. */
  slug: string;
  name: string;
  /** Another name they are known by, e.g. a spelling. */
  alternateName: string | null;
  jobTitle: string | null;
  /** The town they are based in, e.g. "Manchester". Not an address. */
  homeLocation: string | null;
  /** The page about them, usually "/". */
  profilePath: string;
};

/**
 * What the privacy, cookie, terms and accessibility pages need. Unknown is
 * null; a page leaves out what is null rather than print a placeholder, and
 * launch:check fails until the ones every site needs are filled in.
 */
export type LegalFacts = {
  /** Companies House number. null for a sole trader or a partnership. */
  companyNumber: string | null;
  /** Registered office on one line, as Companies House shows it. */
  registeredOffice: string | null;
  /** ICO data protection fee registration number. */
  icoNumber: string | null;
  /** Where privacy requests go, if not the main email. */
  privacyEmail: string | null;
  /** How long enquiries and customer records are kept, in a sentence. */
  retention: string | null;
  processors: Processor[];
  /** The law the website terms are under, e.g. "England and Wales" or "Scotland". */
  governingLaw: string | null;
  /** Accessibility problems someone found and has not fixed yet. */
  accessibilityIssues: string[];
  /** ISO date someone last read the legal pages against what the site does. */
  reviewedOn: string | null;
};

export type SiteFacts = {
  /** The canonical origin, https, no trailing slash. */
  url: string;
  legalName: string;
  tradingName: string;
  /** One or two plain sentences: who, where, what. */
  description: string;
  /** schema.org types, most specific last, e.g. ["LocalBusiness", "Electrician"]. */
  businessTypes: string[];
  phone: string | null;
  email: string | null;
  address: {
    streetAddress: string | null;
    locality: string | null;
    region: string | null;
    postalCode: string | null;
    country: "GB";
  } | null;
  geo: { latitude: number; longitude: number } | null;
  openingHours: OpeningHours[];
  serviceAreas: string[];
  accreditations: Accreditation[];
  profiles: Profile[];
  /** Hostnames of previous sites that now redirect here, for the redirect check. */
  previousHosts: string[];
  /** Optional so a facts file written before the legal pages still compiles. */
  legal?: LegalFacts;
  /**
   * Set when the site is a person, not a business (see PersonFacts). Absent
   * or null is a business site. JSON-LD then reads name, description, url
   * and live profiles for the Person; businessTypes, address, openingHours,
   * serviceAreas and accreditations stay for the pages and are not marked up.
   */
  person?: PersonFacts | null;
  /**
   * Cloudflare Web Analytics. The token is the site's public id from Cloudflare's
   * Web Analytics (manual setup, never automatic setup); null loads nothing and
   * launch:check fails until it is set. Optional so older facts files compile.
   */
  webAnalytics?: { token: string | null };
};

const DAY_NAMES: Record<Day, string> = {
  Mo: "Monday",
  Tu: "Tuesday",
  We: "Wednesday",
  Th: "Thursday",
  Fr: "Friday",
  Sa: "Saturday",
  Su: "Sunday",
};

export function toOrganizationInput(facts: SiteFacts): OrganizationInput {
  return {
    name: facts.tradingName,
    legalName: facts.legalName !== facts.tradingName ? facts.legalName : null,
    description: facts.description,
    url: facts.url,
    phone: facts.phone,
    email: facts.email,
    address: facts.address,
    geo: facts.geo ? { latitude: String(facts.geo.latitude), longitude: String(facts.geo.longitude) } : null,
    openingHoursSpecification: facts.openingHours.map((h) => ({
      dayOfWeek: h.days.map((d) => DAY_NAMES[d]),
      opens: h.opens,
      closes: h.closes,
    })),
    areaServed: facts.serviceAreas.length > 0 ? facts.serviceAreas : null,
    sameAs: facts.profiles.filter((p) => p.status === "live" && p.url).map((p) => p.url as string),
    identifiers: facts.accreditations
      .filter((a) => a.registerUrl && a.verifiedOn)
      .map((a) => ({ propertyID: a.scheme, name: a.name, value: a.number ?? a.name, url: a.registerUrl })),
  };
}

/** The facts as the site's own Person, for a site that is a person. */
export function toPersonInput(facts: SiteFacts, person: PersonFacts): PersonInput {
  return {
    name: person.name,
    slug: person.slug,
    alternateName: person.alternateName,
    url: facts.url,
    jobTitle: person.jobTitle,
    homeLocation: person.homeLocation,
    description: facts.description,
    sameAs: facts.profiles.filter((p) => p.status === "live" && p.url).map((p) => p.url as string),
  };
}
