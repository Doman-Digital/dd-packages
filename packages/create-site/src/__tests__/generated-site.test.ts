// The end of the line: generate a site, then run the checks it ships with
// against it, using the workspace seo and graph source. If a template and a
// package stop agreeing, this fails here rather than on a client's first build.

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test } from "vitest";
import { findGraphIssues } from "@domandigital/graph";
import { liveLinkedUrls, validateCoverage, validateRedirects } from "@domandigital/seo";
import { run } from "../run";
import { ANSWERS, PACKAGE_ROOT, captureIo, cleanup, makeProject, writeAnswers } from "./fixtures";
import type { Kind } from "./fixtures";

const roots: string[] = [];
afterAll(() => roots.forEach(cleanup));

async function scaffoldIn(root: string, answers: Record<string, unknown> = {}, extra: string[] = []): Promise<number> {
  const { io } = captureIo(root);
  return run(["--yes", "--no-gate", "--skip-install", "--answers", writeAnswers(root, answers), ...extra], io);
}

async function generate(kind: Kind, answers: Record<string, unknown> = {}): Promise<string> {
  const root = makeProject(kind);
  roots.push(root);
  expect(await scaffoldIn(root, answers)).toBe(0);
  return root;
}

type Enumerators = { routesOnDisk: (root: string) => string[]; dynamicRoutesOnDisk: (root: string) => string[] };

const load = async <T>(root: string, path: string): Promise<T> => (await import(pathToFileURL(join(root, path)).href)) as T;

function tsFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) {
        if (name !== "node_modules") walk(abs);
      } else if (name.endsWith(".ts")) out.push(abs);
    }
  };
  walk(root);
  // These two need the framework itself installed; a real site typechecks them.
  return out.filter((f) => !/config\.test\.ts$|(next|astro)\.config\./.test(f));
}

function typeErrors(root: string): string[] {
  const src = (pkg: string) => join(PACKAGE_ROOT, "..", pkg, "src", "index.ts");
  const program = ts.createProgram(tsFiles(root), {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    resolveJsonModule: true,
    esModuleInterop: true,
    skipLibCheck: true,
    types: ["node"],
    typeRoots: [join(PACKAGE_ROOT, "node_modules", "@types")],
    paths: { "@domandigital/seo": [src("seo")], "@domandigital/graph": [src("graph")] },
  });
  return ts.getPreEmitDiagnostics(program).map((d) => {
    const where = d.file ? `${relative(root, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}` : "";
    return `${where} ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`;
  });
}

for (const kind of ["next-root", "next-src", "astro"] as const) {
  describe(`a generated ${kind} site`, () => {
    test("passes its own coverage, redirect and JSON-LD checks on the first day", async () => {
      const root = await generate(kind);
      const { routesOnDisk, dynamicRoutesOnDisk } = await load<Enumerators>(root, "tests/seo/routes-on-disk.ts");
      const routes = await load<typeof import("./fixtures-types").Routes>(root, "site.routes.ts");
      const { facts } = await load<typeof import("./fixtures-types").Facts>(root, "site.facts.ts");
      const { buildPageGraph } = await load<typeof import("./fixtures-types").PageGraph>(
        root,
        kind === "next-root" ? "lib/graph/page-graph.ts" : "src/lib/graph/page-graph.ts",
      );

      const onDisk = routesOnDisk(root);
      expect(onDisk).toEqual(["/", "/accessibility", "/cookies", "/press", "/privacy", "/resources", "/services/rewiring", "/terms"]);
      expect(dynamicRoutesOnDisk(root)).toEqual(["/blog/[slug]"]);
      expect(
        validateCoverage({
          routesOnDisk: onDisk,
          dynamicRoutesOnDisk: dynamicRoutesOnDisk(root),
          policy: routes.policy,
          moneyRoutes: routes.moneyRoutes,
          targets: routes.targets,
        }),
      ).toEqual([]);
      expect(
        validateRedirects({ linkedUrls: liveLinkedUrls({ links: [] }), routesOnDisk: onDisk, redirects: [], policy: routes.policy, hosts: [new URL(facts.url).hostname] }),
      ).toEqual([]);
      for (const entry of routes.policy.filter((p) => p.indexable && !p.isDynamicPattern)) {
        expect(findGraphIssues(buildPageGraph({ path: entry.path, name: entry.path })), entry.path).toEqual([]);
      }
    });

    test("typechecks", async () => {
      const root = await generate(kind);
      expect(typeErrors(root)).toEqual([]);
    });

    test("the coverage check fails when a dynamic route is added without a policy pattern", async () => {
      const root = await generate(kind);
      const page = kind === "astro" ? "src/pages/case-studies/[slug].astro" : `${kind === "next-src" ? "src/app" : "app"}/case-studies/[slug]/page.tsx`;
      mkdirSync(dirname(join(root, page)), { recursive: true });
      writeFileSync(join(root, page), kind === "astro" ? "<h1>Case study</h1>\n" : "export default function P() { return null; }\n");
      const { routesOnDisk, dynamicRoutesOnDisk } = await load<Enumerators>(root, "tests/seo/routes-on-disk.ts");
      const routes = await load<typeof import("./fixtures-types").Routes>(root, "site.routes.ts");
      expect(validateCoverage({ routesOnDisk: routesOnDisk(root), dynamicRoutesOnDisk: dynamicRoutesOnDisk(root), policy: routes.policy })).toEqual([
        { kind: "dynamic-route-missing-policy", path: "/case-studies/[slug]", pattern: "/case-studies/*" },
      ]);
    });

    test("the coverage check fails when a page is added without a policy entry", async () => {
      const root = await generate(kind);
      const page = kind === "astro" ? "src/pages/new-page.astro" : `${kind === "next-src" ? "src/app" : "app"}/new-page/page.tsx`;
      mkdirSync(dirname(join(root, page)), { recursive: true });
      writeFileSync(join(root, page), kind === "astro" ? "<h1>New</h1>\n" : "export default function P() { return null; }\n");
      const { routesOnDisk } = await load<{ routesOnDisk: (root: string) => string[] }>(root, "tests/seo/routes-on-disk.ts");
      const routes = await load<typeof import("./fixtures-types").Routes>(root, "site.routes.ts");
      expect(validateCoverage({ routesOnDisk: routesOnDisk(root), policy: routes.policy })).toEqual([{ kind: "route-missing-policy", path: "/new-page" }]);
    });
  });
}

