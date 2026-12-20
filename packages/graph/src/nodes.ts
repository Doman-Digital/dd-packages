import type { GraphIds } from "./ids";
import { siteEntityId } from "./ids";

// Node builders for a sitewide schema.org entity graph. Every relation that
// would naively be a nested literal (provider, worksFor, publisher, isPartOf,
// founder) is instead a `{'@id': ...}` reference into the sitewide spine, so
// the graph stays one connected entity instead of N disconnected islands.
//
// Those references point at the site's main entity, `siteEntityId(ids)`: the
// Organization on a business site, the Person in person mode
// (`createGraphIds(url, { person: slug })`). In default mode that is `ids.org`,
// exactly as before person mode existed.
//
// These builders are deliberately domain-agnostic: niche/business-type
// mapping (e.g. "salon" -> ['BeautySalon', 'HealthAndBeautyBusiness',
// 'LocalBusiness']), CMS-shape adapters, and env-gated fields like
// aggregateRating provenance stay in the consuming site, not here.
//
// Optional string-ish fields accept `| null` as well as `| undefined`:
// Sanity (and most headless CMSes) return unset fields as `null`, not
// `undefined`, so requiring `undefined` here would force every consumer to
// coerce at the call site. Falsy checks in the builders below (`if
// (input.x)`) already treat both the same at runtime.
type Nullable<T> = T | null | undefined;

export type OrganizationInput = {
  name: string;
  legalName?: Nullable<string>;
  /** A distinct public-facing name the business also trades under (e.g. a
   * practitioner's personal brand) -- separate from `legalName`, which is
   * the registered entity name. */
  alternateName?: Nullable<string>;
  description: string;
  url: string;
  phone?: Nullable<string>;
  email?: Nullable<string>;
  /** A brand mark image. Distinct from `image` (general photography). */
  logoUrl?: Nullable<string>;
  image?: string[];
  address?: {
    streetAddress?: Nullable<string>;
    locality?: Nullable<string>;
    region?: Nullable<string>;
    postalCode?: Nullable<string>;
    country?: Nullable<string>;
  } | null;
  geo?: { latitude: string; longitude: string } | null;
  priceRange?: Nullable<string>;
  /** Free-text schema.org `openingHours` (e.g. "Appointments only", or a
   * Mo-Fr/09:00-17:00-style string) -- distinct from the structured
   * `openingHoursSpecification` below. Use this when the business doesn't
   * have machine-readable per-day hours to offer. */
  openingHours?: Nullable<string>;
  /** Pre-shaped schema.org rows: one entry per group of days sharing hours.
   * Adapt your CMS's per-day shape to this before calling. */
  openingHoursSpecification?: Array<{ dayOfWeek: string[]; opens: string; closes: string }>;
  /** @id refs to Place nodes elsewhere in the same graph. */
  areaServedIds?: string[];
  /** Free-text `areaServed` (e.g. a city name), or an array of city names
   * emitted as anonymous `{'@type': 'City', name}` literals -- use the
   * array form for a business that names several towns it serves but
   * doesn't model any of them as its own linked Place node elsewhere in
   * the graph (see `areaServedIds` for that richer case). Distinct from
   * `areaServedIds`; set at most one of the three `areaServed*` fields. */
  areaServed?: Nullable<string> | string[];
  /** A `GeoCircle` service radius (e.g. "we cover a 15km radius around
   * this point") -- a third `areaServed` representation, for a mobile/
   * local-radius business with no fixed set of named areas. Set at most
   * one of `areaServedIds` / `areaServed` / `areaServedGeoCircle`. */
  areaServedGeoCircle?: { latitude: number; longitude: number; radiusMeters: string } | null;
  sameAs?: string[];
  /** Year (or full date) the business was founded, e.g. "2018". */
  foundingDate?: Nullable<string>;
  /** `number` for a computed/live value; `string` to preserve a source
   * literal's exact representation verbatim (e.g. a CMS or hand-written
   * value already typed as "5.0"/"411") rather than silently reformatting
   * it through JS number coercion. */
  /**
   * Ratings of this business shown on this business's own site are
   * "self-serving" in Google's terms: valid markup, never eligible for
   * review stars, and no manual action for that alone. See `buildReview`.
   */
  aggregateRating?: { ratingValue: number | string; reviewCount: number | string } | null;
  /** Pre-built OfferCatalog (see buildOfferCatalog), passed through as-is. */
  hasOfferCatalog?: Record<string, unknown>;
  /** @id ref to a Person node -- the founder/owner, if the business has one
   * canonical figurehead worth naming on the Organization itself. */
  founderId?: Nullable<string>;
  contactPoint?: Array<{
    contactType: string;
    email?: Nullable<string>;
    telephone?: Nullable<string>;
    areaServed?: Nullable<string>;
    availableLanguage?: string[];
  }>;
  /** Registry identifiers (Companies House number, a regulator registration,
   * etc.) as `PropertyValue` rows -- generic Organization data, not niche
   * mapping, so it stays in the package rather than a per-consumer literal. */
  identifiers?: Array<{ propertyID: string; name?: Nullable<string>; value: string; url?: Nullable<string> }>;
  /** A directions/maps URL -- schema.org's `hasMap`, distinct from `geo`
   * (raw coordinates). */
  hasMap?: Nullable<string>;
  /** Free-text `paymentAccepted` (e.g. "Cash, Credit Card, Debit Card"). */
  paymentAccepted?: Nullable<string>;
  /** Free-text `currenciesAccepted` (e.g. "GBP"). */
  currenciesAccepted?: Nullable<string>;
};

