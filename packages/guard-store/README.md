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
| `writeIfAbsent(key, value, ttlSeconds)` | Writes only when no value is held, and says whether it did |
| `take(key)` | The value, forgotten in the same step, so only one caller gets it |
| `timedList(key, keepSeconds)` | A small queue: `add(members, at, keepEarliest)`, `due(before, limit)`, `remove(members)` |

`sliding` allows at most `max` in any window and does not count refused requests. `fixed` counts every request until the
window ends.

A timed list holds names that each have a time, in epoch milliseconds, such as messages waiting to be sent:

```ts
const held = store.timedList("held-messages", 2 * 24 * 60 * 60); // each ends two days after its time
await held.add([messageId], sendAt, true); // true: if it is already waiting, keep the earlier time
const due = await held.due(Date.now(), 100); // earliest first, and still in the list
await held.remove(due);
```

Every member ends by itself. `due` and `remove` are separate calls, so two runs at once can both be given a member:
claim it first if that matters. A list is one stored record, so it is for small queues: at most 5,000 members of up to
128 characters. An `add` that would pass that rejects, and nothing from it is added.

## What to know

- **Every method rejects when the store cannot answer.** The site decides what that means. A form should let the visitor
  through and report it: a form that refused when its store vanished lost every enquiry for weeks.
- **Test that every environment has the binding.** A deploy fails when the class is not exported, but an environment
  that leaves the binding out deploys, and its calls reject when they are made.
- **A dropped call is asked once more**, except `claim`, `writeIfAbsent` and `take`: a repeat could refuse the rightful
  caller, or lose the value the first call took. A `take` that rejects may still have removed the value.
- **A slow first use can pass the 3 seconds.** For values a person is waiting on, such as an emailed link, use
  `guardStore(binding, { timeoutMs: 4000, tries: 2 })`: `read`, `write`, `remove` and a list's `due` are asked again
  when no answer comes. `claim`, `writeIfAbsent`, `take` and a list's `add` and `remove` are not asked again for being
  late, and may take the full 8 seconds, and a limit keeps to one try of `timeoutMs`. Keep a
  second store with the defaults for limits, so that a late one lets people through sooner. Use `tries` for keys that
  are written once, such as a random token: a first call that only seemed lost can still land after a later change to
  the same key, and bring back an old value or remove a new one.
- **Deploy the store before the site calls something new.** `writeIfAbsent`, `take` and `timedList` arrived in 0.4.0,
  and a store Worker built from an earlier version rejects them.
- **The first deploy cannot be rolled back past.** It creates the class, so fix a problem with a new deploy.
- **Data stays in the EU** unless `jurisdiction: null`. `wrangler dev` has no jurisdictions and runs without one.
- **No address or id is stored as a name.** Keys are hashed. Pass `salt` for anything a person could guess, such as an IP.
- **Nothing here is permanent.** An alarm deletes each object's data when its record ends. Never keep the only copy of
  anything in it.
- **It cannot serve a build.** A Durable Object is reachable only from a running Worker.

`memoryGuardStore()` follows the same rules in memory, for unit tests.
