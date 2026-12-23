---
"@domandigital/create-site": patch
---

The protected staging check reads Cloudflare with the command names the `cf` tool uses now (`organizations list`, `access groups list`). The old names print help and no data, so a staging deploy stopped before it could check the sign-in.
