import { describe, it, expect } from "vitest";
import { decodeHtmlBuffer } from "../../src/vendor/firecrawl/decode-html-buffer";

/**
 * WS6 encoding coverage. TextDecoder (built into Node) handles the legacy CJK and
 * Arabic encodings; these fixtures lock byte-exact round-trips + BOM detection.
 * No transliteration, no destructive normalization.
 */
const wrap = (bodyBytes: Buffer, charset: string) =>
  Buffer.concat([Buffer.from(`<html><head><meta charset="${charset}"></head><body>`, "latin1"), bodyBytes, Buffer.from("</body></html>", "latin1")]);

const body = (t: string) => t.match(/body>([\s\S]*)<\/body/)?.[1] ?? "";

describe("WS6 encoding decode (header charset)", () => {
  it("Shift-JIS (Windows-31J) — こんにちは", () => {
    const sjis = Buffer.from([0x82, 0xb1, 0x82, 0xf1, 0x82, 0xc9, 0x82, 0xbf, 0x82, 0xcd]);
    const d = decodeHtmlBuffer(wrap(sjis, "shift_jis"), "text/html; charset=shift_jis");
    expect(d.charset).toBe("shift_jis");
    expect(body(d.text)).toBe("こんにちは");
    expect(d.text).not.toContain("�");
  });

  it("EUC-JP — 日本", () => {
    const euc = Buffer.from([0xc6, 0xfc, 0xcb, 0xdc]);
    const d = decodeHtmlBuffer(wrap(euc, "euc-jp"), "text/html; charset=euc-jp");
    expect(body(d.text)).toBe("日本");
  });

  it("Big5 — 網頁 (traditional Chinese)", () => {
    const big5 = Buffer.from([0xba, 0xf4, 0xad, 0xb6]);
    const d = decodeHtmlBuffer(wrap(big5, "big5"), "text/html; charset=big5");
    expect(body(d.text)).toBe("網頁");
  });

  it("GB18030 — 网页 (simplified Chinese)", () => {
    const gb = Buffer.from([0xcd, 0xf8, 0xd2, 0xb3]);
    const d = decodeHtmlBuffer(wrap(gb, "gb18030"), "text/html; charset=gb18030");
    expect(body(d.text)).toBe("网页");
  });

  it("windows-1256 — Arabic مرحبا", () => {
    const win = Buffer.from([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
    const d = decodeHtmlBuffer(wrap(win, "windows-1256"), "text/html; charset=windows-1256");
    expect(body(d.text)).toBe("مرحبا");
  });

  it("falls back to <meta charset> when the header omits it", () => {
    const sjis = Buffer.from([0x82, 0xb1, 0x82, 0xf1]); // こん
    const d = decodeHtmlBuffer(wrap(sjis, "shift_jis"), "text/html");
    expect(d.charsetSource).toBe("meta");
    expect(body(d.text)).toBe("こん");
  });
});

describe("WS6 BOM detection (authoritative over declared charset)", () => {
  it("UTF-8 BOM is detected and stripped", () => {
    const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("héllo 世界", "utf8")]);
    const d = decodeHtmlBuffer(buf, "text/html; charset=iso-8859-1"); // wrong header — BOM wins
    expect(d.charsetSource).toBe("bom");
    expect(d.text).toBe("héllo 世界");
    expect(d.text).not.toContain("﻿");
  });
});
