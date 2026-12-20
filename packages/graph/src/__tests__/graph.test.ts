import { describe, expect, it } from "vitest";
import { createGraphIds, siteEntityId } from "../ids";
import { buildGraph, findGraphIssues } from "../graph";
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
  buildProfilePage,
  buildReview,
  buildService,
  buildSoftwareApplication,
  buildSpine,
  buildWebPage,
  buildWebsite,
} from "../nodes";

const SITE_URL = "https://example-electrician.co.uk";

const ORG_INPUT = {
  name: "Acme Electrical",
  description: "Domestic and commercial electricians.",
  url: SITE_URL,
};
const WEBSITE_INPUT = { name: "Acme Electrical", url: SITE_URL };

describe("findGraphIssues", () => {
  it("is clean for a spine + service + place graph with proper @id refs", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine(ORG_INPUT, WEBSITE_INPUT, ids, "Electrician"),
      buildPlace({ name: "Uxbridge", slug: "uxbridge", county: "Greater London" }, ids),
      buildService({ name: "Rewiring", slug: "rewiring", url: `${SITE_URL}/services/rewiring` }, ids),
      buildBreadcrumbs([{ name: "Home", url: SITE_URL }], ids.breadcrumb("/")),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });

  it("flags an unresolved @id ref -- the exact bug this package exists to catch", () => {
    const ids = createGraphIds(SITE_URL);
    // Service.provider is always {'@id': ids.org}; if the Organization node
    // itself never makes it into the graph, that ref dangles.
    const graph = buildGraph([buildService({ name: "Rewiring", slug: "rewiring", url: "x" }, ids)]);

    const issues = findGraphIssues(graph);
    expect(issues.some((i) => i.includes("unresolved @id ref") && i.includes(ids.org))).toBe(true);
  });

  it("flags two differently-typed nodes sharing the same @id", () => {
    const ids = createGraphIds(SITE_URL);
    const [organization, website] = buildSpine(ORG_INPUT, WEBSITE_INPUT, ids);
    // Reproduces the live bug on a salon site: an Organization and an unrelated
    // node type emitted with the identical @id, which JSON-LD parsers merge
    // into one contradictory node.
    const impostor = { "@type": "NailSalon", "@id": ids.org, name: "Someone Else" };
    const graph = buildGraph([organization, website, impostor]);

    const issues = findGraphIssues(graph);
    expect(issues.some((i) => i.includes("duplicate @id") && i.includes(ids.org))).toBe(true);
  });

  it("resolves an OfferCatalog whose Offers reference included Service nodes", () => {
    const ids = createGraphIds(SITE_URL);
    const services = [{ slug: "rewiring", name: "Rewiring", url: `${SITE_URL}/services/rewiring` }];
    const graph = buildGraph([
      ...buildSpine(
        { ...ORG_INPUT, hasOfferCatalog: buildOfferCatalog("Electrical Services", services, ids) },
        WEBSITE_INPUT,
        ids,
      ),
      ...services.map((s) => buildService(s, ids)),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });

  it("flags an OfferCatalog referencing a Service left out of the graph", () => {
    const ids = createGraphIds(SITE_URL);
    const services = [{ slug: "rewiring", name: "Rewiring", url: `${SITE_URL}/services/rewiring` }];
    const graph = buildGraph([
      ...buildSpine(
        { ...ORG_INPUT, hasOfferCatalog: buildOfferCatalog("Electrical Services", services, ids) },
        WEBSITE_INPUT,
        ids,
      ),
    ]);

    const issues = findGraphIssues(graph);
    expect(issues.some((i) => i.includes("unresolved @id ref") && i.includes(ids.service("rewiring")))).toBe(true);
  });

  it("resolves a Person referenced by both Organization.founder and Article.author", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine({ ...ORG_INPUT, founderId: ids.person("founder") }, WEBSITE_INPUT, ids),
      buildPerson({ name: "Ryan", slug: "founder", jobTitle: "Owner" }, ids),
      buildArticle({ slug: "eicr-guide", headline: "What is an EICR?", authorSlug: "founder" }, ids),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });
});

