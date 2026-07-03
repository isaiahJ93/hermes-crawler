import { describe, it, expect } from "vitest";
import { extractSemanticPage } from "../../../src/intel/semantic";

const T = { crawlTimestamp: "2026-07-03T00:00:00Z", extractionRoute: "fetch" };

describe("semantic page extraction (WS13)", () => {
  it("extracts headings into a section tree + typed blocks", () => {
    const html = `<html><body><main>
      <h1>Acme Engineering</h1>
      <h2>Services</h2><ul><li>HVAC design</li><li>Chilled water</li></ul>
      <h2>Certifications</h2><p>We hold ISO 9001 and ISO 45001 certification.</p>
      <table><tr><th>Project</th><th>Year</th></tr><tr><td>Data centre A</td><td>2024</td></tr></table>
      <blockquote>Delivered on time and on budget.</blockquote>
    </main></body></html>`;
    const p = extractSemanticPage({ ...T, html, sourceUrl: "https://acme.example/" });
    expect(p.sectionTree[0]?.heading).toBe("Acme Engineering");
    expect(p.sectionTree[0]?.children.map(c => c.heading)).toEqual(["Services", "Certifications"]);
    const types = p.typedBlocks.map(b => b.type);
    expect(types).toContain("list");
    expect(types).toContain("table");
    expect(types).toContain("quote");
    const certs = p.typedBlocks.filter(b => b.type === "certification").map(b => b.text);
    expect(certs).toContain("ISO 9001");
    expect(certs).toContain("ISO 45001");
  });

  it("extracts contact blocks (email/phone) but not image filenames", () => {
    const html = `<body><footer class="footer">sales@acme.example +971 4 123 4567 <img src="logo.png"></footer>
      <main>Contact: info@acme.example or call +1 (555) 010-2000. Bad: user@site.png</main></body>`;
    const p = extractSemanticPage({ ...T, html, sourceUrl: "https://acme.example/contact" });
    const emails = p.typedBlocks.filter(b => b.type === "contactBlock" && b.data?.email).map(b => b.data!.email);
    expect(emails).toContain("info@acme.example"); // footer stripped as chrome; main kept
    expect(emails).not.toContain("user@site.png"); // image-like emails rejected
    const phones = p.typedBlocks.filter(b => b.type === "contactBlock" && b.data?.phone).map(b => b.data!.phone);
    expect(phones.length).toBeGreaterThan(0);
  });

  it("parses JSON-LD Person/PostalAddress into strong-evidence cards", () => {
    const html = `<html><head>
      <script type="application/ld+json">{"@type":"Person","name":"Jane Doe","jobTitle":"CEO"}</script>
      <script type="application/ld+json">{"@type":"Organization","name":"Acme","address":{"@type":"PostalAddress","streetAddress":"1 Main St","addressLocality":"Dubai","addressCountry":"AE"}}</script>
      </head><body><main>x</main></body></html>`;
    const p = extractSemanticPage({ ...T, html, sourceUrl: "https://acme.example/about" });
    expect(p.jsonLd.length).toBe(2);
    const person = p.typedBlocks.find(b => b.type === "personCard");
    expect(person?.data?.name).toBe("Jane Doe");
    expect(person?.confidence).toBeGreaterThanOrEqual(0.9);
    const addr = p.typedBlocks.find(b => b.type === "address");
    expect(addr?.text).toContain("Dubai");
  });

  it("does NOT fabricate person cards from mere name+description text", () => {
    const html = `<body><main><div><h3>John Smith</h3><p>An experienced professional in the field.</p></div></main></body>`;
    const p = extractSemanticPage({ ...T, html, sourceUrl: "https://x/" });
    // No JSON-LD/microdata Person → no personCard (heading is a headingSection, not a card).
    expect(p.typedBlocks.find(b => b.type === "personCard")).toBeUndefined();
  });

  it("extracts downloadable documents as typed blocks with the file type", () => {
    const html = `<body><main><a href="/docs/capability-statement.pdf">Capability Statement</a><a href="/about">About</a></main></body>`;
    const p = extractSemanticPage({ ...T, html, sourceUrl: "https://acme.example/" });
    const doc = p.typedBlocks.find(b => b.type === "downloadableDocument");
    expect(doc?.data?.fileType).toBe("pdf");
    expect(doc?.links[0]).toContain("capability-statement.pdf");
  });
});
