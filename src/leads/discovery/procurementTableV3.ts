// Phase-5 Move 6 — award, bidder & prequalification table extraction v3.
//
// Raises document yield from public procurement tables with typed records,
// merged-cell + multi-row-header + continuation-row handling, EN+AR, currency
// normalization, strong-key company resolution, and the EXACT bidder-vs-winner
// distinction. No value inference from adjacent unrelated rows.

export interface TableCellEvidence {
  row: number;
  col: number;
  text: string;
  header?: string;
}

export type ProcurementRecordType =
  | "winner" | "bidder" | "shortlisted" | "prequalified" | "disqualified"
  | "category" | "procurement_plan" | "award_value";

export interface ProcurementTableRecord {
  documentId: string;
  tableId: string;
  rowIndex: number;
  recordType: ProcurementRecordType;
  companyRaw: string;
  companyResolvedId?: string;
  companyArabic?: string; // Arabic name retained separately from transliteration
  lot?: string;
  categoryCode?: string;
  amount?: number;
  currency?: string;
  status?: string;
  // ── D5: Australian procurement-table columns (additive; absent on Gulf docs) ─
  abn?: string; // 11-digit ABN, digits-only normalised — captured ONLY from an ABN column
  agency?: string; // procuring agency/department (AusTender CN tables)
  atmId?: string; // Approach-to-Market identifier
  contractId?: string; // contract-notice id (e.g. CN…)
  state?: string; // AU state/territory column
  evidence: TableCellEvidence[];
  confidence: number;
  reviewRequired: boolean;
}

// D5: AUD added for Australian award tables — everything else unchanged.
const CURRENCY_RE = /\b(AED|SAR|QAR|BHD|USD|OMR|KWD|AUD)\b/;
const AMOUNT_RE = /([\d,]+(?:\.\d+)?)/;
const ARABIC = /[؀-ۿ]/;
const CPV = /\b\d{8}(?:-\d)?\b/; // matches CPV and 8-digit UNSPSC codes alike
const ABN_VALUE = /\b(\d{2}[ .]?\d{3}[ .]?\d{3}[ .]?\d{3})\b/;

// Column-header → semantic role. D5 NOTE: the Australian roles are checked
// AFTER every pre-existing rule, so no header that previously resolved to a
// role can change — only headers that previously fell through to "other" can
// now resolve (frozen Gulf behaviour preserved; "work package" stays "lot").
function headerRole(header: string): "company" | "amount" | "lot" | "category" | "status" | "abn" | "agency" | "atm_id" | "contract_id" | "state" | "other" {
  const h = header.toLowerCase();
  if (/bidder|winner|contractor|company|supplier|tenderer|name|الشركة|المورد|الفائز/.test(h)) return "company";
  if (/value|amount|price|قيمة|السعر/.test(h)) return "amount";
  if (/lot|package|رقم/.test(h)) return "lot";
  if (/categor|cpv|unspsc|work group|الفئة/.test(h)) return "category";
  if (/status|result|الحالة|النتيجة/.test(h)) return "status";
  if (/\babn\b/.test(h)) return "abn";
  if (/agency|department|procuring entity/.test(h)) return "agency";
  if (/\batm\b|approach to market/.test(h)) return "atm_id";
  if (/\bcn\b|contract (no|number|id)/.test(h)) return "contract_id";
  if (/\bstate\b|territory/.test(h)) return "state";
  return "other";
}

// Table-level record type from headers/context.
function tableRecordType(headers: string[], contextText: string): ProcurementRecordType {
  const joined = `${headers.join(" ")} ${contextText}`.toLowerCase();
  if (/winner|awarded to|الفائز/.test(joined)) return "winner";
  if (/disqualif/.test(joined)) return "disqualified";
  if (/prequalif|shortlist/.test(joined)) return "prequalified";
  if (/bidder|tenderer|bid price/.test(joined)) return "bidder";
  if (/categor|cpv|unspsc/.test(joined)) return "category";
  if (/procurement plan|forward/.test(joined)) return "procurement_plan";
  return "bidder"; // conservative default — never defaults to "winner"
}

export interface TableV3Input {
  documentId: string;
  tableId: string;
  headers: string[]; // may be multi-row — pass the resolved header row
  rows: string[][];
  contextText?: string; // surrounding text (for winner-vs-bidder disambiguation)
  resolveCompany?: (raw: string) => string | undefined; // strong-key resolver
}