describe("buildSpine / buildOrganization / buildWebsite", () => {
  it("gives Organization and WebSite stable, cross-linked @ids", () => {
    const ids = createGraphIds(SITE_URL);
    const [organization, website] = buildSpine(ORG_INPUT, WEBSITE_INPUT, ids, "Electrician");

    expect(organization["@id"]).toBe(ids.org);
    expect(organization["@type"]).toBe("Electrician");
    expect(website["@id"]).toBe(ids.website);
    expect(website.publisher).toEqual({ "@id": ids.org });
  });

  it("only sets founder when founderId is provided -- not every business has one figurehead", () => {
    const ids = createGraphIds(SITE_URL);
    const withFounder = buildOrganization({ ...ORG_INPUT, founderId: ids.person("founder") }, ids);
    const withoutFounder = buildOrganization(ORG_INPUT, ids);

    expect(withFounder.founder).toEqual({ "@id": ids.person("founder") });
    expect(withoutFounder.founder).toBeUndefined();
  });

  it("uses root-anchored ids, independent of any consumer's routing", () => {
    const ids = createGraphIds(SITE_URL);
    expect(ids.org).toBe(`${SITE_URL}/#organization`);
    expect(ids.website).toBe(`${SITE_URL}/#website`);
    expect(ids.service("rewiring")).toBe(`${SITE_URL}/#service-rewiring`);
    expect(ids.place("uxbridge")).toBe(`${SITE_URL}/#place-uxbridge`);
    expect(ids.person("founder")).toBe(`${SITE_URL}/#person-founder`);
  });
});

describe("buildService", () => {
  it("references the org by @id instead of nesting a literal", () => {
    const ids = createGraphIds(SITE_URL);
    const service = buildService({ name: "Rewiring", slug: "rewiring", url: "x" }, ids);

    expect(service.provider).toEqual({ "@id": ids.org });
    expect(service["@id"]).toBe(ids.service("rewiring"));
  });

  it("does not emit isPartOf, which schema.org defines on CreativeWork only", () => {
    const ids = createGraphIds(SITE_URL);
    const service = buildService({ name: "Rewiring", slug: "rewiring", url: "x" }, ids);

    expect(service).not.toHaveProperty("isPartOf");
  });
});

describe("buildOrganization identifiers", () => {
  it("emits identifier PropertyValue rows only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withIdentifiers = buildOrganization(
      { ...ORG_INPUT, identifiers: [{ propertyID: "Companies House", value: "12345678" }] },
      ids,
    );
    const withoutIdentifiers = buildOrganization(ORG_INPUT, ids);

    expect(withIdentifiers.identifier).toEqual([
      { "@type": "PropertyValue", propertyID: "Companies House", value: "12345678" },
    ]);
    expect(withoutIdentifiers.identifier).toBeUndefined();
  });
});

describe("buildOrganization hasMap / paymentAccepted / currenciesAccepted", () => {
  it("emits each only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withFields = buildOrganization(
      {
        ...ORG_INPUT,
        hasMap: "https://maps.example.com/acme",
        paymentAccepted: "Cash, Credit Card, Debit Card",
        currenciesAccepted: "GBP",
      },
      ids,
    );
    const withoutFields = buildOrganization(ORG_INPUT, ids);

    expect(withFields.hasMap).toBe("https://maps.example.com/acme");
    expect(withFields.paymentAccepted).toBe("Cash, Credit Card, Debit Card");
    expect(withFields.currenciesAccepted).toBe("GBP");
    expect(withoutFields.hasMap).toBeUndefined();
    expect(withoutFields.paymentAccepted).toBeUndefined();
    expect(withoutFields.currenciesAccepted).toBeUndefined();
  });
});

describe("buildOrganization alternateName", () => {
  it("emits alternateName only when provided, distinct from legalName", () => {
    const ids = createGraphIds(SITE_URL);
    const withAlternate = buildOrganization({ ...ORG_INPUT, alternateName: "Also Known As" }, ids);
    const withoutAlternate = buildOrganization(ORG_INPUT, ids);

    expect(withAlternate.alternateName).toBe("Also Known As");
    expect(withoutAlternate.alternateName).toBeUndefined();
  });
});

describe("buildOrganization openingHours", () => {
  it("emits free-text openingHours distinct from openingHoursSpecification", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization({ ...ORG_INPUT, openingHours: "Appointments only" }, ids);

    expect(node.openingHours).toBe("Appointments only");
    expect(node.openingHoursSpecification).toBeUndefined();
  });
});

describe("buildOrganization address", () => {
  it("maps locality/region/country to the real schema.org PostalAddress property names", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      {
        ...ORG_INPUT,
        address: {
          streetAddress: "1 Example St",
          locality: "Uxbridge",
          region: "Greater London",
          postalCode: "UB10 9BZ",
          country: "GB",
        },
      },
      ids,
    );

    expect(node.address).toEqual({
      "@type": "PostalAddress",
      streetAddress: "1 Example St",
      addressLocality: "Uxbridge",
      addressRegion: "Greater London",
      postalCode: "UB10 9BZ",
      addressCountry: "GB",
    });
  });
});

describe("buildOrganization foundingDate", () => {
  it("emits foundingDate only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withDate = buildOrganization({ ...ORG_INPUT, foundingDate: "2018" }, ids);
    const withoutDate = buildOrganization(ORG_INPUT, ids);

    expect(withDate.foundingDate).toBe("2018");
    expect(withoutDate.foundingDate).toBeUndefined();
  });
});

