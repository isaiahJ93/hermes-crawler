// Australian closing-date handling (D6 application — AEST/AEDT preserved).
//
// AusTender publishes closings like "2:00 pm (ACT Local Time) 21 Jul 2026".
// The timezone LABEL is preserved verbatim alongside the parse; nothing is
// converted silently and nothing is guessed — an unlabelled time stays
// unlabelled (timezone undefined), never defaulted.

export interface AuDeadline {
  raw: string;
  isoLocal?: string; // "2026-07-21T14:00" — LOCAL wall time, no offset applied
  timezone?: string; // IANA where derivable from the stated label
  timezoneLabel?: string; // the label exactly as published (AEST/AEDT/ACT Local Time)
}

const TZ_LABELS: Array<{ re: RegExp; label: string; iana: string }> = [
  { re: /\bAEDT\b/i, label: "AEDT", iana: "Australia/Sydney" },
  { re: /\bAEST\b/i, label: "AEST", iana: "Australia/Sydney" },
  { re: /\bACST\b/i, label: "ACST", iana: "Australia/Adelaide" },
  { re: /\bACDT\b/i, label: "ACDT", iana: "Australia/Adelaide" },
  { re: /\bAWST\b/i, label: "AWST", iana: "Australia/Perth" },
  { re: /\bACT local time\b/i, label: "ACT Local Time", iana: "Australia/Sydney" },
  { re: /\bcanberra time\b/i, label: "Canberra time", iana: "Australia/Sydney" },
];

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** Parse an Australian closing string. Deterministic; returns only what the
 *  text actually states. */
export function parseAuDeadline(raw: string): AuDeadline {
  const out: AuDeadline = { raw };
  const tz = TZ_LABELS.find((t) => t.re.test(raw));
  if (tz) {
    out.timezoneLabel = tz.label;
    out.timezone = tz.iana;
  }
  // "21 Jul 2026" / "21 July 2026" / AusTender's "8-Jul-2026"
  const d = raw.match(/\b(\d{1,2})[\s-](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-](\d{4})\b/i);
  // "2:00 pm" / "14:00"
  const t = raw.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i);
  if (d) {
    const day = d[1]!.padStart(2, "0");
    const month = MONTHS[d[2]!.toLowerCase().slice(0, 3)]!;
    let time = "";
    if (t) {
      let hour = Number(t[1]);
      const min = t[2]!;
      const ampm = t[3]?.toLowerCase();
      if (ampm === "pm" && hour < 12) hour += 12;
      if (ampm === "am" && hour === 12) hour = 0;
      time = `T${String(hour).padStart(2, "0")}:${min}`;
    }
    out.isoLocal = `${d[3]}-${month}-${day}${time}`;
  }
  return out;
}
