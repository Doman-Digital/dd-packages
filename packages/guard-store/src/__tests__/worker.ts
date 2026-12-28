/** The smallest Worker that holds the store: the README's `store/worker.ts`, for the workerd tests. */
// @ts-expect-error the module exists only inside workerd
import { DurableObject } from "cloudflare:workers";
import { guardStoreOn } from "../index.js";

export class GuardStore extends guardStoreOn(DurableObject as abstract new (...args: any[]) => object) {}
export default { fetch: () => new Response("Not found", { status: 404 }) };