describe("buildOrganization aggregateRating", () => {
  it("preserves a string-typed rating verbatim, not coerced to a number", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      { ...ORG_INPUT, aggregateRating: { ratingValue: "5.0", reviewCount: "411" } },
      ids,
    );

    expect(node.aggregateRating).toEqual({
      "@type": "AggregateRating",
      bestRating: 5,
      worstRating: 1,
      ratingValue: "5.0",
      reviewCount: "411",
    });
  });
});

describe("buildPerson", () => {
  it("emits sameAs and hasCredential as EducationalOccupationalCredential, distinct from identifier", () => {
    const ids = createGraphIds(SITE_URL);
    const person = buildPerson(
      {
        name: "Jane Doe",
        slug: "jane",
        sameAs: ["https://register.example/jane"],
        hasCredential: [{ category: "Professional regulator", name: "HCPC registration", identifier: "OT12345" }],
      },
      ids,
    );

    expect(person.sameAs).toEqual(["https://register.example/jane"]);
    expect(person.hasCredential).toEqual([
      {
        "@type": "EducationalOccupationalCredential",
        credentialCategory: "Professional regulator",
        name: "HCPC registration",
        identifier: "OT12345",
      },
    ]);
    expect(person.identifier).toBeUndefined();
  });

  it("passes hasOfferCatalog through as-is, for an independent practitioner's own services", () => {
    const ids = createGraphIds(SITE_URL);
    const catalog = { "@type": "OfferCatalog", name: "Jane's services", itemListElement: [] };
    const person = buildPerson({ name: "Jane Doe", slug: "jane", hasOfferCatalog: catalog }, ids);

    expect(person.hasOfferCatalog).toBe(catalog);
  });
});

describe("buildPlace", () => {
  it("expresses a county as containedInPlace, not a second disconnected areaServed entry", () => {
    const ids = createGraphIds(SITE_URL);
    const place = buildPlace({ name: "Hayes", slug: "hayes", county: "Greater London" }, ids);

    expect(place["@id"]).toBe(ids.place("hayes"));
    expect(place.containedInPlace).toEqual({ "@type": "AdministrativeArea", name: "Greater London" });
  });
});

describe("buildArticle", () => {
  it("references publisher/isPartOf/author by @id, no nested literals", () => {
    const ids = createGraphIds(SITE_URL);
    const article = buildArticle(
      { slug: "eicr-guide", headline: "What is an EICR?", authorSlug: "founder" },
      ids,
    );

    expect(article.publisher).toEqual({ "@id": ids.org });
    expect(article.isPartOf).toEqual({ "@id": ids.website });
    expect(article.author).toEqual({ "@id": ids.person("founder") });
  });
});

describe("buildWebPage", () => {
  it("references isPartOf/about by @id and uses the page-scoped webpage id", () => {
    const ids = createGraphIds(SITE_URL);
    const page = buildWebPage({ path: "/about", url: `${SITE_URL}/about`, name: "About" }, ids);

    expect(page["@id"]).toBe(ids.webpage("/about"));
    expect(page.isPartOf).toEqual({ "@id": ids.website });
    expect(page.about).toEqual({ "@id": ids.org });
  });
});

describe("buildContactPage", () => {
  it("references the sitewide Organization via mainEntity instead of a second literal", () => {
    const ids = createGraphIds(SITE_URL);
    const page = buildContactPage({ path: "/contact", url: `${SITE_URL}/contact`, name: "Contact" }, ids);

    expect(page.mainEntity).toEqual({ "@id": ids.org });
    expect(page["@id"]).toBe(ids.webpage("/contact"));
  });
});

describe("buildCollectionPage", () => {
  it("builds mainEntity as an ItemList and references isPartOf/about by @id", () => {
    const ids = createGraphIds(SITE_URL);
    const page = buildCollectionPage(
      {
        path: "/resources",
        url: `${SITE_URL}/resources`,
        name: "Resources",
        items: [{ name: "Guide", url: `${SITE_URL}/resources/guide` }],
      },
      ids,
    );

    expect(page.isPartOf).toEqual({ "@id": ids.website });
    expect(page.about).toEqual({ "@id": ids.org });
    expect(page.mainEntity).toEqual({
      "@type": "ItemList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "Guide", url: `${SITE_URL}/resources/guide` }],
    });
  });
});