export function buildOrganization(
  input: OrganizationInput,
  ids: GraphIds,
  types: string | string[] = "LocalBusiness",
) {
  const node: Record<string, unknown> = {
    "@type": types,
    "@id": ids.org,
    name: input.name,
    description: input.description,
    url: input.url,
  };
  if (input.legalName) node.legalName = input.legalName;
  if (input.alternateName) node.alternateName = input.alternateName;
  if (input.phone) node.telephone = input.phone;
  if (input.email) node.email = input.email;
  if (input.logoUrl) node.logo = input.logoUrl;
  if (input.image && input.image.length > 0) node.image = input.image;
  if (input.address) {
    const a = input.address;
    node.address = {
      "@type": "PostalAddress",
      ...(a.streetAddress ? { streetAddress: a.streetAddress } : {}),
      // schema.org's PostalAddress properties are addressLocality/
      // addressRegion/addressCountry, NOT the bare locality/region/country
      // this input type uses -- input field names stay ergonomic, output
      // keys must match the vocabulary or parsers silently ignore them.
      ...(a.locality ? { addressLocality: a.locality } : {}),
      ...(a.region ? { addressRegion: a.region } : {}),
      ...(a.postalCode ? { postalCode: a.postalCode } : {}),
      ...(a.country ? { addressCountry: a.country } : {}),
    };
  }
  if (input.geo) node.geo = { "@type": "GeoCoordinates", ...input.geo };
  if (input.priceRange) node.priceRange = input.priceRange;
  if (input.openingHours) node.openingHours = input.openingHours;
  if (input.openingHoursSpecification && input.openingHoursSpecification.length > 0) {
    node.openingHoursSpecification = input.openingHoursSpecification.map((h) => ({
      "@type": "OpeningHoursSpecification",
      ...h,
    }));
  }
  if (input.areaServedIds && input.areaServedIds.length > 0) {
    node.areaServed = input.areaServedIds.map((id) => ({ "@id": id }));
  } else if (input.areaServedGeoCircle) {
    const g = input.areaServedGeoCircle;
    node.areaServed = {
      "@type": "GeoCircle",
      geoMidpoint: { "@type": "GeoCoordinates", latitude: g.latitude, longitude: g.longitude },
      geoRadius: g.radiusMeters,
    };
  } else if (input.areaServed) {
    node.areaServed = Array.isArray(input.areaServed)
      ? input.areaServed.map((name) => ({ "@type": "City", name }))
      : input.areaServed;
  }
  if (input.sameAs && input.sameAs.length > 0) node.sameAs = input.sameAs;
  if (input.foundingDate) node.foundingDate = input.foundingDate;
  if (input.aggregateRating) {
    node.aggregateRating = {
      "@type": "AggregateRating",
      bestRating: 5,
      worstRating: 1,
      ...input.aggregateRating,
    };
  }
  if (input.hasOfferCatalog) node.hasOfferCatalog = input.hasOfferCatalog;
  if (input.founderId) node.founder = { "@id": input.founderId };
  if (input.contactPoint && input.contactPoint.length > 0) {
    node.contactPoint = input.contactPoint.map((c) => ({ "@type": "ContactPoint", ...c }));
  }
  if (input.identifiers && input.identifiers.length > 0) {
    node.identifier = input.identifiers.map((i) => ({ "@type": "PropertyValue", ...i }));
  }
  if (input.hasMap) node.hasMap = input.hasMap;
  if (input.paymentAccepted) node.paymentAccepted = input.paymentAccepted;
  if (input.currenciesAccepted) node.currenciesAccepted = input.currenciesAccepted;
  return node;
}

