// One JSON-LD graph per page: the organisation and website spine, the page
// itself, and its breadcrumb trail, all joined by @id references so search
// engines read one connected entity. Written by @domandigital/create-site.
//
// A site that is a person sets `person` in site.facts.ts: the spine is then
// the Person and the website, with no Organization, and the page at
// person.profilePath is a ProfilePage about them.
//
// Use it through the JsonLd component, once per page:
//   <JsonLd graph={buildPageGraph({ path: "/services/rewiring", name: "Rewiring" })} />

import {
  buildBreadcrumbs,
  buildGraph,
  buildPerson,
  buildProfilePage,
  buildSpine,
  buildWebPage,
  buildWebsite,
  createGraphIds,
} from "@domandigital/graph";
import type { JsonLdGraph, JsonLdNode } from "@domandigital/graph";
import { getBreadcrumbTrail } from "@domandigital/seo";
import { facts } from "~site/facts";
import { trailLabels } from "~site/routes";
import { toOrganizationInput, toPersonInput } from "~site/site-adapter";

export type PageGraphInput = { path: string; name: string; description?: string | null };

export function buildPageGraph(page: PageGraphInput): JsonLdGraph {
  const origin = facts.url.replace(/\/$/, "");
  const person = facts.person ?? null;
  const ids = createGraphIds(origin, { person: person?.slug });
  const websiteInput = { name: facts.tradingName, url: origin, inLanguage: "en-GB" };
  const spine: JsonLdNode[] = person
    ? [buildPerson(toPersonInput(facts, person), ids), buildWebsite(websiteInput, ids)]
    : buildSpine(toOrganizationInput(facts), websiteInput, ids, facts.businessTypes);
  const pageInput = { path: page.path, url: `${origin}${page.path}`, name: page.name, description: page.description, inLanguage: "en-GB" };
  const trail = getBreadcrumbTrail(trailLabels, page.path).map((t) => ({ name: t.label, url: `${origin}${t.path}` }));

  return buildGraph([
    ...spine,
    person && page.path === person.profilePath ? buildProfilePage(pageInput, ids) : buildWebPage(pageInput, ids),
    trail.length > 1 ? buildBreadcrumbs(trail, ids.breadcrumb(page.path)) : null,
  ]);
}
