import { describe, it, expect } from "vitest";
import { extractFromHtml } from "../../src/scrape/extract";

const HTML = `<!doctype html><html lang="en"><head>
  <title>Acme Supplier — Data Centre Cooling</title>
  <meta name="description" content="Precision cooling for data centres." />
  <meta property="og:title" content="Acme DC Cooling" />
  <link rel="canonical" href="/en/products/cooling" />
</head><body>
  <nav><a href="/home">Home</a></nav>
  <main><h1>Data Centre Cooling</h1>
    <p>Acme supplies chilled-water and CRAC units for hyperscale and edge data centres across the region.</p>
    <a href="datasheet.pdf">Datasheet</a>
    <a href="https://partner.example/spec">Partner spec</a>
  </main>
  <footer>© Acme</footer>
</body></html>`;

describe("extractFromHtml", () => {
  const ex = extractFromHtml(HTML, "https://acme.example/en/products/cooling", { onlyMainContent: true });

  it("extracts title (prefers <title>)", () => {
    expect(ex.title).toBe("Acme Supplier — Data Centre Cooling");
  });
  it("extracts metadata (description, og) from RAW html even under onlyMainContent", () => {
    expect(ex.metadata.description).toBe("Precision cooling for data centres.");
    expect(ex.metadata.ogTitle).toBe("Acme DC Cooling");
  });
  it("resolves canonical relative to the page URL", () => {
    expect(ex.canonicalUrl).toBe("https://acme.example/en/products/cooling");
  });
  it("resolves links to absolute URLs (incl. the PDF)", () => {
    expect(ex.links).toContain("https://acme.example/en/products/datasheet.pdf");
    expect(ex.links).toContain("https://partner.example/spec");
  });
  it("produces clean markdown + text with the main content", () => {
    expect(ex.cleanedMarkdown).toContain("Data Centre Cooling");
    expect(ex.cleanedText).toContain("chilled-water");
    // onlyMainContent should have dropped the footer copyright
    expect(ex.cleanedText).not.toContain("© Acme");
  });
});