export type WebsiteInput = {
  name: string;
  url: string;
  description?: Nullable<string>;
  /** BCP 47 tag (e.g. "en-GB") -- schema.org's WebSite.inLanguage. Already
   * present on WebPageInput/CollectionPageInput; WebsiteInput was the one
   * page-identity-adjacent builder missing it. */
  inLanguage?: Nullable<string>;
  /** e.g. a booking ReserveAction or a site SearchAction -- schema.org's
   * generic WebSite.potentialAction shape, parameterized by @type so this
   * one field covers any of them rather than adding a new field per
   * action kind. */
  potentialAction?: {
    type: string;
    targetUrlTemplate: string;
    resultType?: Nullable<string>;
  } | null;
  /**
   * @deprecated Ignored since 0.7.0. schema.org defines `speakable` on
   * Article and WebPage only, so on a WebSite node parsers dropped it.
   * Pass it to `buildWebPage` (or `buildArticle`) for the page instead.
   */
  speakable?: { cssSelector: string[] } | null;
};

export function buildWebsite(input: WebsiteInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "WebSite",
    "@id": ids.website,
    name: input.name,
    url: input.url,
    publisher: { "@id": siteEntityId(ids) },
  };
  if (input.description) node.description = input.description;
  if (input.inLanguage) node.inLanguage = input.inLanguage;
  if (input.potentialAction) {
    node.potentialAction = {
      "@type": input.potentialAction.type,
      target: { "@type": "EntryPoint", urlTemplate: input.potentialAction.targetUrlTemplate },
      ...(input.potentialAction.resultType
        ? { result: { "@type": input.potentialAction.resultType } }
        : {}),
    };
  }
  return node;
}

/** Convenience for the two nodes almost every page includes: Organization +
 * WebSite. A founder/team Person is deliberately NOT bundled here -- not
 * every business has one canonical figurehead -- add `buildPerson(...)`
 * alongside this in the consumer if it does. */
export function buildSpine(
  organizationInput: OrganizationInput,
  websiteInput: WebsiteInput,
  ids: GraphIds,
  types?: string | string[],
): [ReturnType<typeof buildOrganization>, ReturnType<typeof buildWebsite>] {
  return [buildOrganization(organizationInput, ids, types), buildWebsite(websiteInput, ids)];
}

