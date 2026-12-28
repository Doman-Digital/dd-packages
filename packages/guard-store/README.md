# @domandigital/guard-store

Rate limits, one-time claims and short-lived values for a Cloudflare Worker, kept in a Durable Object in the Worker's
own Cloudflare account. It does the work the sites used Upstash Redis for, with no outside account, address or token.

No dependencies. It runs in a Worker, and loads in Node for a site's build and tests.

## Install

```sh
pnpm add @domandigital/guard-store
```

The store can live in a Worker of its own, or inside the site's Worker.

### In a Worker of its own (for a large app)

The first use of each new name starts an object, and starting it loads the whole Worker the class lives in. A large app
makes that slow; this Worker is a few kilobytes. Two files, for example in `store/`:

```ts
// store/worker.ts
import { DurableObject } from "cloudflare:workers";
import { guardStoreOn } from "@domandigital/guard-store";

export class GuardStore extends guardStoreOn(DurableObject) {}
export default { fetch: () => new Response("Not found", { status: 404 }) };
```

```jsonc
// store/wrangler.jsonc. Staging gets a second one, with its own name.
{
  "name": "my-site-store",
  "main": "worker.ts",
  "compatibility_date": "2026-10-01",
  "workers_dev": false,
  "preview_urls": false,
  "durable_objects": { "bindings": [{ "name": "GUARD_STORE", "class_name": "GuardStore" }] },
  "migrations": [{ "tag": "guard-store", "new_sqlite_classes": ["GuardStore"] }]
}
```

The site only binds it, and needs no class or migration:

```jsonc
"durable_objects": { "bindings": [{ "name": "GUARD_STORE", "class_name": "GuardStore", "script_name": "my-site-store" }] }
```

Deploy the store first, because the site's binding names it. The store changes only when this
package does.

**Moving a site that already holds the class:** point the binding at the new Worker, and leave the class exported and its
migration listed. Its old records then expire by themselves, and going back is one binding. Counts and waiting values
start again once, at the switch. Never list the class under `deleted_classes` in the same release.

### Inside the site's Worker (for a small site)

Export the class from the Worker's entry file:

```ts
import { DurableObject } from "cloudflare:workers";
import { guardStoreOn } from "@domandigital/guard-store";

export class GuardStore extends guardStoreOn(DurableObject) {}
```

Bind it in `wrangler.jsonc`, in every environment the site has:

```jsonc
"durable_objects": { "bindings": [{ "name": "GUARD_STORE", "class_name": "GuardStore" }] },
"migrations": [{ "tag": "guard-store", "new_sqlite_classes": ["GuardStore"] }]
```

A Worker that already has migrations adds this one to the end of its list.

A site whose tests load its Worker file outside Cloudflare needs a stand-in, because `cloudflare:workers` exists only
inside a Worker. Point an alias for it, in the Vitest config, at a file holding:

```ts
export class DurableObject {
  constructor(readonly ctx: unknown, readonly env: unknown) {}
}
```

## Use

```ts
import { guardStore, type Limit } from "@domandigital/guard-store";

const HOURLY: Limit = { name: "contact:hour", max: 5, windowSeconds: 3600, window: "sliding" };

const store = guardStore(env.GUARD_STORE, { salt: env.RATE_LIMIT_IP_SALT });
let allowed = true;
try {
  allowed = (await store.hit(HOURLY, ip)).success;
} catch (error) {
  report(error); // the store could not answer: let the visitor through, and say so
}
```

| Call | Does |
|---|---|
| `hit(limit, id)` | Counts one request and says whether it is within the limit |
| `peek(limit, id)` | The same answer, recording nothing |
| `claim(key, ttlSeconds)` | True the first time, false until it expires. DD Checks' replay guard is `(runId) => store.claim("synth:" + runId, 300)` |
| `claim(key, ttlSeconds, holder)`, `release(key, holder)` | A lock: only its holder can end it early, and it ends by itself if the holder dies |
| `read(key)`, `write(key, value, ttlSeconds)`, `remove(key)` | A small value that expires, or is forgotten sooner |

`sliding` allows at most `max` in any window and does not count refused requests. `fixed` counts every request until the
window ends.

## What to know

- **Every method rejects when the store cannot answer.** The site decides what that means. A form should let the visitor
  through and report it: a form that refused when its store vanished lost every enquiry for weeks.
- **Test that every environment has the binding.** A deploy fails when the class is not exported, but an environment
  that leaves the binding out deploys, and its calls reject when they are made.
- **A dropped call is asked once more**, except a claim: a repeat could refuse the rightful caller.
- **A slow first use can pass the 3 seconds.** For values a person is waiting on, such as an emailed link, use
  `guardStore(binding, { timeoutMs: 4000, tries: 2 })`: `read`, `write` and `remove` are asked again when no answer
  comes, a claim is asked once and may take the full 8 seconds, and a limit keeps to one try of `timeoutMs`. Keep a
  second store with the defaults for limits, so that a late one lets people through sooner. Use `tries` for keys that
  are written once, such as a random token: a first call that only seemed lost can still land after a later change to
  the same key, and bring back an old value or remove a new one.
- **The first deploy cannot be rolled back past.** It creates the class, so fix a problem with a new deploy.
- **Data stays in the EU** unless `jurisdiction: null`. `wrangler dev` has no jurisdictions and runs without one.
- **No address or id is stored as a name.** Keys are hashed. Pass `salt` for anything a person could guess, such as an IP.
- **Nothing here is permanent.** An alarm deletes each object's data when its record ends. Never keep the only copy of
  anything in it.
- **It cannot serve a build.** A Durable Object is reachable only from a running Worker.

`memoryGuardStore()` follows the same rules in memory, for unit tests.
