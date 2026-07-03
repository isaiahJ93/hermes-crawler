import { describe, it, expect } from "vitest";
import { classifyPageType } from "../../../src/intel/company/pagetype";
import { sameCompany, resolveCompanies } from "../../../src/intel/company/resolve";
import { buildCompanyProfile } from "../../../src/intel/company/profile";
import { extractSemanticPage } from "../../../src/intel/semantic";
import { extractOrganisations, extractEvents } from "../../../src/intel/entities";

const T = { crawlTimestamp: "2026-07-03T00:00:00Z", extractionRoute: "fetch" };

describe("page-type classification (WS8)", () => {
  it("classifies by URL + text, homepage by root", () => {
    expect(classifyPageType({ url: "https://acme.com/" }).pageType).toBe("homepage");
    expect(classifyPageType({ url: "https://acme.com/about-us", title: "About Us" }).pageType).toBe("about");
    expect(classifyPageType({ url: "https://acme.com/services", headings: ["Our Services"] }).pageType).toBe("services");
    expect(classifyPageType({ url: "https://acme.com/contact-us" }).pageType).toBe("contact");
    expect(classifyPageType({ url: "https://acme.com/supplier-registration" }).pageType).toBe("supplier_registration");
    expect(classifyPageType({ url: "https://acme.com/privacy-policy" }).pageType).toBe("legal");
    expect(classifyPageType({ url: "https://acme.com/random-xyz" }).pageType).toBe("unknown");
  });
});

describe("entity resolution (WS12) — strong keys only, no fuzzy-name merges", () => {
  it("merges on same domain / registration / linkedin / phone", () => {
    expect(sameCompany({ id: "a", domain: "https://www.acme.com/x" }, { id: "b", domain: "acme.com" }).match).toBe(true);
    expect(sameCompany({ id: "a", registrationNumber: "12345-6" }, { id: "b", registrationNumber: "123456" }).match).toBe(true);
    expect(sameCompany({ id: "a", linkedinCompanyUrl: "https://linkedin.com/company/acme/" }, { id: "b", linkedinCompanyUrl: "https://www.linkedin.com/company/acme" }).match).toBe(true);
  });

  it("does NOT merge two similarly-named unrelated firms without a strong key", () => {
    const a = { id: "a", legalName: "Gulf Engineering Ltd", domain: "gulfeng-uae.com" };
    const b = { id: "b", legalName: "Gulf Engineering LLC", domain: "gulfengineering-qa.com" };
    expect(sameCompany(a, b).match).toBe(false); // same-ish name, different domain, no shared phone
    const groups = resolveCompanies([a, b]);
    expect(groups.length).toBe(2); // kept distinct
  });

  it("merges name-match ONLY when corroborated by a shared phone; records rationale", () => {
    const a = { id: "a", legalName: "Acme Contracting LLC", phones: ["+971 4 123 4567"] };
    const b = { id: "b", legalName: "Acme Contracting", phones: ["00971041234567"] };
    const m = sameCompany(a, b);
    expect(m.match).toBe(true);
    expect(m.rationale).toMatch(/phone/);
    const groups = resolveCompanies([a, b]);
    expect(groups[0]?.memberIds.sort()).toEqual(["a", "b"]);
    expect(groups[0]?.rationale.length).toBeGreaterThan(0);
  });
});

describe("company profile (WS9/10) — public only, provenance", () => {
  it("builds a profile with legal name from JSON-LD, public role emails, certs, provenance", () => {
    const home = extractSemanticPage({ ...T, sourceUrl: "https://acme.example/", html:
      `<html><head><script type="application/ld+json">{"@type":"Organization","name":"Acme Contracting LLC","sameAs":["https://www.linkedin.com/company/acme"]}</script></head>
       <body><main><p>We are an EPC contractor delivering engineering, procurement and construction.</p><p>ISO 9001 certified.</p></main></body></html>` });
    const contact = extractSemanticPage({ ...T, sourceUrl: "https://acme.example/contact", pageType: "contact", html:
      `<body><main>Email us at sales@acme.example or procurement@acme.example. Private: ceo.personal@gmail.com</main></body>` });
    const services = extractSemanticPage({ ...T, sourceUrl: "https://acme.example/services", html:
      `<body><main><h1>Our Services</h1><ul><li>Mechanical works</li><li>HVAC installation</li></ul></main></body>` });
    const profile = buildCompanyProfile({ domain: "acme.example", pages: [home, contact, services], crawlTimestamp: T.crawlTimestamp });

    expect(profile.legalName?.value).toBe("Acme Contracting LLC");
    expect(profile.companyType).toBe("epc");
    expect(profile.certifications).toContain("ISO 9001");
    const emails = profile.publicContacts.filter(c => c.kind === "email").map(c => c.value);
    expect(emails).toContain("sales@acme.example");
    expect(emails).toContain("procurement@acme.example");
    expect(emails).not.toContain("ceo.personal@gmail.com"); // off-domain private email NOT collected
    expect(profile.linkedinCompanyUrl).toMatch(/linkedin\.com\/company\/acme/);
    // every material field has provenance
    expect(profile.provenance.find(p => p.fieldPath === "legalName")).toBeTruthy();
    expect(profile.provenance.find(p => p.fieldPath === "companyType")).toBeTruthy();
  });
});

describe("entity/event extraction (WS6) — evidence-anchored", () => {
  it("extracts organisations with legal suffixes + evidence spans", () => {
    const orgs = extractOrganisations("The deal involved Acme Contracting LLC and Gulf Steel Industries Ltd.");
    expect(orgs.map(o => o.name)).toContain("Acme Contracting LLC");
    expect(orgs[0]?.evidenceText).toBeTruthy();
    expect(orgs[0]?.evidenceHash).toHaveLength(32);
  });

  it("extracts a contract-award event with value/currency + exact evidence", () => {
    const events = extractEvents("Acme Contracting LLC was awarded a $50 million contract to build the new facility.");
    const e = events.find(x => x.eventType === "contract_awarded");
    expect(e).toBeTruthy();
    expect(e?.value).toBe(50_000_000);
    expect(e?.currency).toBe("USD");
    expect(e?.organisations).toContain("Acme Contracting LLC");
    expect(e?.evidenceFields.length).toBeGreaterThan(0);
  });

  it("does NOT emit an event from a topic mention without a trigger", () => {
    const events = extractEvents("The construction industry in the region continues to grow steadily each year.");
    expect(events.length).toBe(0);
  });
});