export type PersonInput = {
  name: string;
  slug: string;
  /** Another name the person is known by (a spelling, a stage name). */
  alternateName?: Nullable<string>;
  /** The person's own page or site. In person mode, usually the site URL. */
  url?: Nullable<string>;
  jobTitle?: Nullable<string>;
  /** Where the person lives or is based, by name (e.g. "Manchester"),
   * emitted as a `homeLocation` Place literal. A town, not an address. */
  homeLocation?: Nullable<string>;
  description?: Nullable<string>;
  imageUrl?: Nullable<string>;
  sameAs?: string[];
  credentials?: Array<{ label: string; number?: Nullable<string>; url?: Nullable<string> }>;
  /** Professional credentials as `EducationalOccupationalCredential` -- the
   * correct schema.org shape for a regulator registration, professional-body
   * membership, or qualification (distinct from `credentials` above, which
   * emits the weaker generic `identifier`/`PropertyValue` shape). */
  hasCredential?: Array<{
    category: string;
    name: string;
    identifier?: Nullable<string>;
    url?: Nullable<string>;
  }>;
  /** Pre-built OfferCatalog (see buildOfferCatalog), passed through as-is --
   * for an independent practitioner whose own services are worth listing on
   * their Person node, distinct from the Organization they work for. */
  hasOfferCatalog?: Record<string, unknown>;
};

export function buildPerson(input: PersonInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Person",
    "@id": ids.person(input.slug),
    name: input.name,
  };
  // In person mode there is no Organization for the person to work for.
  if (!ids.siteEntity) node.worksFor = { "@id": ids.org };
  if (input.alternateName) node.alternateName = input.alternateName;
  if (input.url) node.url = input.url;
  if (input.jobTitle) node.jobTitle = input.jobTitle;
  if (input.homeLocation) node.homeLocation = { "@type": "Place", name: input.homeLocation };
  if (input.description) node.description = input.description;
  if (input.imageUrl) node.image = input.imageUrl;
  if (input.sameAs && input.sameAs.length > 0) node.sameAs = input.sameAs;
  if (input.credentials && input.credentials.length > 0) {
    node.identifier = input.credentials
      .filter((c) => c.number)
      .map((c) => ({
        "@type": "PropertyValue",
        propertyID: c.label,
        value: c.number,
        ...(c.url ? { url: c.url } : {}),
      }));
  }
  if (input.hasCredential && input.hasCredential.length > 0) {
    node.hasCredential = input.hasCredential.map((c) => ({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: c.category,
      name: c.name,
      ...(c.identifier ? { identifier: c.identifier } : {}),
      ...(c.url ? { url: c.url } : {}),
    }));
  }
  if (input.hasOfferCatalog) node.hasOfferCatalog = input.hasOfferCatalog;
  return node;
}

export type PlaceInput = {
  name: string;
  slug: string;
  description?: Nullable<string>;
  postcodeArea?: Nullable<string>;
  postcodes?: Nullable<string[]>;
  /** County/region name, expressed as a nested AdministrativeArea literal on
   * this Place -- not a second, unlinked areaServed entry. Use when there's
   * no separate document/entity for the county itself. */
  county?: Nullable<string>;
};

export function buildPlace(input: PlaceInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Place",
    "@id": ids.place(input.slug),
    name: input.name,
  };
  if (input.description) node.description = input.description;
  if (input.postcodeArea) {
    node.additionalProperty = {
      "@type": "PropertyValue",
      name: "postcodeArea",
      value: input.postcodeArea,
    };
  } else if (input.postcodes && input.postcodes.length > 0) {
    node.additionalProperty = {
      "@type": "PropertyValue",
      name: "postcodes",
      value: input.postcodes.join(", "),
    };
  }
  if (input.county) {
    node.containedInPlace = { "@type": "AdministrativeArea", name: input.county };
  }
  return node;
}

export type ServiceInput = {
  name: string;
  slug: string;
  description?: Nullable<string>;
  serviceType?: Nullable<string>;
  priceFromMinor?: Nullable<number>;
  priceUnit?: Nullable<string>;
  url: string;
};