describe("buildReview", () => {
  it("references itemReviewed by @id and omits reviewRating when no rating is given", () => {
    const ids = createGraphIds(SITE_URL);
    const review = buildReview({ authorName: "Jane", reviewBody: "Great service." }, ids);

    expect(review.itemReviewed).toEqual({ "@id": ids.org });
    expect(review.reviewRating).toBeUndefined();
  });

  it("includes reviewRating when a valid 1-5 rating is given", () => {
    const ids = createGraphIds(SITE_URL);
    const review = buildReview({ authorName: "Jane", reviewBody: "Great service.", ratingValue: 5 }, ids);

    expect(review.reviewRating).toEqual({ "@type": "Rating", ratingValue: 5, bestRating: 5, worstRating: 1 });
  });

  it("omits comment when no reply is given", () => {
    const ids = createGraphIds(SITE_URL);
    const review = buildReview({ authorName: "Jane", reviewBody: "Great service." }, ids);

    expect(review.comment).toBeUndefined();
  });

  it("maps a reply to a Comment attributed to the Organization by @id, not a nested literal", () => {
    const ids = createGraphIds(SITE_URL);
    const review = buildReview(
      {
        authorName: "Jane",
        reviewBody: "Great service.",
        datePublished: "2026-06-08",
        reply: { text: "Thanks Jane!", dateCreated: "2026-06-09" },
      },
      ids,
    );

    expect(review.datePublished).toBe("2026-06-08");
    expect(review.comment).toEqual({
      "@type": "Comment",
      text: "Thanks Jane!",
      author: { "@id": ids.org },
      dateCreated: "2026-06-09",
    });
  });

  it("omits comment when reply text is empty, even if the reply object is present", () => {
    const ids = createGraphIds(SITE_URL);
    const review = buildReview(
      { authorName: "Jane", reviewBody: "Great service.", reply: { text: "" } },
      ids,
    );

    expect(review.comment).toBeUndefined();
  });
});

describe("buildSoftwareApplication", () => {
  it("links publisher by @id and maps offers, only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const bare = buildSoftwareApplication(
      { slug: "acme-app", name: "Acme App", applicationCategory: "BusinessApplication" },
      ids,
    );
    const full = buildSoftwareApplication(
      {
        slug: "acme-app",
        name: "Acme App",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        publisherId: ids.org,
        offers: [{ name: "Starter", price: "45", priceCurrency: "GBP" }],
      },
      ids,
    );

    expect(bare["@id"]).toBe(ids.product("acme-app"));
    expect(bare.publisher).toBeUndefined();
    expect(bare.offers).toBeUndefined();
    expect(full.publisher).toEqual({ "@id": ids.org });
    expect(full.offers).toEqual([{ "@type": "Offer", name: "Starter", price: "45", priceCurrency: "GBP" }]);
  });
});

describe("buildBreadcrumbs", () => {
  it("omits item for a crumb with no url, per schema.org's own optionality", () => {
    const node = buildBreadcrumbs([
      { name: "Home", url: SITE_URL },
      { name: "Self-drive" },
      { name: "London" },
    ]);

    expect(node.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Self-drive" },
      { "@type": "ListItem", position: 3, name: "London" },
    ]);
  });
});

