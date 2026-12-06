/** The shared, isomorphic part: the contract, the source classifier and the link tags. */
export * from "./contract.js";
export { cleanPath } from "./paths.js";
export { campaignTag, classifySource, currentSource, LINK_TAGS, sameSite, tagLink, tagProblems, type Placement } from "./source.js";