export function buildService(input: ServiceInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Service",
    "@id": ids.service(input.slug),
    name: input.name,
    url: input.url,
    provider: { "@id": siteEntityId(ids) },
    // No `isPartOf` here: schema.org defines it on CreativeWork only, and a
    // Service is an Intangible, so parsers dropped it. The service's own
    // WebPage node carries the link to the WebSite.
  };
  if (input.description) node.description = input.description;
  if (input.serviceType) node.serviceType = input.serviceType;
  if (input.priceFromMinor) {
    node.offers = {
      "@type": "Offer",
      price: (input.priceFromMinor / 100).toFixed(2),
      priceCurrency: "GBP",
      ...(input.priceUnit ? { description: input.priceUnit } : {}),
    };
  }
  return node;
}

/** OfferCatalog whose Offers point at the same Service `@id`s the individual
 * service pages emit, rather than re-serialising each as an anonymous inline
 * literal. Callers must include the corresponding buildService(...) nodes in
 * the same graph. */
export function buildOfferCatalog(name: string, services: Array<{ slug: string }>, ids: GraphIds) {
  return {
    "@type": "OfferCatalog",
    name,
    itemListElement: services.map((s) => ({
      "@type": "Offer",
      itemOffered: { "@id": ids.service(s.slug) },
    })),
  };
}

export type FAQInput = { question: string; answerText: string };

/**
 * @deprecated Google stopped showing the FAQ rich result on 7 May 2026 and
 * removed its documentation. The markup is still valid schema.org and this
 * builder still works, so existing pages need no change; just don't add
 * FAQPage markup expecting a search feature. Kept until the next major.
 */
export function buildFAQPage(faqs: FAQInput[], opts?: { id?: string; speakable?: boolean }) {
  if (faqs.length === 0) return null;
  const node: Record<string, unknown> = {
    "@type": "FAQPage",
    ...(opts?.id ? { "@id": opts.id } : {}),
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answerText },
    })),
  };
  if (opts?.speakable) {
    node.speakable = {
      "@type": "SpeakableSpecification",
      cssSelector: ["[data-speakable-question]", "[data-speakable-answer]"],
    };
  }
  return node;
}

/** `url` is optional per schema.org's own BreadcrumbList spec -- Google's
 * guidance is to omit it for the current page and for any crumb that has no
 * real navigable URL yet, rather than pointing structured data at a URL
 * that doesn't resolve. */
export type BreadcrumbItem = { name: string; url?: Nullable<string> };

export function buildBreadcrumbs(items: BreadcrumbItem[], id?: string) {
  return {
    "@type": "BreadcrumbList",
    ...(id ? { "@id": id } : {}),
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      ...(item.url ? { item: item.url } : {}),
    })),
  };
}

export function buildItemList(items: { name: string; url: string }[]) {
  return {
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: item.url,
    })),
  };
}

export type ArticleInput = {
  slug: string;
  headline: string;
  description?: Nullable<string>;
  datePublished?: Nullable<string>;
  dateModified?: Nullable<string>;
  imageUrl?: Nullable<string>;
  /** slug of a Person node elsewhere in the same graph (see buildPerson). */
  authorSlug?: Nullable<string>;
  speakable?: { cssSelector: string[] };
};

export function buildArticle(input: ArticleInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Article",
    "@id": ids.article(input.slug),
    headline: input.headline,
    publisher: { "@id": siteEntityId(ids) },
    isPartOf: { "@id": ids.website },
  };
  if (input.description) node.description = input.description;
  if (input.datePublished) node.datePublished = input.datePublished;
  if (input.dateModified) node.dateModified = input.dateModified;
  if (input.imageUrl) node.image = [input.imageUrl];
  if (input.authorSlug) node.author = { "@id": ids.person(input.authorSlug) };
  if (input.speakable) {
    node.speakable = { "@type": "SpeakableSpecification", cssSelector: input.speakable.cssSelector };
  }
  return node;
}

