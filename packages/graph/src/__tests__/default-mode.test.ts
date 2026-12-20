// A business site's output does not move. fixtures/default-mode.json was
// written from graph 0.7.1 (commit e43db9c, before person mode); every
// builder, with every optional field set, must still emit it byte for byte.

import { describe, expect, it } from "vitest";
import { buildEveryDefaultNode } from "./default-mode.inputs";
import pinned from "./fixtures/default-mode.json";

function serialise(): string {
  const built = buildEveryDefaultNode();
  const ids = built.ids as Record<string, unknown>;
  const out = {
    ...built,
    ids: Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, typeof v === "function" ? (v as (s: string) => string)("x") : v])),
  };
  return `${JSON.stringify(out, null, 2)}\n`;
}

describe("default mode", () => {
  it("emits exactly what 0.7.1 emitted, key order included", () => {
    // Parsing and re-serialising the fixture keeps its key order, so this is
    // a byte comparison with the file as written.
    expect(serialise()).toBe(`${JSON.stringify(pinned, null, 2)}\n`);
  });
});
