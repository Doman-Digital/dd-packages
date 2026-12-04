import { describe, expect, it } from "vitest";
import { campaignTag, classifySource, cleanPath, currentSource, LINK_TAGS, tagLink, tagProblems } from "../index.js";

const home = "https://www.example.co.uk/";

describe("classifySource", () => {
  it.each([
    ["the Google profile's tagged website link", `${home}?utm_source=google&utm_medium=organic&utm_campaign=gbp_profile`, "https://www.google.com/", "google-profile"],
    ["the tagged link with no referrer", `${home}?utm_source=google&utm_medium=organic&utm_campaign=gbp_profile`, "", "google-profile"],
    ["an untagged Google search", home, "https://www.google.co.uk/", "search"],
    ["Bing", home, "https://www.bing.com/", "search"],
    ["an Instagram bio link", `${home}?utm_source=instagram&utm_medium=social&utm_campaign=bio`, "https://l.instagram.com/", "social"],
    ["an untagged Facebook visit", home, "https://m.facebook.com/", "social"],
    ["a visit with nothing to go on", home, "", "direct"],
    ["a booking email link", `${home}?utm_source=booking&utm_medium=email&utm_campaign=confirmation`, "", "other"],
    ["a QR code", `${home}?utm_source=qr&utm_medium=offline&utm_campaign=window`, "", "other"],
    ["Gmail, which is not a search", home, "https://mail.google.com/", "other"],
    ["another website", home, "https://news.example.org/story", "other"],
    ["a paid click", `${home}?gclid=abc`, "https://www.google.com/", "other"],
    ["a paid campaign", `${home}?utm_source=google&utm_medium=cpc&utm_campaign=autumn`, "", "other"],
  ])("%s", (_, url, referrer, expected) => {
    expect(classifySource({ url, referrer })).toBe(expected);
  });

  it("says nothing on a later page of the same site, www or not", () => {
    expect(classifySource({ url: `${home}prices`, referrer: "https://example.co.uk/" })).toBeNull();
  });

  it("returns null outside a browser", () => {
    expect(currentSource()).toBeNull();
  });
});

describe("campaignTag", () => {
  it("keeps the three tags and nothing else from the URL", () => {
    expect(campaignTag(`${home}?utm_source=Instagram&utm_medium=social&utm_campaign=bio&email=a@b.com`)).toBe("instagram/social/bio");
  });
  it("drops values that could identify someone", () => {
    expect(campaignTag(`${home}?utm_source=mail&utm_medium=email&utm_campaign=cust-00812345`)).toBe("mail/email/-");
  });
  it("is empty for untagged and paid arrivals, so advert performance is never counted", () => {
    expect(campaignTag(home)).toBe("");
    expect(campaignTag(`${home}?utm_source=google&utm_medium=cpc&utm_campaign=x`)).toBe("");
    expect(campaignTag(`${home}?utm_source=meta&utm_medium=paid_social&utm_campaign=x`)).toBe("");
  });
});

describe("link tags", () => {
  it("tags a profile link the way google-checkup asks for it", () => {
    expect(tagLink(home, "google-profile")).toBe(`${home}?utm_source=google&utm_medium=organic&utm_campaign=gbp_profile`);
    expect(LINK_TAGS["google-profile"].utm_campaign).toBe("gbp_profile");
  });
  it("keeps what the link already had", () => {
    expect(tagLink(`${home}book?service=1#top`, "qr", { utm_campaign: "window" })).toBe(
      `${home}book?service=1&utm_source=qr&utm_medium=offline&utm_campaign=window#top`,
    );
  });
  it("refuses a tag with nothing to say", () => {
    expect(() => tagLink(home, "email", { utm_source: "booking" })).toThrow(/utm_campaign/);
  });
  it("names what is wrong with an untagged link", () => {
    expect(tagProblems(home, "instagram-bio")).toEqual(["utm_source is missing", "utm_medium is missing", "utm_campaign is missing"]);
    expect(tagProblems(tagLink(home, "facebook-bio"), "instagram-bio")).toEqual(["utm_source is facebook, expected instagram"]);
    expect(tagProblems(tagLink(home, "instagram-bio"), "instagram-bio")).toEqual([]);
  });
});

describe("cleanPath", () => {
  it.each([
    ["/", "/"],
    ["/prices/?x=1#top", "/prices"],
    ["/blog/house-rewire-cost-guide-2026", "/blog/house-rewire-cost-guide-2026"],
    ["/areas/rewiring-in-uxbridge-and-hillingdon", "/areas/rewiring-in-uxbridge-and-hillingdon"],
    ["/book/manage/8fK2mQz7Lp0Xv4Tn9bYc", "/book/manage/:id"],
    ["/booking/550e8400-e29b-41d4-a716-446655440000", "/booking/:id"],
    ["/order/100234", "/order/:id"],
    ["/u/someone%40example.com", "/u/:id"],
    ["/t/9f86d081884c7d659a2feaa0c55ad015", "/t/:id"],
  ])("%s becomes %s", (path, expected) => {
    expect(cleanPath(path)).toBe(expected);
  });
});