/** Generic per-page identity node. One per page, linked to the sitewide
 * WebSite and the site's main entity (Organization, or Person in person mode)
 * by @id rather than a page re-declaring either. */
export type WebPageInput = {
  path: string;
  url: string;
  name: string;
  description?: Nullable<string>;
  dateModified?: Nullable<string>;
  inLanguage?: Nullable<string>;
  /** CSS selectors schema.org's `speakable` should read aloud (voice
   * assistants) -- e.g. `['h1', '[data-speakable]']`. Valid on WebPage and
   * Article only, which is why it lives here and not on WebSite. */
  speakable?: { cssSelector: string[] } | null;
};

export function buildWebPage(input: WebPageInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "WebPage",
    "@id": ids.webpage(input.path),
    url: input.url,
    name: input.name,
    isPartOf: { "@id": ids.website },
    about: { "@id": siteEntityId(ids) },
  };
  if (input.description) node.description = input.description;
  if (input.dateModified) node.dateModified = input.dateModified;
  if (input.inLanguage) node.inLanguage = input.inLanguage;
  if (input.speakable) {
    node.speakable = { "@type": "SpeakableSpecification", cssSelector: input.speakable.cssSelector };
  }
  return node;
}

export type ContactPageInput = { path: string; url: string; name: string };

/** `mainEntity` references the site's main entity by @id (the Organization,
 * or the Person in person mode) -- see
 * `OrganizationInput.contactPoint` for the actual contact-point data, rather
 * than re-declaring a second, disconnected Organization literal here. */
export function buildContactPage(input: ContactPageInput, ids: GraphIds) {
  return {
    "@type": "ContactPage",
    "@id": ids.webpage(input.path),
    url: input.url,
    name: input.name,
    isPartOf: { "@id": ids.website },
    mainEntity: { "@id": siteEntityId(ids) },
  };
}

export type ProfilePageInput = {
  path: string;
  url: string;
  name: string;
  description?: Nullable<string>;
  /** slug of the Person the page is about (see buildPerson). Defaults to the
   * site's Person in person mode; required on a business site (a team
   * member's profile page). */
  personSlug?: Nullable<string>;
  dateCreated?: Nullable<string>;
  dateModified?: Nullable<string>;
  inLanguage?: Nullable<string>;
  speakable?: { cssSelector: string[] } | null;
};

/**
 * A page about one person: schema.org's ProfilePage, which Google reads for
 * profile and about pages. `mainEntity` is the Person by @id, so the page
 * carries no second copy of them. It takes the page's `ids.webpage(path)`
 * id, so emit it *instead of* `buildWebPage` for that path, not beside it:
 * two page nodes on one path share an @id, which `findGraphIssues` reports.
 */
export function buildProfilePage(input: ProfilePageInput, ids: GraphIds) {
  const personId = input.personSlug ? ids.person(input.personSlug) : ids.siteEntity;
  if (!personId) {
    throw new Error(
      "buildProfilePage: no person to point at. Pass personSlug, or build the ids in person mode (createGraphIds(url, { person })).",
    );
  }
  const node: Record<string, unknown> = {
    "@type": "ProfilePage",
    "@id": ids.webpage(input.path),
    url: input.url,
    name: input.name,
    isPartOf: { "@id": ids.website },
    mainEntity: { "@id": personId },
  };
  if (input.description) node.description = input.description;
  if (input.dateCreated) node.dateCreated = input.dateCreated;
  if (input.dateModified) node.dateModified = input.dateModified;
  if (input.inLanguage) node.inLanguage = input.inLanguage;
  if (input.speakable) {
    node.speakable = { "@type": "SpeakableSpecification", cssSelector: input.speakable.cssSelector };
  }
  return node;
}

