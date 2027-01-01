import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vitest";
// Generated gates are plain JS, shared with the deployed sites.
// @ts-expect-error template module is intentionally untyped
import { stagingConfig, probeCallbacks, parseJsonc, validateProtectedConfig, validateAccessState, probeProtectedPreview, readAccessState, canonicalReviewers, validateWorkerProtection, matchesHost } from "../../templates/shared/scripts/gates/protected-preview.mjs";

const protection = {
  gateKey: "fixture-preview",
  workerName: "private-review",
  hostname: "staging.example.com", accountId: "a".repeat(32), appName: "Private review",
  teamDomain: "review.cloudflareaccess.com", reviewerGroupId: "a1e88a9f-4b88-4604-95e9-808cc5543bb9",
  probePaths: ["/", "/collection/R048/", "/emblem.svg"],
};
const registry = {
  default_groups: ["Doman Digital reviewers"],
  groups: { "Doman Digital reviewers": ["admin", "owner", "reviewer"].map(n => `${n}@domandigital.co.uk`) },
  gates: { [protection.gateKey]: { worker: protection.workerName, account: protection.accountId, app: protection.appName, team: "review", hosts: [protection.hostname], session: "24h" } },
};
const wrangler = () => ({ name: "private-review", account_id: protection.accountId, workers_dev: false, preview_urls: false, routes: [{ pattern: protection.hostname, custom_domain: true }] });
const state = () => ({
  organization: { auth_domain: protection.teamDomain },
  applications: [{ id: "app", name: protection.appName, type: "self_hosted", domain: protection.hostname,
    destinations: [{ type: "public", uri: protection.hostname }], session_duration: "24h", allowed_idps: ["pin", "google"],
    policies: [{ decision: "allow", include: [{ group: { id: protection.reviewerGroupId } }], exclude: [], require: [], session_duration: "24h" }],
  }],
  groups: [{ id: protection.reviewerGroupId, name: "Doman Digital reviewers", exclude: [], require: [], include: ["reviewer", "admin", "owner"].map(name => ({ email: { email: `${name}@domandigital.co.uk` } })) }],
  identityProviders: [{ id: "pin", type: "onetimepin" }, { id: "google", type: "google" }, { id: "cf", type: "cloudflare" }],
});

