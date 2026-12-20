/**
 * Stable @id vocabulary for a sitewide schema.org entity graph.
 *
 * Every id is root-anchored (`${siteUrl}/#kind-slug`) rather than built from
 * the entity's own page path. Two consuming sites (dd-templates,
 * a single-business electrician site) route the same entity kinds through different paths --
 * `/services/`, `/electrician/`, `/guides/`, `/team/` vs no team route at
 * all -- and `@id` only has to be a stable identifier, not a resolvable URL.
 * Anchoring at the root removes routing configuration from this package
 * entirely: every consumer gets the same ids with zero setup.
 *
 * `breadcrumb` is the one exception: a BreadcrumbList is inherently
 * page-scoped (one per page), so incorporating the real path is meaningful,
 * not arbitrary.
 *
 * `org` and `website` keep the `#organization` / `#website` convention three
 * independent repos in the portfolio (the studio's own site, a client
 * portal and a single-business electrician site) had already converged on before this package existed.
 *
 * Person mode (`createGraphIds(url, { person: "jo-bloggs" })`) is for a site
 * that is a person, not a business: see `GraphIdsOptions`.
 */
export type GraphIdsOptions = {
  /**
   * Person mode: the site is one person's own, not a business's. The slug of
   * the Person (`buildPerson({ slug })`) who is the site's main entity.
   *
   * With it, every builder that would point at the organisation points at
   * that Person instead (`publisher`, `about`, `mainEntity`, `provider`,
   * `itemReviewed`), and `buildPerson` leaves out `worksFor`, so a graph with
   * no Organization node has no dangling reference. Without it nothing
   * changes: the ids, and every builder's output, are what 0.7 emitted.
   */
  person?: string | null;
};

export type GraphIds = {
  org: string;
  website: string;
  person: (slug: string) => string;
  service: (slug: string) => string;
  product: (slug: string) => string;
  place: (slug: string) => string;
  article: (slug: string) => string;
  breadcrumb: (path: string) => string;
  /** Page-identity nodes (WebPage/ContactPage/CollectionPage/ProfilePage) are
   * inherently page-scoped, same reasoning as `breadcrumb`. */
  webpage: (path: string) => string;
  /** Person mode only (see `GraphIdsOptions.person`): the @id of the Person
   * the site is about. Absent on a business site, where the main entity is
   * `org`. Read it through `siteEntityId(ids)`. */
  siteEntity?: string;
};

export function createGraphIds(siteUrl: string, options: GraphIdsOptions = {}): GraphIds {
  const url = siteUrl.replace(/\/$/, "");
  const person = (slug: string) => `${url}/#person-${slug}`;
  return {
    org: `${url}/#organization`,
    website: `${url}/#website`,
    person,
    service: (slug: string) => `${url}/#service-${slug}`,
    product: (slug: string) => `${url}/#product-${slug}`,
    place: (slug: string) => `${url}/#place-${slug}`,
    article: (slug: string) => `${url}/#article-${slug}`,
    breadcrumb: (path: string) => `${url}${path}#breadcrumb`,
    webpage: (path: string) => `${url}${path}#webpage`,
    // Only in person mode, so a business site's ids object is unchanged.
    ...(options.person ? { siteEntity: person(options.person) } : {}),
  };
}

/** The @id of the entity the site is about: the Person in person mode, the
 * Organization otherwise. Also the value for `findGraphIssues`'s
 * `siteEntityId`. */
export function siteEntityId(ids: GraphIds): string {
  return ids.siteEntity ?? ids.org;
}
