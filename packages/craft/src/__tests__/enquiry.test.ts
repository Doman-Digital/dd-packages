import { describe, expect, it } from "vitest";
import { buildEnquiryRoutes, startedMessage, type EnquiryContact } from "../enquiry/index.js";

const contact: EnquiryContact = {
  greetingName: "Dave",
  phone: { display: "0161 570 1010", e164: "+441615701010" },
  whatsapp: "https://wa.me/441615701010",
  email: "hello@example.co.uk",
};

const typed = { name: "Sam Lee", phone: "07700 900123", postcode: "M1 1AA", message: "Leaking tap & a drip" };

describe("buildEnquiryRoutes", () => {
  it("offers call, WhatsApp and a started email, in that order", () => {
    const routes = buildEnquiryRoutes(contact, typed);
    expect(routes.map((r) => r.kind)).toEqual(["call", "whatsapp", "email"]);
    expect(routes[0]).toEqual({ kind: "call", href: "tel:+441615701010", label: "Call 0161 570 1010" });
  });

  it("starts the WhatsApp and email messages with what the visitor typed", () => {
    const [, whatsapp, email] = buildEnquiryRoutes(contact, typed);
    const waText = decodeURIComponent(new URL(whatsapp.href).searchParams.get("text") ?? "");
    expect(waText).toContain("Hello Dave, I tried your website form and it did not send.");
    expect(waText).toContain("Name: Sam Lee");
    expect(waText).toContain("Leaking tap & a drip");
    expect(email.href.startsWith("mailto:hello@example.co.uk?subject=Enquiry%20from%20your%20website&body=")).toBe(true);
    expect(decodeURIComponent(email.href.split("&body=")[1])).toBe(waText);
  });

  it("leaves out a route the business does not publish", () => {
    const routes = buildEnquiryRoutes({ greetingName: "Cherif", whatsapp: "https://wa.me/447700900123", email: "info@example.co.uk" });
    expect(routes.map((r) => r.kind)).toEqual(["whatsapp", "email"]);
  });

  it("keeps the free text out when asked (a form that can hold health details)", () => {
    const routes = buildEnquiryRoutes(contact, { ...typed, message: "My child has anxiety" }, { includeMessage: false });
    for (const r of routes) expect(decodeURIComponent(r.href)).not.toContain("anxiety");
    expect(decodeURIComponent(routes[1].href)).toContain("Name: Sam Lee");
  });

  it("takes the button words from the site's copy", () => {
    const routes = buildEnquiryRoutes(contact, {}, { labels: { email: "Email us" } });
    expect(routes[2].label).toBe("Email us");
    expect(routes[1].label).toBe("Message on WhatsApp");
  });

  it("refuses malformed links from the facts file", () => {
    expect(() => buildEnquiryRoutes({ ...contact, whatsapp: "https://wa.me/441615701010?text=hi" })).toThrow(/no query/);
    expect(() => buildEnquiryRoutes({ ...contact, phone: { display: "0161", e164: "0161 570 1010" } })).toThrow(/e164/);
    expect(() => buildEnquiryRoutes({ ...contact, email: "hello@example.co.uk?cc=x@y.z" })).toThrow(/email/);
  });
});

describe("startedMessage", () => {
  it("ignores empty and non-string values", () => {
    expect(startedMessage("Dave", { name: "  ", phone: 7, message: "" })).toBe("Hello Dave, I tried your website form and it did not send.");
  });
});
