# @domandigital/guard-store

Rate limits, one-time claims and short-lived values for a Cloudflare Worker, kept in a Durable Object in the Worker's
own Cloudflare account. It does the work the sites used Upstash Redis for, with no outside account, address or token.

No dependencies. It runs in a Worker, and loads in Node for a site's build and tests.

## Install

```sh
pnpm add @domandigital/guard-store
```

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
- **The first deploy cannot be rolled back past.** It creates the class, so fix a problem with a new deploy.
- **Data stays in the EU** unless `jurisdiction: null`. `wrangler dev` has no jurisdictions and runs without one.
- **No address or id is stored as a name.** Keys are hashed. Pass `salt` for anything a person could guess, such as an IP.
- **Nothing here is permanent.** An alarm deletes each object's data when its record ends. Never keep the only copy of
  anything in it.
- **It cannot serve a build.** A Durable Object is reachable only from a running Worker.

`memoryGuardStore()` follows the same rules in memory, for unit tests.