describe("buildProduct", () => {
  it("omits offers for a rate-on-application product and includes it otherwise", () => {
    const ids = createGraphIds(SITE_URL);
    const poa = buildProduct(
      { slug: "huracan-london", name: "Huracán hire, London", url: `${SITE_URL}/huracan-london` },
      ids,
    );
    const priced = buildProduct(
      {
        slug: "huracan-london",
        name: "Huracán hire, London",
        url: `${SITE_URL}/huracan-london`,
        offers: { price: "1500", priceCurrency: "GBP", unitText: "DAY" },
      },
      ids,
    );

    expect(poa.offers).toBeUndefined();
    expect(priced.offers).toEqual({
      "@type": "Offer",
      priceCurrency: "GBP",
      price: "1500",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/huracan-london`,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: "1500",
        priceCurrency: "GBP",
        unitText: "DAY",
      },
    });
  });

  it("emits availabilityStarts verbatim alongside a PreOrder availability", () => {
    const ids = createGraphIds(SITE_URL);
    const product = buildProduct(
      {
        slug: "the-self-love-journal",
        name: "The Self-Love Journal",
        url: `${SITE_URL}/journal`,
        offers: {
          price: "32",
          priceCurrency: "GBP",
          availability: "https://schema.org/PreOrder",
          availabilityStarts: "2026-09-09T18:00:00+01:00",
        },
      },
      ids,
    );

    expect(product.offers).toEqual({
      "@type": "Offer",
      priceCurrency: "GBP",
      price: "32",
      availability: "https://schema.org/PreOrder",
      url: `${SITE_URL}/journal`,
      availabilityStarts: "2026-09-09T18:00:00+01:00",
    });
  });

  it("omits availabilityStarts when unset, so a plain offer gains no empty key", () => {
    const ids = createGraphIds(SITE_URL);
    const product = buildProduct(
      {
        slug: "huracan-london",
        name: "Huracán hire, London",
        url: `${SITE_URL}/huracan-london`,
        offers: { price: "1500", priceCurrency: "GBP" },
      },
      ids,
    );

    expect(product.offers).not.toHaveProperty("availabilityStarts");
  });

  it("preserves a string-typed aggregateRating verbatim, with no bestRating/worstRating defaults", () => {
    const ids = createGraphIds(SITE_URL);
    const product = buildProduct(
      {
        slug: "huracan-london",
        name: "Huracán hire, London",
        url: `${SITE_URL}/huracan-london`,
        aggregateRating: { ratingValue: "4.7", reviewCount: "180" },
      },
      ids,
    );

    expect(product.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: "4.7",
      reviewCount: "180",
    });
  });

  it("has a stable @id distinct from other product slugs", () => {
    const ids = createGraphIds(SITE_URL);
    const product = buildProduct(
      { slug: "huracan-london", name: "Huracán hire, London", url: `${SITE_URL}/huracan-london` },
      ids,
    );

    expect(product["@id"]).toBe(ids.product("huracan-london"));
  });

  it("emits offers.seller as an @id ref when sellerId is given, omits it otherwise", () => {
    const ids = createGraphIds(SITE_URL);
    const withSeller = buildProduct(
      {
        slug: "the-journal",
        name: "The Self-Love Journal",
        url: `${SITE_URL}/journal`,
        offers: { price: "32", priceCurrency: "GBP", sellerId: ids.org },
      },
      ids,
    );
    const withoutSeller = buildProduct(
      {
        slug: "the-journal",
        name: "The Self-Love Journal",
        url: `${SITE_URL}/journal`,
        offers: { price: "32", priceCurrency: "GBP" },
      },
      ids,
    );

    expect(withSeller.offers).toMatchObject({ seller: { "@id": ids.org } });
    expect((withoutSeller.offers as Record<string, unknown>).seller).toBeUndefined();
  });
});

describe("buildOrganization areaServed", () => {
  it("emits free-text areaServed when no areaServedIds are given", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization({ ...ORG_INPUT, areaServed: "London" }, ids);

    expect(node.areaServed).toBe("London");
  });

  it("emits an array of anonymous City literals when areaServed is a string array", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization({ ...ORG_INPUT, areaServed: ["Brackley", "Banbury"] }, ids);

    expect(node.areaServed).toEqual([
      { "@type": "City", name: "Brackley" },
      { "@type": "City", name: "Banbury" },
    ]);
  });

  it("prefers areaServedIds as @id refs when both are given", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      { ...ORG_INPUT, areaServed: "London", areaServedIds: [ids.place("london")] },
      ids,
    );

    expect(node.areaServed).toEqual([{ "@id": ids.place("london") }]);
  });

  it("emits a GeoCircle when areaServedGeoCircle is given and no areaServedIds", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      { ...ORG_INPUT, areaServedGeoCircle: { latitude: 51.7, longitude: -0.9, radiusMeters: "15000" } },
      ids,
    );

    expect(node.areaServed).toEqual({
      "@type": "GeoCircle",
      geoMidpoint: { "@type": "GeoCoordinates", latitude: 51.7, longitude: -0.9 },
      geoRadius: "15000",
    });
  });

  it("prefers areaServedIds over areaServedGeoCircle when both are given", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      {
        ...ORG_INPUT,
        areaServedIds: [ids.place("chinnor")],
        areaServedGeoCircle: { latitude: 51.7, longitude: -0.9, radiusMeters: "15000" },
      },
      ids,
    );

    expect(node.areaServed).toEqual([{ "@id": ids.place("chinnor") }]);
  });
});

describe("buildWebsite description", () => {
  it("emits description only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withDescription = buildWebsite({ name: "Acme", url: SITE_URL, description: "A site." }, ids);
    const withoutDescription = buildWebsite({ name: "Acme", url: SITE_URL }, ids);

    expect(withDescription.description).toBe("A site.");
    expect(withoutDescription.description).toBeUndefined();
  });
});

describe("buildWebsite potentialAction", () => {
  it("emits potentialAction with an EntryPoint target and optional result", () => {
    const ids = createGraphIds(SITE_URL);
    const website = buildWebsite(
      {
        name: "Acme",
        url: SITE_URL,
        potentialAction: {
          type: "ReserveAction",
          targetUrlTemplate: `${SITE_URL}/booking`,
          resultType: "Reservation",
        },
      },
      ids,
    );

    expect(website.potentialAction).toEqual({
      "@type": "ReserveAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/booking` },
      result: { "@type": "Reservation" },
    });
  });

  it("omits potentialAction when not given", () => {
    const ids = createGraphIds(SITE_URL);
    const website = buildWebsite({ name: "Acme", url: SITE_URL }, ids);

    expect(website.potentialAction).toBeUndefined();
  });
});

