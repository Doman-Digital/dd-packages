# @domandigital/guard-store

## 0.2.0

### Minor Changes

- f9fafd9: A claim can name its holder and be released early with `release(key, holder)`, and `remove(key)` forgets a value before it expires.

## 0.1.0

### Minor Changes

- 5447f72: First version. Rate limits (sliding and fixed windows, with a peek that counts nothing), one-time claims and short-lived values in a Durable Object in the Worker's own Cloudflare account, so a site no longer needs Upstash Redis (DOM-19622).