export type CollectionPageInput = {
  path: string;
  url: string;
  name: string;
  items: Array<{ name: string; url: string }>;
  inLanguage?: Nullable<string>;
};

export function buildCollectionPage(input: CollectionPageInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "CollectionPage",
    "@id": ids.webpage(input.path),
    url: input.url,
    name: input.name,
    isPartOf: { "@id": ids.website },
    about: { "@id": siteEntityId(ids) },
    mainEntity: buildItemList(input.items),
  };
  if (input.inLanguage) node.inLanguage = input.inLanguage;
  return node;
}

export type ReviewInput = {
  authorName: string;
  reviewBody: string;
  ratingValue?: number | null;
  url?: Nullable<string>;
  /** ISO 8601. When did the review get published -- distinct from `reply.updateTime`. */
  datePublished?: Nullable<string>;
  /** A business's single reply to this review (GBP review replies are 1:1,
   * always from the business itself -- never a third party -- so this
   * carries no separate author field of its own; it's attributed to the
   * sitewide Organization by @id, same as `itemReviewed`). */
  reply?: {
    text: string;
    /** ISO 8601, when the reply was posted/last edited. */
    dateCreated?: Nullable<string>;
  } | null;
};

/**
 * `itemReviewed` references the sitewide Organization by @id. No `@id` of
 * its own -- nothing else in the graph needs to reference a testimonial.
 *
 * A review of the business, published on the business's own site, is what
 * Google calls "self-serving": valid markup, but not eligible for review
 * stars in search results. Google's guidelines limit Organization and
 * LocalBusiness review snippets to sites that review *other* businesses,
 * and say you won't get a manual action just for having it. Emit it for
 * the entity graph, not in the hope of stars. `findGraphIssues(graph,
 * { siteEntityId })` reports it.
 */
export function buildReview(input: ReviewInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Review",
    itemReviewed: { "@id": siteEntityId(ids) },
    author: { "@type": "Person", name: input.authorName },
    reviewBody: input.reviewBody,
  };
  if (typeof input.ratingValue === "number" && input.ratingValue >= 1 && input.ratingValue <= 5) {
    node.reviewRating = {
      "@type": "Rating",
      ratingValue: input.ratingValue,
      bestRating: 5,
      worstRating: 1,
    };
  }
  if (input.url) node.url = input.url;
  if (input.datePublished) node.datePublished = input.datePublished;
  if (input.reply?.text) {
    const comment: Record<string, unknown> = {
      "@type": "Comment",
      text: input.reply.text,
      author: { "@id": siteEntityId(ids) },
    };
    if (input.reply.dateCreated) comment.dateCreated = input.reply.dateCreated;
    // `comment` is a standard CreativeWork property Review inherits -- no
    // custom/non-standard property invented here.
    node.comment = comment;
  }
  return node;
}

export type ProductInput = {
  slug: string;
  name: string;
  url: string;
  imageUrl?: Nullable<string>;
  brandName?: Nullable<string>;
  category?: Nullable<string>;
  description?: Nullable<string>;
  /** Rendered as PropertyValue rows -- spec-sheet style facts about the
   * product (e.g. engine, power), not generic Organization identifiers. */
  additionalProperty?: Array<{ name: string; value: string }>;
  /** Omit entirely for a rate-on-application product with no public price --
   * an Offer with a fabricated price is invalid structured data. */
  offers?: {
    price: string;
    priceCurrency: string;
    /** e.g. "DAY" for a day-rate rental. Adds a UnitPriceSpecification
     * alongside the flat Offer price when set. */
    unitText?: Nullable<string>;
    availability?: Nullable<string>;
    /** ISO 8601 date or datetime the offer becomes available -- pairs with a
     * `PreOrder` availability to say *when* the pre-order turns into a sale.
     * Passed through verbatim rather than parsed: the consumer owns the
     * timezone decision, and a Date round-trip here would silently move a
     * launch that was authored as a local wall-clock time. */
    availabilityStarts?: Nullable<string>;
    /** @id ref to the Organization node selling this product -- without
     * this, consumers fall back to a disconnected `{'@type':
     * 'Organization', name: ...}` literal, the exact "island" bug this
     * package exists to fix. */
    sellerId?: Nullable<string>;
  } | null;
  /** `number` for a computed/live value; `string` to preserve a source
   * literal's exact representation verbatim (see Organization's
   * aggregateRating for the same reasoning). Unlike Organization, no
   * bestRating/worstRating defaults are added -- a Product's rating is
   * often narrower provenance than the sitewide one, so this stays a
   * plain pass-through of exactly what's given. */
  aggregateRating?: { ratingValue: number | string; reviewCount: number | string } | null;
};