describe("protected staging boundaries", () => {
  test("matches a destination host with * for any run of characters, as the old pattern did", () => {
    const cases: [string, string, boolean][] = [
      ["staging.example.com", "staging.example.com", true],
      ["staging.example.com/path", "staging.example.com", true],
      ["Staging.Example.com", "staging.example.com", true],
      ["staging.example.com", "staging.example.com.evil", false],
      ["*.example.com", "a.b.example.com", true],
      ["*.example.com", "example.com", false],
      ["staging.*", "staging.example.com", true],
      ["a*b*c", "aXXbYYc", true],
      ["a*b*c", "aXXcYYb", false],
      ["a*b*b", "ab", false],
      ["*", "anything.at.all", true],
      ["staging.example.com", "stagingXexample.com", false],
    ];
    for (const [destination, hostname, expected] of cases) expect(matchesHost(destination, hostname), `${destination} vs ${hostname}`).toBe(expected);
  });
  test("parses JSONC without corrupting URLs and rejects malformed comments", () => {
    expect(parseJsonc('{ // comment\n "url":"https://example.com/a/*b*/,}", /* comment */ "items":[1,], }')).toEqual({ url: "https://example.com/a/*b*/,}", items: [1] });
    expect(() => parseJsonc('{/* missing')).toThrow();
  });
  test("accepts an exact staging hostname with alternate public URLs disabled", () => {
    expect(validateProtectedConfig(wrangler(), protection)).toBe(protection);
    expect(validateAccessState(protection, state(), registry)).toMatchObject({ hostname: protection.hostname, reviewers: 3 });
  });
  for (const hostname of ["example.com", "www.example.com", "*.example.com", "staging.example.com/path", "staging.example.com/*", "staging.localhost", "staging.example.com.evil/path"]) {
    test(`refuses unsafe hostname ${hostname}`, () => expect(() => validateProtectedConfig(wrangler(), { ...protection, hostname })).toThrow());
  }
  for (const [name, change] of Object.entries({
    workers: (w: any): unknown => w.workers_dev = true,
    previews: (w: any): unknown => w.preview_urls = true,
    implicitPreviews: (w: any): unknown => delete w.preview_urls,
    account: (w: any): unknown => w.account_id = "b".repeat(32),
    production: (w: any): unknown => w.routes.push({ pattern: "example.com", custom_domain: true }),
    route: (w: any): unknown => w.route = "example.com/*",
    environment: (w: any): unknown => w.env = { production: {} },
    worker: (w: any): unknown => w.name = "production",
  })) test(`refuses ${name}`, () => { const w = wrangler(); change(w); expect(() => validateProtectedConfig(w, protection)).toThrow(); });

  for (const [name, change] of Object.entries({
    missingApp: (s: any): unknown => s.applications = [],
    wrongTeam: (s: any): unknown => s.organization.auth_domain = "other.cloudflareaccess.com",
    pathBypass: (s: any): unknown => s.applications.push({ domain: "staging.example.com/assets", policies: [{ decision: "bypass" }] }),
    wildcardBypass: (s: any): unknown => s.applications.push({ domain: "*.example.com", policies: [{ decision: "bypass" }] }),
    everyone: (s: any): unknown => s.applications[0].policies[0].include = [{ everyone: {} }],
    bypass: (s: any): unknown => s.applications[0].policies[0].decision = "bypass",
    serviceToken: (s: any): unknown => s.applications[0].policies.push({ decision: "non_identity" }),
    longSession: (s: any): unknown => s.applications[0].session_duration = "720h",
    broadGroup: (s: any): unknown => s.groups[0].include.push({ email_domain: { domain: "domandigital.co.uk" } }),
    extraEmail: (s: any): unknown => s.groups[0].include.push({ email: { email: "stranger@example.com" } }),
    wrongProvider: (s: any): unknown => s.identityProviders[0].type = "google",
    cloudflareOffered: (s: any): unknown => s.applications[0].allowed_idps = ["pin", "cf"],
    noPin: (s: any): unknown => s.applications[0].allowed_idps = ["google"],
    everyLogin: (s: any): unknown => s.applications[0].allowed_idps = [],
    missingGroupRules: (s: any): unknown => delete s.groups[0].include,
  })) test(`refuses live Access drift: ${name}`, () => { const s = state(); change(s); expect(() => validateAccessState(protection, s, registry)).toThrow(); });

  test("accepts the one-time PIN on its own, for an account with no Google client", () => {
    const s = state(); s.applications[0].allowed_idps = ["pin"];
    expect(validateAccessState(protection, s, registry)).toMatchObject({ reviewers: 3 });
  });

  test("the merged canonical registry is the only source of intended reviewers", () => {
    expect(canonicalReviewers(protection, registry)).toEqual(registry.groups["Doman Digital reviewers"]);
    expect(() => canonicalReviewers(protection, { ...registry, gates: {} })).toThrow();
    const changed = structuredClone(registry); changed.groups["Doman Digital reviewers"].pop();
    expect(() => validateAccessState(protection, state(), changed)).toThrow();
  });

  test("registered outside-domain addresses: exact match passes, anything else fails", () => {
    const outside = { email: "guest@example.org", why: "Founder asked in chat for this reviewer" };
    const withOutside = (rows: unknown) => { const r = structuredClone(registry) as any; r.gates[protection.gateKey].allow_outside_domain = rows; return r; };
    const live = (extra: unknown[]) => { const s = state() as any; s.applications[0].policies[0].include.push(...extra); return s; };
    const guest = { email: { email: "guest@example.org" } };
    const other = { email: { email: "other@example.org" } };
    expect(validateAccessState(protection, live([guest]), withOutside([outside]))).toMatchObject({ reviewers: 3 });
    const reversed = live([guest]) as any; reversed.applications[0].policies[0].include.reverse();
    expect(validateAccessState(protection, reversed, withOutside([outside]))).toMatchObject({ reviewers: 3 });
    // live has the address but the register does not, or the reverse
    expect(() => validateAccessState(protection, live([guest]), registry)).toThrow();
    expect(() => validateAccessState(protection, state(), withOutside([outside]))).toThrow();
    // a different or additional live address, or a broad rule
    expect(() => validateAccessState(protection, live([other]), withOutside([outside]))).toThrow();
    expect(() => validateAccessState(protection, live([guest, other]), withOutside([outside]))).toThrow();
    expect(() => validateAccessState(protection, live([guest, { email_domain: { domain: "example.org" } }]), withOutside([outside]))).toThrow();
    expect(() => validateAccessState(protection, live([guest, { everyone: {} }]), withOutside([outside]))).toThrow();
    // a bypass, a service token, a bare allow list
    const bypass = live([guest]) as any; bypass.applications[0].policies[0].decision = "bypass";
    expect(() => validateAccessState(protection, bypass, withOutside([outside]))).toThrow();
    const token = live([guest]) as any; token.applications[0].policies.push({ decision: "non_identity" });
    expect(() => validateAccessState(protection, token, withOutside([outside]))).toThrow();
    const bare = withOutside([outside]); bare.gates[protection.gateKey].allow = ["guest@example.org"];
    expect(() => validateAccessState(protection, live([guest]), bare)).toThrow();
    const tokens = withOutside([outside]); tokens.gates[protection.gateKey].service_tokens = ["ci"];
    expect(() => validateAccessState(protection, live([guest]), tokens)).toThrow();
    // register entries must be exact, lower-case, reasoned and unique
    for (const rows of [[{ email: "Guest@example.org", why: "x" }], [{ email: "guest@example.org", why: "" }], [{ email: "guest@example.org" }], [{ email: "*@example.org", why: "x" }], [outside, outside], "guest@example.org"]) {
      expect(() => canonicalReviewers(protection, withOutside(rows))).toThrow();
    }
  });

  test("requires live readback of both alternate Worker URLs disabled", () => {
    const worker = { name: protection.workerName, subdomain: { enabled: false, previews_enabled: false }, references: { domains: [{ hostname: protection.hostname }] } };
    expect(validateWorkerProtection(protection, worker)).toEqual(worker.subdomain);
    for (const subdomain of [{ enabled: true, previews_enabled: false }, { enabled: false, previews_enabled: true }, { enabled: false }, undefined]) {
      expect(() => validateWorkerProtection(protection, { ...worker, subdomain })).toThrow();
    }
    expect(() => validateWorkerProtection(protection, { ...worker, references: { domains: [{ hostname: "example.com" }] } })).toThrow();
  });

  test("reads all pages and rejects repeated pagination", () => {
    const visited: string[] = [];
    const run = (_bin: string, args: string[]) => {
      const resource = args[1], page = Number(args[args.indexOf("--page") + 1]);
      visited.push(args.join(" "));
      const output = resource === "organization" ? {} : page === 1 ? Array.from({ length: 50 }, (_, i) => ({ id: `first-${i}` })) : [{ id: "last" }];
      return { status: 0, stdout: JSON.stringify(output) };
    };
    const read = readAccessState(protection, run);
    expect(read.applications).toHaveLength(51); expect(read.groups).toHaveLength(51); expect(read.identityProviders).toHaveLength(51);
    expect(visited.filter(v => v.includes("--page 2"))).toHaveLength(3);
    expect(() => readAccessState(protection, () => ({ status: 0, stdout: JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ id: String(i) }))) }))).toThrow(/pagination/);
  });

  test("probes every path anonymously and only accepts the exact team's login redirect", async () => {
    const calls: string[] = [];
    await probeProtectedPreview(protection, async (url: string, opts: any) => {
      calls.push(url); expect(opts.redirect).toBe("manual"); expect(opts.headers.Authorization).toBeUndefined();
      return new Response(null, { status: 302, headers: { location: `https://${protection.teamDomain}/cdn-cgi/access/login/example` } });
    });
    expect(calls).toEqual(protection.probePaths.map(path => `https://${protection.hostname}${path}`));
    for (const [status, location] of [[200, ""], [302, "https://other.cloudflareaccess.com/cdn-cgi/access/login"], [302, `https://${protection.teamDomain}/other`], [302, `http://${protection.teamDomain}/cdn-cgi/access/login`]] as const) {
      await expect(probeProtectedPreview(protection, async () => new Response(null, { status, headers: { location } }))).rejects.toThrow();
    }
  });
});

