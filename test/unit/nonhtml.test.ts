import { describe, it, expect } from "vitest";
import { detectNonHtml, extractNonHtml } from "../../src/scrape/engines/nonhtml";
import { extractXlsx } from "../../src/scrape/engines/xlsx";
import { classifyDocumentBytes } from "../../src/scrape/docSignature";
import * as XLSX from "xlsx";

const b = (s: string) => Buffer.from(s, "utf8");

describe("WS1 non-HTML MIME routing", () => {
  it("detects JSON by content-type AND by signature (wrong ctype recovery)", () => {
    expect(detectNonHtml("application/json", b('{"a":1}'), "https://x/api").kind).toBe("json");
    const rec = detectNonHtml("text/html", b('{"a":1}'), "https://x/data"); // wrong ctype
    expect(rec.kind).toBe("json");
    expect(rec.bySignature).toBe(true);
  });

  it("detects XML and CSV and plain text", () => {
    expect(detectNonHtml("application/xml", b("<?xml version=\"1.0\"?><r/>"), "https://x").kind).toBe("xml");
    expect(detectNonHtml("text/csv", b("a,b\n1,2"), "https://x/f.csv").kind).toBe("csv");
    expect(detectNonHtml(undefined, b("a,b\n1,2"), "https://x/f.csv").kind).toBe("csv"); // ext tiebreaker
    expect(detectNonHtml("text/plain", b("hello"), "https://x/robots.txt").kind).toBe("text");
  });

  it("does NOT hijack real HTML", () => {
    expect(detectNonHtml("text/html", b("<!DOCTYPE html><html><body>hi</body></html>"), "https://x").kind).toBeNull();
  });

  it("does NOT hijack an HTML fragment served as text/html (regression: httpbingo/encoding/utf8)", () => {
    // A text/html body starting with a bare tag (<h1>, <pre>, …) is HTML, not XML.
    expect(detectNonHtml("text/html; charset=utf-8", b("<h1>Unicode Demo</h1><p>Taken from…</p><pre>…</pre>"), "https://httpbingo.org/encoding/utf8").kind).toBeNull();
    expect(detectNonHtml("text/html", b("<p>hello</p>"), "https://x").kind).toBeNull();
    // …but an unambiguous JSON body served as text/html IS still recovered.
    const rec = detectNonHtml("text/html", b('{"a":1}'), "https://x/api");
    expect(rec.kind).toBe("json");
    expect(rec.bySignature).toBe(true);
  });

  it("XML detection requires a real XML signature, not any tag", () => {
    expect(detectNonHtml(undefined, b("<h1>title</h1>"), "https://x").kind).not.toBe("xml"); // bare HTML tag
    expect(detectNonHtml(undefined, b("<?xml version=\"1.0\"?><r/>"), "https://x").kind).toBe("xml");
    expect(detectNonHtml(undefined, b("<rss version=\"2.0\"><channel/></rss>"), "https://x/feed").kind).toBe("xml");
  });

  it("JSON → readable key/value + structured metadata (no render)", async () => {
    const ex = await extractNonHtml("json", b('{"type":"general","setup":"a?","punchline":"b."}'), "application/json");
    expect(ex.text).toContain("setup: a?");
    expect(ex.metadata.topLevelKeys).toEqual(["type", "setup", "punchline"]);
    expect(ex.markdown).toContain("```json");
  });

  it("XML → readable hierarchy preserving element text", async () => {
    const ex = await extractNonHtml("xml", b('<?xml version="1.0"?><note><to>Tove</to><from>Jani</from></note>'), "application/xml");
    expect(ex.text).toContain("to: Tove");
    expect(ex.text).toContain("from: Jani");
    expect(ex.metadata.xmlRoot).toBe("note");
  });

  it("extracts real links from JSON/XML/text (structure, Track 1)", async () => {
    const j = await extractNonHtml("json", b('{"home":"https://example.com/","docs":"https://example.com/docs"}'), "application/json");
    expect(j.links).toContain("https://example.com/");
    expect(j.links).toContain("https://example.com/docs");
    const x = await extractNonHtml("xml", b('<?xml version="1.0"?><rss><channel><link>https://ex.com/a</link></channel></rss>'), "application/xml");
    expect(x.links).toContain("https://ex.com/a");
  });

  it("renders a JSON array of flat records as a markdown table (structure)", async () => {
    const arr = await extractNonHtml("json", b('[{"id":1,"name":"a"},{"id":2,"name":"b"}]'), "application/json");
    expect(arr.markdown).toContain("| id | name |");
    expect(arr.markdown).toContain("| 1 | a |");
  });

  it("CSV → delimiter-detected table + row/header structure", async () => {
    const ex = await extractNonHtml("csv", b('name,capital\nAndorra,Andorra la Vella\nPeru,Lima'), "text/csv");
    expect(ex.metadata.csvHeaders).toEqual(["name", "capital"]);
    expect(ex.metadata.csvRowCount).toBe(2);
    expect(ex.markdown).toContain("| name | capital |");
    expect(ex.markdown).toContain("Andorra la Vella");
  });

  it("CSV handles quoted fields with embedded commas", async () => {
    const ex = await extractNonHtml("csv", b('a,b\n"x,y",z'), "text/csv");
    expect(ex.metadata.csvRowCount).toBe(1);
    expect(ex.markdown).toContain("x,y");
  });

  it("invalid JSON is retained with a typed diagnostic (not faked)", async () => {
    const ex = await extractNonHtml("json", b("{not json"), "application/json");
    expect(ex.metadata.jsonParseError).toBeTruthy();
    expect(ex.text).toContain("{not json");
  });
});

describe("WS3 XLSX extraction", () => {
  function makeWorkbook(): Buffer {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([["Country", "Capital", "Pop"], ["France", "Paris", 67], ["Japan", "Tokyo", 125]]);
    XLSX.utils.book_append_sheet(wb, ws, "Data");
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  }

  it("extracts sheets, headers, rows to markdown + structured sheets", () => {
    const ex = extractXlsx(makeWorkbook());
    expect(ex.status).toBe("text_extracted");
    expect(ex.sheets?.[0]?.name).toBe("Data");
    expect(ex.markdown).toContain("| Country | Capital | Pop |");
    expect(ex.markdown).toContain("France");
    expect(ex.text).toContain("Tokyo");
    expect(ex.metadata?.sheetCount).toBe(1);
  });

  it("the ZIP-magic signature guard (finishXlsx) rejects non-workbook bytes before the lenient parser", () => {
    // Non-ZIP bytes are caught upstream by the shared document signature check —
    // SheetJS is lenient, so this guard is what prevents garbage → false success.
    const garbage = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);
    expect(classifyDocumentBytes(garbage, "docx", 200, undefined).kind).not.toBe("valid");
    const htmlMasq = Buffer.from("<!DOCTYPE html><html>404</html>", "utf8");
    expect(classifyDocumentBytes(htmlMasq, "docx", 404, "text/html").kind).toBe("http_error");
  });
});
