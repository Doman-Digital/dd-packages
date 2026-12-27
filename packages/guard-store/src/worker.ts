/**
 * A Worker that holds the store and nothing else: `@domandigital/guard-store/worker`.
 *
 * The first use of a name starts an object, and starting it loads the whole Worker its class lives in. In a large app
 * that alone can take most of a second. Here there is almost nothing to load. A site binds it with `script_name`.
 */
// @ts-expect-error the module exists only inside a Worker
import { DurableObject } from "cloudflare:workers";
import { guardStoreOn } from "./object.js";

export class GuardStore extends guardStoreOn(DurableObject as abstract new (...args: any[]) => object) {}

/** It answers no web request: give it neither a route nor a workers.dev address. */
export default { fetch: () => new Response("Not found", { status: 404 }) };