describe("buildWebsite inLanguage", () => {
  it("emits inLanguage only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withLang = buildWebsite({ name: "Acme", url: SITE_URL, inLanguage: "en-GB" }, ids);
    const withoutLang = buildWebsite({ name: "Acme", url: SITE_URL }, ids);

    expect(withLang.inLanguage).toBe("en-GB");
    expect(withoutLang.inLanguage).toBeUndefined();
  });
});

describe("speakable", () => {
  it("is ignored on WebSite, where schema.org does not define it", () => {
    const ids = createGraphIds(SITE_URL);
    const website = buildWebsite(
      { name: "Acme", url: SITE_URL, speakable: { cssSelector: ["h1", "[data-speakable]"] } },
      ids,
    );

    expect(website).not.toHaveProperty("speakable");
  });

  it("is emitted on WebPage only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withSpeakable = buildWebPage(
      { path: "/", url: SITE_URL, name: "Home", speakable: { cssSelector: ["h1", "[data-speakable]"] } },
      ids,
    );
    const withoutSpeakable = buildWebPage({ path: "/", url: SITE_URL, name: "Home" }, ids);

    expect(withSpeakable.speakable).toEqual({
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", "[data-speakable]"],
    });
    expect(withoutSpeakable).not.toHaveProperty("speakable");
  });
});

describe("buildOrganization contactPoint", () => {
  it("emits ContactPoint nodes only when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const withContact = buildOrganization(
      { ...ORG_INPUT, contactPoint: [{ contactType: "customer support", email: "hi@example.com" }] },
      ids,
    );
    const withoutContact = buildOrganization(ORG_INPUT, ids);

    expect(withContact.contactPoint).toEqual([
      { "@type": "ContactPoint", contactType: "customer support", email: "hi@example.com" },
    ]);
    expect(withoutContact.contactPoint).toBeUndefined();
  });

  it("passes through areaServed and availableLanguage when provided", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildOrganization(
      {
        ...ORG_INPUT,
        contactPoint: [
          { contactType: "customer support", email: "hi@example.com", areaServed: "GB", availableLanguage: ["en"] },
        ],
      },
      ids,
    );

    expect(node.contactPoint).toEqual([
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "hi@example.com",
        areaServed: "GB",
        availableLanguage: ["en"],
      },
    ]);
  });
});

describe("buildOfferCatalog", () => {
  it("points each Offer at a Service @id rather than re-serialising the service inline", () => {
    const ids = createGraphIds(SITE_URL);
    const catalog = buildOfferCatalog("Our services", [{ slug: "rewiring" }, { slug: "eicr" }], ids);

    expect(catalog).toEqual({
      "@type": "OfferCatalog",
      name: "Our services",
      itemListElement: [
        { "@type": "Offer", itemOffered: { "@id": ids.service("rewiring") } },
        { "@type": "Offer", itemOffered: { "@id": ids.service("eicr") } },
      ],
    });
  });

  it("has no @id of its own -- it hangs off the Organization that carries it", () => {
    const ids = createGraphIds(SITE_URL);
    const catalog = buildOfferCatalog("Our services", [{ slug: "rewiring" }], ids);

    expect(catalog).not.toHaveProperty("@id");
  });

  it("is clean when the referenced Services are in the same graph", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine(
        { ...ORG_INPUT, hasOfferCatalog: buildOfferCatalog("Our services", [{ slug: "rewiring" }], ids) },
        WEBSITE_INPUT,
        ids,
      ),
      buildService({ name: "Rewiring", slug: "rewiring", url: `${SITE_URL}/services/rewiring` }, ids),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });

  it("dangles when the caller forgets the matching buildService nodes -- the documented failure mode", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine(
        { ...ORG_INPUT, hasOfferCatalog: buildOfferCatalog("Our services", [{ slug: "rewiring" }], ids) },
        WEBSITE_INPUT,
        ids,
      ),
      // buildService deliberately omitted.
    ]);

    expect(findGraphIssues(graph)).toEqual([
      `unresolved @id ref at @graph[0].hasOfferCatalog.itemListElement[0].itemOffered: ${ids.service("rewiring")}`,
    ]);
  });
});