export function buildProduct(input: ProductInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "Product",
    "@id": ids.product(input.slug),
    name: input.name,
    url: input.url,
  };
  if (input.imageUrl) node.image = input.imageUrl;
  if (input.brandName) node.brand = { "@type": "Brand", name: input.brandName };
  if (input.category) node.category = input.category;
  if (input.description) node.description = input.description;
  if (input.additionalProperty && input.additionalProperty.length > 0) {
    node.additionalProperty = input.additionalProperty.map((p) => ({
      "@type": "PropertyValue",
      ...p,
    }));
  }
  if (input.offers) {
    const offer: Record<string, unknown> = {
      "@type": "Offer",
      priceCurrency: input.offers.priceCurrency,
      price: input.offers.price,
      availability: input.offers.availability ?? "https://schema.org/InStock",
      url: input.url,
    };
    if (input.offers.unitText) {
      offer.priceSpecification = {
        "@type": "UnitPriceSpecification",
        price: input.offers.price,
        priceCurrency: input.offers.priceCurrency,
        unitText: input.offers.unitText,
      };
    }
    if (input.offers.availabilityStarts) offer.availabilityStarts = input.offers.availabilityStarts;
    if (input.offers.sellerId) offer.seller = { "@id": input.offers.sellerId };
    node.offers = offer;
  }
  if (input.aggregateRating) {
    node.aggregateRating = { "@type": "AggregateRating", ...input.aggregateRating };
  }
  return node;
}

export type SoftwareApplicationInput = {
  slug: string;
  name: string;
  applicationCategory: string;
  operatingSystem?: Nullable<string>;
  description?: Nullable<string>;
  url?: Nullable<string>;
  /** @id ref to the Organization node that publishes this software --
   * schema.org's SoftwareApplication inherits `publisher` from
   * CreativeWork. Optional since not every consumer's Organization is
   * the software's own publisher (e.g. a marketplace listing). */
  publisherId?: Nullable<string>;
  offers?: Array<{ name: string; price: string; priceCurrency: string; url?: Nullable<string> }>;
};

/** For a SaaS product's own marketing site -- distinct from Product/
 * Service, which model a physical good or a booked service. Reuses the
 * `product` @id namespace (both are "sellable things" in schema.org's
 * ontology) rather than adding a fourth id-kind for a shape most
 * consumers in this portfolio will never need. */
export function buildSoftwareApplication(input: SoftwareApplicationInput, ids: GraphIds) {
  const node: Record<string, unknown> = {
    "@type": "SoftwareApplication",
    "@id": ids.product(input.slug),
    name: input.name,
    applicationCategory: input.applicationCategory,
  };
  if (input.operatingSystem) node.operatingSystem = input.operatingSystem;
  if (input.description) node.description = input.description;
  if (input.url) node.url = input.url;
  if (input.publisherId) node.publisher = { "@id": input.publisherId };
  if (input.offers && input.offers.length > 0) {
    node.offers = input.offers.map((o) => ({
      "@type": "Offer",
      name: o.name,
      price: o.price,
      priceCurrency: o.priceCurrency,
      ...(o.url ? { url: o.url } : {}),
    }));
  }
  return node;
}
