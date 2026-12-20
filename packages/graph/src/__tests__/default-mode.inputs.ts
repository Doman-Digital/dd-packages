// Every builder, every optional field set, ids built the default way. The
// output of this file is pinned in fixtures/default-mode.json, written from
// graph 0.7.1 before person mode existed: default-mode.test.ts fails if a
// later change moves one byte of what a business site already emits.

import { createGraphIds } from "../ids";
import {
  buildArticle,
  buildBreadcrumbs,
  buildCollectionPage,
  buildContactPage,
  buildFAQPage,
  buildItemList,
  buildOfferCatalog,
  buildOrganization,
  buildPerson,
  buildPlace,
  buildProduct,
  buildReview,
  buildService,
  buildSoftwareApplication,
  buildSpine,
  buildWebPage,
  buildWebsite,
} from "../nodes";

const SITE_URL = "https://example-electrician.co.uk";

export function buildEveryDefaultNode(): Record<string, unknown> {
  const ids = createGraphIds(SITE_URL);
  const org = {
    name: "Acme Electrical",
    legalName: "Acme Electrical Ltd",
    alternateName: "Acme",
    description: "Domestic and commercial electricians.",
    url: SITE_URL,
    phone: "+44 20 0000 0000",
    email: "hello@example-electrician.co.uk",
    logoUrl: `${SITE_URL}/logo.png`,
    image: [`${SITE_URL}/van.jpg`],
    address: { streetAddress: "1 High Street", locality: "Uxbridge", region: "Greater London", postalCode: "UB8 1AA", country: "GB" },
    geo: { latitude: "51.5", longitude: "-0.48" },
    priceRange: "££",
    openingHours: "Mo-Fr 08:00-17:00",
    openingHoursSpecification: [{ dayOfWeek: ["Monday"], opens: "08:00", closes: "17:00" }],
    areaServed: ["Uxbridge", "Hillingdon"],
    sameAs: ["https://www.facebook.com/acme"],
    foundingDate: "2018",
    aggregateRating: { ratingValue: 4.9, reviewCount: 12 },
    hasOfferCatalog: buildOfferCatalog("Services", [{ slug: "rewiring" }], ids),
    founderId: ids.person("jo"),
    contactPoint: [{ contactType: "customer service", email: "a@b.c", telephone: "1", areaServed: "GB", availableLanguage: ["en"] }],
    identifiers: [{ propertyID: "Companies House", name: "Company number", value: "123", url: "https://x.test" }],
    hasMap: "https://maps.example/acme",
    paymentAccepted: "Cash, Card",
    currenciesAccepted: "GBP",
  };
  const website = {
    name: "Acme Electrical",
    url: SITE_URL,
    description: "Electricians in Uxbridge.",
    inLanguage: "en-GB",
    potentialAction: { type: "ReserveAction", targetUrlTemplate: `${SITE_URL}/book`, resultType: "Reservation" },
  };
  return {
    ids,
    organization: buildOrganization(org, ids, ["LocalBusiness", "Electrician"]),
    spine: buildSpine({ name: "Acme", description: "x", url: SITE_URL }, { name: "Acme", url: SITE_URL }, ids),
    website: buildWebsite(website, ids),
    websiteMinimal: buildWebsite({ name: "Acme", url: SITE_URL }, ids),
    person: buildPerson(
      {
        name: "Jo Bloggs",
        slug: "jo",
        jobTitle: "Electrician",
        description: "Founder.",
        imageUrl: `${SITE_URL}/jo.jpg`,
        sameAs: ["https://www.linkedin.com/in/jo"],
        credentials: [{ label: "NICEIC", number: "123", url: "https://niceic.test" }],
        hasCredential: [{ category: "Registration", name: "NICEIC Approved Contractor", identifier: "123", url: "https://niceic.test" }],
        hasOfferCatalog: buildOfferCatalog("Jo's services", [{ slug: "rewiring" }], ids),
      },
      ids,
    ),
    personMinimal: buildPerson({ name: "Jo Bloggs", slug: "jo" }, ids),
    place: buildPlace({ name: "Uxbridge", slug: "uxbridge", description: "Town.", postcodeArea: "UB8", county: "Greater London" }, ids),
    service: buildService(
      { name: "Rewiring", slug: "rewiring", description: "Full rewires.", serviceType: "Electrical", priceFromMinor: 250000, priceUnit: "per house", url: `${SITE_URL}/services/rewiring` },
      ids,
    ),
    faq: buildFAQPage([{ question: "Q?", answerText: "A." }], { id: `${SITE_URL}/faq#faq`, speakable: true }),
    breadcrumbs: buildBreadcrumbs([{ name: "Home", url: SITE_URL }, { name: "Here" }], ids.breadcrumb("/x")),
    itemList: buildItemList([{ name: "A", url: `${SITE_URL}/a` }]),
    article: buildArticle(
      { slug: "guide", headline: "Guide", description: "About.", datePublished: "2026-01-01", dateModified: "2026-02-01", imageUrl: `${SITE_URL}/g.jpg`, authorSlug: "jo", speakable: { cssSelector: ["h1"] } },
      ids,
    ),
    webPage: buildWebPage(
      { path: "/", url: SITE_URL, name: "Home", description: "Home.", dateModified: "2026-01-01", inLanguage: "en-GB", speakable: { cssSelector: ["h1"] } },
      ids,
    ),
    contactPage: buildContactPage({ path: "/contact", url: `${SITE_URL}/contact`, name: "Contact" }, ids),
    collectionPage: buildCollectionPage(
      { path: "/services", url: `${SITE_URL}/services`, name: "Services", items: [{ name: "A", url: `${SITE_URL}/a` }], inLanguage: "en-GB" },
      ids,
    ),
    review: buildReview(
      { authorName: "Sam", reviewBody: "Great.", ratingValue: 5, url: "https://g.page/r/x", datePublished: "2026-01-01", reply: { text: "Thanks.", dateCreated: "2026-01-02" } },
      ids,
    ),
    product: buildProduct(
      {
        slug: "van",
        name: "Van hire",
        url: `${SITE_URL}/van`,
        imageUrl: `${SITE_URL}/van.jpg`,
        brandName: "Ford",
        category: "Vans",
        description: "A van.",
        additionalProperty: [{ name: "Engine", value: "2.0" }],
        offers: { price: "80.00", priceCurrency: "GBP", unitText: "DAY", availability: "https://schema.org/PreOrder", availabilityStarts: "2026-10-01", sellerId: ids.org },
        aggregateRating: { ratingValue: "4.8", reviewCount: "20" },
      },
      ids,
    ),
    software: buildSoftwareApplication(
      {
        slug: "app",
        name: "App",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: "An app.",
        url: `${SITE_URL}/app`,
        publisherId: ids.org,
        offers: [{ name: "Monthly", price: "10.00", priceCurrency: "GBP", url: `${SITE_URL}/app/buy` }],
      },
      ids,
    ),
  };
}