describe("a generated handover site", () => {
  test("typechecks with only the invisible layers, and again with every piece added", async () => {
    for (const extra of [[], ["--with", "credit,consent,analytics,legal,press,resources"]]) {
      const root = makeProject("astro");
      roots.push(root);
      const { io } = captureIo(root, { gate: async () => ({ ok: true, message: "" }) });
      const args = ["--yes", "--skip-install", "--handover", "--reason", "the client already has an Astro site", "--answers", writeAnswers(root, { programme: "DOM-999" }), ...extra];
      expect(await run(args, io)).toBe(0);
      expect(typeErrors(root)).toEqual([]);
    }
  }, 180_000);
});

const PERSON = { name: "Jo Bloggs", alternateName: "Joanna Bloggs", jobTitle: "Designer", homeLocation: "Manchester" };
const pageGraphPath = (kind: Kind) => (kind === "next-root" ? "lib/graph/page-graph.ts" : "src/lib/graph/page-graph.ts");
const typesIn = (graph: { "@graph": Array<Record<string, unknown>> }) => graph["@graph"].flatMap((n) => [n["@type"] as string | string[]].flat());

for (const kind of ["next-root", "astro"] as const) {
  describe(`a generated ${kind} site that is a person`, () => {
    test("builds every page's graph around the Person, with no Organization and no dangling @id", async () => {
      const root = await generate(kind, { person: PERSON });
      expect(readFileSync(join(root, "site.facts.ts"), "utf8")).toContain(`person: {
    slug: "jo-bloggs",
    name: "Jo Bloggs",
    alternateName: "Joanna Bloggs",
    jobTitle: "Designer",
    homeLocation: "Manchester",
    profilePath: "/",
  },`);
      const routes = await load<typeof import("./fixtures-types").Routes>(root, "site.routes.ts");
      const { buildPageGraph } = await load<typeof import("./fixtures-types").PageGraph>(root, pageGraphPath(kind));
      const origin = ANSWERS.siteUrl;
      for (const entry of routes.policy.filter((p) => p.indexable && !p.isDynamicPattern)) {
        const graph = buildPageGraph({ path: entry.path, name: entry.path });
        expect(findGraphIssues(graph), entry.path).toEqual([]);
        const types = typesIn(graph);
        expect(types, entry.path).not.toContain("Organization");
        expect(types, entry.path).not.toContain("LocalBusiness");
        expect(JSON.stringify(graph), entry.path).not.toContain("#organization");
        expect(types.slice(0, 3), entry.path).toEqual(["Person", "WebSite", entry.path === "/" ? "ProfilePage" : "WebPage"]);
      }
      const home = buildPageGraph({ path: "/", name: "Jo Bloggs" })["@graph"];
      expect(home[0]).toMatchObject({
        "@id": `${origin}/#person-jo-bloggs`,
        name: "Jo Bloggs",
        alternateName: "Joanna Bloggs",
        url: origin,
        jobTitle: "Designer",
        homeLocation: { "@type": "Place", name: "Manchester" },
      });
      expect(home[0]).not.toHaveProperty("worksFor");
      expect(home[1]).toMatchObject({ publisher: { "@id": `${origin}/#person-jo-bloggs` } });
      expect(home[2]).toMatchObject({ mainEntity: { "@id": `${origin}/#person-jo-bloggs` } });
    });

    test("typechecks", async () => {
      const root = await generate(kind, { person: PERSON });
      expect(typeErrors(root)).toEqual([]);
    });

    test("--check reports the page-graph files unchanged", async () => {
      const root = await generate(kind, { person: PERSON });
      expect(await scaffoldIn(root, { person: PERSON }, ["--check"])).toBe(0);
    });
  });
}

describe("a business site that becomes a person", () => {
  test("needs only its own facts file edited: --check stays clean and the graph turns into person mode", async () => {
    const root = await generate("astro");
    const before = readFileSync(join(root, "src/lib/graph/page-graph.ts"), "utf8");
    const factsPath = join(root, "site.facts.ts");
    const facts = readFileSync(factsPath, "utf8");
    writeFileSync(
      factsPath,
      facts.replace(
        "webAnalytics: { token: null },",
        `webAnalytics: { token: null },
  person: { slug: "jo-bloggs", name: "Jo Bloggs", alternateName: null, jobTitle: null, homeLocation: null, profilePath: "/" },`,
      ),
    );
    expect(await scaffoldIn(root, {}, ["--check"])).toBe(0);
    expect(readFileSync(join(root, "src/lib/graph/page-graph.ts"), "utf8")).toBe(before);
    const { buildPageGraph } = await load<typeof import("./fixtures-types").PageGraph>(root, pageGraphPath("astro"));
    const graph = buildPageGraph({ path: "/", name: "Home" });
    expect(findGraphIssues(graph)).toEqual([]);
    expect(typesIn(graph)).toEqual(["Person", "WebSite", "ProfilePage"]);
    expect(typeErrors(root)).toEqual([]);
  });
});
