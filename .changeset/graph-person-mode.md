---
"@domandigital/graph": minor
---

Person mode, for a site that is a person rather than a business. `createGraphIds(url, { person: "jo-bloggs" })` makes that Person the site's main entity: WebSite `publisher`, WebPage and CollectionPage `about`, ContactPage `mainEntity`, Article `publisher`, Service `provider` and Review `itemReviewed` point at the Person, and `buildPerson` leaves out `worksFor`, so a graph with no Organization node has no dangling reference. `siteEntityId(ids)` returns that id (`ids.org` on a business site).

New `buildProfilePage`: a ProfilePage whose `mainEntity` is the Person, joined to the WebSite by `isPartOf`. Use it instead of `buildWebPage` on the page about the person. `PersonInput` gains optional `alternateName`, `url` and `homeLocation` (a town, emitted as a Place).

Without the option nothing changes: every builder's output is byte-identical to 0.7.1, which a pinned fixture test now holds.
