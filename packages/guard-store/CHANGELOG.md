# @domandigital/guard-store

## 0.4.0

### Minor Changes

- 0e3c094: Adds `writeIfAbsent`, `take` (read and forget in one step) and `timedList`, a small queue whose members each have a time and end by themselves. Existing calls behave as before. A store kept in a Worker of its own must be deployed on this version before a site calls the new methods (DOM-19622).

## 0.3.0

### Minor Changes

- ddd2fdb: `tries` asks again for `read`, `write` and `remove` when no answer comes in time. The README shows how to keep the store in a small Worker of its own, bound with `script_name`, so that the first use of a name no longer loads a whole app (DOM-19622).

## 0.2.0

### Minor Changes

- f9fafd9: A claim can name its holder and be released early with `release(key, holder)`, and `remove(key)` forgets a value before it expires.

## 0.1.0

### Minor Changes

- 5447f72: First version. Rate limits (sliding and fixed windows, with a peek that counts nothing), one-time claims and short-lived values in a Durable Object in the Worker's own Cloudflare account, so a site no longer needs Upstash Redis (DOM-19622).