describe("buildFAQPage", () => {
  it("returns null for an empty list, so buildGraph drops it instead of emitting an empty FAQPage", () => {
    expect(buildFAQPage([])).toBeNull();

    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([...buildSpine(ORG_INPUT, WEBSITE_INPUT, ids), buildFAQPage([])]);

    expect(graph["@graph"]).toHaveLength(2);
  });

  it("maps each entry to a Question with an accepted Answer", () => {
    const node = buildFAQPage([{ question: "Do you cover Uxbridge?", answerText: "Yes." }]);

    expect(node).toEqual({
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Do you cover Uxbridge?",
          acceptedAnswer: { "@type": "Answer", text: "Yes." },
        },
      ],
    });
  });

  it("emits @id and speakable only when the options ask for them", () => {
    const faqs = [{ question: "Q", answerText: "A" }];
    const bare = buildFAQPage(faqs);
    const full = buildFAQPage(faqs, { id: `${SITE_URL}/#faq`, speakable: true });

    expect(bare).not.toHaveProperty("@id");
    expect(bare?.speakable).toBeUndefined();
    expect(full?.["@id"]).toBe(`${SITE_URL}/#faq`);
    expect(full?.speakable).toEqual({
      "@type": "SpeakableSpecification",
      cssSelector: ["[data-speakable-question]", "[data-speakable-answer]"],
    });
  });
});

describe("buildItemList", () => {
  it("numbers positions from 1, in the order given", () => {
    const list = buildItemList([
      { name: "First", url: `${SITE_URL}/a` },
      { name: "Second", url: `${SITE_URL}/b` },
    ]);

    expect(list).toEqual({
      "@type": "ItemList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "First", url: `${SITE_URL}/a` },
        { "@type": "ListItem", position: 2, name: "Second", url: `${SITE_URL}/b` },
      ],
    });
  });

  it("emits an empty itemListElement for an empty list rather than throwing", () => {
    expect(buildItemList([])).toEqual({ "@type": "ItemList", itemListElement: [] });
  });
});

describe("findGraphIssues -- new node kinds", () => {
  it("is clean for a spine + WebPage + ContactPage + CollectionPage + Review graph", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine(ORG_INPUT, WEBSITE_INPUT, ids),
      buildWebPage({ path: "/about", url: `${SITE_URL}/about`, name: "About" }, ids),
      buildContactPage({ path: "/contact", url: `${SITE_URL}/contact`, name: "Contact" }, ids),
      buildCollectionPage(
        {
          path: "/resources",
          url: `${SITE_URL}/resources`,
          name: "Resources",
          items: [{ name: "Guide", url: `${SITE_URL}/resources/guide` }],
        },
        ids,
      ),
      buildReview({ authorName: "Jane", reviewBody: "Great service.", ratingValue: 5 }, ids),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });

  it("is clean for a Review with a reply -- the reply's Organization @id ref resolves against the spine", () => {
    const ids = createGraphIds(SITE_URL);
    const graph = buildGraph([
      ...buildSpine(ORG_INPUT, WEBSITE_INPUT, ids),
      buildReview(
        {
          authorName: "Jane",
          reviewBody: "Great service.",
          ratingValue: 5,
          reply: { text: "Thanks Jane!", dateCreated: "2026-06-09" },
        },
        ids,
      ),
    ]);

    expect(findGraphIssues(graph)).toEqual([]);
  });
});

describe("findGraphIssues self-serving reviews", () => {
  const ids = createGraphIds(SITE_URL);
  const rated = buildOrganization({ ...ORG_INPUT, aggregateRating: { ratingValue: 4.9, reviewCount: 12 } }, ids);
  const review = (body: string) => buildReview({ authorName: "Sam", reviewBody: body, ratingValue: 5 }, ids);

  it("reports nothing extra without siteEntityId (unchanged behaviour)", () => {
    const graph = buildGraph([rated, review("Great."), review("Good.")]);
    expect(findGraphIssues(graph)).toEqual([]);
  });

  it("reports an aggregateRating on the site entity, and counts reviews of it once", () => {
    const graph = buildGraph([rated, review("Great."), review("Good.")]);
    expect(findGraphIssues(graph, { siteEntityId: ids.org })).toEqual([
      `self-serving review: aggregateRating on ${ids.org}`,
      `self-serving review: Review of ${ids.org} (2×)`,
    ]);
  });

  it("finds a Review nested inside another node", () => {
    const org = { ...buildOrganization(ORG_INPUT, ids), review: [review("Great.")] };
    expect(findGraphIssues(buildGraph([org]), { siteEntityId: ids.org })).toEqual([
      `self-serving review: Review of ${ids.org} (1×)`,
    ]);
  });

  it("does not report ratings or reviews of a different entity", () => {
    const product = buildProduct(
      { slug: "van", name: "Van", url: `${SITE_URL}/van`, aggregateRating: { ratingValue: 4.8, reviewCount: 20 } },
      ids,
    );
    const graph = buildGraph([buildOrganization(ORG_INPUT, ids), product]);
    expect(findGraphIssues(graph, { siteEntityId: ids.org })).toEqual([]);
  });
});