const roots: string[] = [];
afterAll(() => roots.forEach(root => rmSync(root, { recursive: true, force: true })));
test("deployment refuses unsafe live Access before build or upload, and dry-run still measures a valid gate", () => {
  for (const mode of ["invalid", "dry-run", "drift"]) {
    const valid = mode !== "invalid";
    const root = mkdtempSync(join(tmpdir(), "protected-preview-")); roots.push(root);
    mkdirSync(join(root, "scripts/gates"), { recursive: true });
    const templates = fileURLToPath(new URL("../../templates/shared/scripts/gates/", import.meta.url));
    for (const name of ["programme.mjs", "deploy-preview.mjs", "protected-preview.mjs"]) cpSync(join(templates, name), join(root, "scripts/gates", name));
    writeFileSync(join(root, "site.programme.json"), JSON.stringify({ preview: { host: "cloudflare", protected: protection } }));
    writeFileSync(join(root, "wrangler.json"), JSON.stringify(wrangler()));
    writeFileSync(join(root, "pm.js"), "require('fs').writeFileSync('built', 'yes')");
    writeFileSync(join(root, "scripts/gates/measure.mjs"), "import fs from 'node:fs'; fs.writeFileSync('measured', 'yes');");
    mkdirSync(join(root, "bin"));
    writeFileSync(join(root, "bin/git"), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(JSON.stringify(registry))});`, { mode: 0o755 });
    const s = state(); if (!valid) s.applications[0].policies[0].decision = "bypass";
    writeFileSync(join(root, "bin/cf"), `#!/usr/bin/env node\nconst s=${JSON.stringify(s)}; if (${mode === "drift"} && require('fs').existsSync('built')) s.applications[0].policies[0].decision='bypass'; const args=process.argv.join(' '); console.log(JSON.stringify(args.includes('zero-trust organizations list')?s.organization:args.includes('applications')?s.applications:args.includes('access groups list')?s.groups:s.identityProviders));`, { mode: 0o755 });
    mkdirSync(join(root, "node_modules/.bin"), { recursive: true });
    writeFileSync(join(root, "node_modules/.bin/wrangler"), "#!/usr/bin/env node\nrequire('fs').writeFileSync('deployed','yes');", { mode: 0o755 });
    const r = spawnSync(process.execPath, [join(root, "scripts/gates/deploy-preview.mjs"), ...(mode === "drift" ? [] : ["--dry-run"])], { cwd: root, encoding: "utf8", env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}`, npm_execpath: join(root, "pm.js") } });
    expect(r.status, r.stdout + r.stderr).toBe(mode === "dry-run" ? 0 : 1);
    expect(existsSync(join(root, "built"))).toBe(valid);
    expect(existsSync(join(root, "measured"))).toBe(valid);
    expect(existsSync(join(root, "deployed"))).toBe(false);
  }
});


describe("existing application staging", () => {
  test("selects staging without production bindings or scheduled jobs", () => {
    const selected = {...wrangler(), vars: {ENVIRONMENT: "staging", REVIEW_INVITATIONS_ENABLED: "false"}, triggers: {crons: []}};
    const config = {...wrangler(), name: "live", vars: {ENVIRONMENT: "production"}, d1_databases: [{database_id: "production"}], triggers: {crons: ["0 8 * * *"]}, env: {staging: selected}};
    expect(stagingConfig(config, "staging")).toEqual(selected);
    expect(() => stagingConfig(config, "production")).toThrow();
    expect(() => stagingConfig({...config, env: {staging: {...selected, vars: {ENVIRONMENT: "production"}}}}, "staging")).toThrow();
    expect(() => stagingConfig({...config, env: {staging: {...selected, triggers: {crons: ["* * * * *"]}}}}, "staging")).toThrow();
    validateProtectedConfig(stagingConfig(config, "staging"), protection);
  });
  test("allows only canonical exact signed callback exceptions and verifies rejection", async () => {
    const callback = {path: "/api/webhooks/stripe", why: "Existing Stripe sandbox callback verifies its signature", authProbe: {method: "POST", status: 400}};
    const registered = structuredClone(registry) as any;
    registered.gates[protection.gateKey].bypass = [callback];
    const live = state() as any;
    const domain = protection.hostname + callback.path;
    live.applications.push({domain, type: "self_hosted", destinations: [{type: "public", uri: domain}], policies: [{decision: "bypass", include: [{everyone: {}}]}]});
    expect(validateAccessState(protection, live, registered)).toMatchObject({reviewers: 3});
    await expect(probeCallbacks(protection, registered, async () => new Response("Invalid signature", {status: 400}))).resolves.toBeUndefined();
    await expect(probeCallbacks(protection, registered, async () => new Response("accepted", {status: 200}))).rejects.toThrow();
    live.applications[1].domain += "/*";
    expect(() => validateAccessState(protection, live, registered)).toThrow();
    for (const path of ["/", "/api/*", "/journal", "/api/webhooks/stripe/*"]) {
      registered.gates[protection.gateKey].bypass[0].path = path;
      expect(() => canonicalReviewers(protection, registered)).toThrow();
    }
  });
});
