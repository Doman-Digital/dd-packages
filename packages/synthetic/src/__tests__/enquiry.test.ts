import { describe, expect, it } from "vitest";
import { enquiryNotice } from "../enquiry";

const base = { client: "acme", form: "enquiry", to: "owner@example.com" };
const tags = (n: ReturnType<typeof enquiryNotice>) => Object.fromEntries(n.tags.map((t) => [t.name, t.value]));

describe("enquiryNotice", () => {
  it("tags the notice and links the mark page with the same ref", () => {
    const notice = enquiryNotice({ ...base, cameFrom: "google-profile" });
    const t = tags(notice);
    expect(t).toMatchObject({ dd_kind: "enquiry", dd_form: "enquiry", dd_src: "google-profile" });
    expect(t.dd_ref).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(notice.markUrl).toBe(`https://status.domandigital.co.uk/mark/acme/${t.dd_ref}`);
    expect(t).not.toHaveProperty("dd_test");
  });

  it("makes a new ref each time", () => {
    expect(enquiryNotice(base).markUrl).not.toBe(enquiryNotice(base).markUrl);
  });

  it("leaves the source out rather than guess it or pass a visitor's text through", () => {
    for (const cameFrom of [undefined, null, "", "Jane Smith", "jane@example.com", 3]) {
      expect(tags(enquiryNotice({ ...base, cameFrom }))).not.toHaveProperty("dd_src");
    }
  });

  it("marks a canary send and a declared test, so neither is counted", () => {
    expect(tags(enquiryNotice({ ...base, to: "s-abc12345@canary.domandigital.co.uk" })).dd_test).toBe("1");
    expect(tags(enquiryNotice({ ...base, test: true })).dd_test).toBe("1");
  });

  it("uses only characters Resend allows in a tag", () => {
    for (const { name, value } of enquiryNotice({ ...base, cameFrom: "search", test: true }).tags) {
      expect(name).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(value).toMatch(/^[A-Za-z0-9_-]{1,256}$/);
    }
  });

  it("refuses a client or form that is not a slug", () => {
    expect(() => enquiryNotice({ ...base, client: "Acme Ltd" })).toThrow(TypeError);
    expect(() => enquiryNotice({ ...base, form: "../x" })).toThrow(TypeError);
  });
});