describe("person mode", () => {
  const PERSON_URL = "https://jo-bloggs.example";
  const ids = createGraphIds(PERSON_URL, { person: "jo-bloggs" });
  const personId = `${PERSON_URL}/#person-jo-bloggs`;
  const person = buildPerson(
    { name: "Jo Bloggs", slug: "jo-bloggs", alternateName: "Joanna Bloggs", url: PERSON_URL, jobTitle: "Designer", homeLocation: "Manchester" },
    ids,
  );
  const website = buildWebsite({ name: "Jo Bloggs", url: PERSON_URL, inLanguage: "en-GB" }, ids);

  it("builds WebSite, Person, WebPage and ProfilePage into one graph with no unresolved or duplicate @id", () => {
    // The WebPage and the ProfilePage are two different pages: one path gets
    // one page node, since both take ids.webpage(path).
    const graph = buildGraph([
      website,
      person,
      buildWebPage({ path: "/notes", url: `${PERSON_URL}/notes`, name: "Notes" }, ids),
      buildProfilePage({ path: "/", url: PERSON_URL, name: "Jo Bloggs" }, ids),
    ]);
    expect(findGraphIssues(graph, { siteEntityId: siteEntityId(ids) })).toEqual([]);
    const types = graph["@graph"].flatMap((n) => [n["@type"]].flat());
    expect(types).toEqual(["WebSite", "Person", "WebPage", "ProfilePage"]);
    expect(JSON.stringify(graph)).not.toContain("#organization");
  });

  it("points publisher, about and mainEntity at the Person, and leaves out worksFor", () => {
    expect(website.publisher).toEqual({ "@id": personId });
    expect(buildWebPage({ path: "/x", url: "u", name: "n" }, ids).about).toEqual({ "@id": personId });
    expect(buildProfilePage({ path: "/", url: PERSON_URL, name: "Jo" }, ids).mainEntity).toEqual({ "@id": personId });
    expect(person).not.toHaveProperty("worksFor");
    expect(person).toMatchObject({
      "@id": personId,
      alternateName: "Joanna Bloggs",
      url: PERSON_URL,
      homeLocation: { "@type": "Place", name: "Manchester" },
    });
  });

  it("keeps every other builder that referenced the organisation connected", () => {
    const graph = buildGraph([
      website,
      person,
      buildContactPage({ path: "/contact", url: `${PERSON_URL}/contact`, name: "Contact" }, ids),
      buildCollectionPage({ path: "/work", url: `${PERSON_URL}/work`, name: "Work", items: [] }, ids),
      buildArticle({ slug: "note", headline: "Note", authorSlug: "jo-bloggs" }, ids),
      buildService({ name: "Design", slug: "design", url: `${PERSON_URL}/design` }, ids),
    ]);
    expect(findGraphIssues(graph)).toEqual([]);
    expect(JSON.stringify(graph)).not.toContain("#organization");
  });

  it("reports a WebPage and a ProfilePage on the same path as a duplicate @id", () => {
    const graph = buildGraph([
      website,
      person,
      buildWebPage({ path: "/", url: PERSON_URL, name: "Home" }, ids),
      buildProfilePage({ path: "/", url: PERSON_URL, name: "Jo Bloggs" }, ids),
    ]);
    expect(findGraphIssues(graph)).toEqual([`duplicate @id (2×): ${PERSON_URL}/#webpage`]);
  });

  it("adds siteEntity to the ids only in person mode", () => {
    expect(ids.siteEntity).toBe(personId);
    expect(siteEntityId(ids)).toBe(personId);
    const business = createGraphIds(SITE_URL);
    expect("siteEntity" in business).toBe(false);
    expect(siteEntityId(business)).toBe(business.org);
    expect("siteEntity" in createGraphIds(SITE_URL, { person: null })).toBe(false);
  });
});

describe("buildProfilePage", () => {
  it("points at the named person on a business site", () => {
    const ids = createGraphIds(SITE_URL);
    const node = buildProfilePage({ path: "/team/jo", url: `${SITE_URL}/team/jo`, name: "Jo", personSlug: "jo" }, ids);
    expect(node).toEqual({
      "@type": "ProfilePage",
      "@id": `${SITE_URL}/team/jo#webpage`,
      url: `${SITE_URL}/team/jo`,
      name: "Jo",
      isPartOf: { "@id": ids.website },
      mainEntity: { "@id": ids.person("jo") },
    });
  });

  it("refuses to build with no person to point at", () => {
    expect(() => buildProfilePage({ path: "/", url: SITE_URL, name: "Home" }, createGraphIds(SITE_URL))).toThrow(/no person/);
  });
});
