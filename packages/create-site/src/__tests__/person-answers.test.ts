// The answers file's `person`, the switch that makes a site a person's own.

import { describe, expect, test } from "vitest";
import { readPerson } from "../answers";

describe("readPerson", () => {
  test("absent is a business site", () => {
    expect(readPerson(undefined)).toBeNull();
    expect(readPerson(null)).toBeNull();
  });

  test("a name alone gets a slug from the name and the home page as the profile", () => {
    expect(readPerson("Zoë O'Brien")).toEqual({
      slug: "zoe-o-brien",
      name: "Zoë O'Brien",
      alternateName: null,
      jobTitle: null,
      homeLocation: null,
      profilePath: "/",
    });
  });

  test("an object keeps what it sets", () => {
    expect(readPerson({ name: "Jo Bloggs", slug: "jo", alternateName: "Joanna", jobTitle: "Designer", homeLocation: "Manchester", profilePath: "/about" })).toEqual({
      slug: "jo",
      name: "Jo Bloggs",
      alternateName: "Joanna",
      jobTitle: "Designer",
      homeLocation: "Manchester",
      profilePath: "/about",
    });
  });

  test("refuses what would make a broken id or path", () => {
    expect(readPerson({})).toBe("person needs a name");
    expect(readPerson(["Jo"])).toBe("person takes a name, or an object with a name");
    expect(readPerson({ name: "Jo", slug: "Jo Bloggs" })).toMatch(/must be lowercase letters/);
    expect(readPerson({ name: "Jo", profilePath: "about" })).toMatch(/must be a path starting with/);
  });
});