/** Extract typed procurement records from a parsed table. Bidder-vs-winner is
 *  decided by the TABLE type, not guessed per row; a row is a winner only if
 *  the table is a winner/award table (or the row's status cell says so). */
export function extractProcurementRecords(input: TableV3Input): ProcurementTableRecord[] {
  const roles = input.headers.map(headerRole);
  const companyCol = roles.indexOf("company");
  const amountCol = roles.indexOf("amount");
  const lotCol = roles.indexOf("lot");
  const catCol = roles.indexOf("category");
  const statusCol = roles.indexOf("status");
  const abnCol = roles.indexOf("abn");
  const agencyCol = roles.indexOf("agency");
  const atmCol = roles.indexOf("atm_id");
  const cnCol = roles.indexOf("contract_id");
  const stateCol = roles.indexOf("state");
  const baseType = tableRecordType(input.headers, input.contextText ?? "");
  const out: ProcurementTableRecord[] = [];

  let lastCompany = ""; // continuation-row support (merged/blank company cell)
  input.rows.forEach((row, ri) => {
    const companyRaw = (companyCol >= 0 ? row[companyCol] : row[0]) ?? "";
    const effectiveCompany = companyRaw.trim() || lastCompany; // continuation row inherits
    if (companyRaw.trim()) lastCompany = companyRaw.trim();
    if (!effectiveCompany) return;

    // Row-level status can upgrade a bidder row to winner ONLY if it explicitly says so.
    const statusText = statusCol >= 0 ? (row[statusCol] ?? "") : "";
    let recordType = baseType;
    if (/\bwinner|awarded\b/i.test(statusText)) recordType = "winner";
    else if (/disqualif/i.test(statusText)) recordType = "disqualified";
    else if (baseType === "winner" && !/\bwinner|awarded\b/i.test(statusText) && statusCol >= 0) recordType = "bidder"; // don't over-claim

    const evidence: TableCellEvidence[] = [];
    if (companyCol >= 0) evidence.push({ row: ri, col: companyCol, text: companyRaw, header: input.headers[companyCol] });
    let amount: number | undefined;
    let currency: string | undefined;
    if (amountCol >= 0 && row[amountCol]) {
      const amt = row[amountCol]!.match(AMOUNT_RE);
      // Only take an amount from the AMOUNT column — never from adjacent unrelated cells.
      if (amt) { amount = Number(amt[1]!.replace(/,/g, "")); currency = row[amountCol]!.match(CURRENCY_RE)?.[1] ?? input.contextText?.match(CURRENCY_RE)?.[1]; evidence.push({ row: ri, col: amountCol, text: row[amountCol]!, header: input.headers[amountCol] }); }
    }
    const categoryCode = catCol >= 0 ? row[catCol]?.match(CPV)?.[0] : undefined;
    // D5: AU columns — captured only from their own explicitly-headed columns.
    const abnRaw = abnCol >= 0 ? row[abnCol]?.match(ABN_VALUE)?.[1] : undefined;
    const abn = abnRaw ? abnRaw.replace(/\D/g, "") : undefined;
    const isArabic = ARABIC.test(effectiveCompany);

    out.push({
      documentId: input.documentId,
      tableId: input.tableId,
      rowIndex: ri,
      recordType,
      companyRaw: effectiveCompany,
      companyResolvedId: input.resolveCompany?.(effectiveCompany),
      companyArabic: isArabic ? effectiveCompany : undefined,
      lot: lotCol >= 0 ? row[lotCol] : undefined,
      categoryCode,
      amount,
      currency,
      abn,
      agency: agencyCol >= 0 ? row[agencyCol]?.trim() || undefined : undefined,
      atmId: atmCol >= 0 ? row[atmCol]?.trim() || undefined : undefined,
      contractId: cnCol >= 0 ? row[cnCol]?.trim() || undefined : undefined,
      state: stateCol >= 0 ? row[stateCol]?.trim() || undefined : undefined,
      status: statusText || undefined,
      evidence,
      confidence: recordType === "winner" ? 0.8 : 0.65,
      // Ambiguous identity (short/all-caps/branch-like) → review.
      reviewRequired: !input.resolveCompany?.(effectiveCompany) && (effectiveCompany.length < 6 || /\b(branch|division|group)\b/i.test(effectiveCompany)),
    });
  });
  return out;
}
