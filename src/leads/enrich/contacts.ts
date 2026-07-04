// Move-4 QA fix — public-contact validation (auditor caught a US ZIP+4
// "34626-3065" ingested as a phone). Runs in the extension layer over the
// intel profile's contacts; never guesses, only suppresses malformed values.

import type { PublicContact } from "../../intel/types";

const DIGITS = /\d/g;
// ZIP+4 (5 digits - 4 digits) and other postal-ish shapes are NOT phones.
const ZIP_PLUS_4 = /^\s*\d{5}-\d{4}\s*$/;

function isPlausiblePhone(value: string): boolean {
  if (ZIP_PLUS_4.test(value)) return false;
  const digits = (value.match(DIGITS) ?? []).length;
  // Gulf/international phone numbers carry 7–15 digits; fewer is a fragment.
  if (digits < 7 || digits > 15) return false;
  // Reject values that are mostly non-phone punctuation/letters.
  if (/[a-z]{3,}/i.test(value.replace(/\b(ext|tel|phone|fax|mob|mobile)\b/gi, ""))) return false;
  return true;
}

// Same-number-different-format dedupe key (mirrors resolve.ts: last 8 digits).
function phoneKey(value: string): string {
  return (value.match(DIGITS) ?? []).join("").slice(-8);
}

/** Keep only well-formed contacts; drop malformed phones AND same-number
 *  formatting duplicates (auditor: "+971 2 634 4435" and "+971 2 6344435" are
 *  one number counted twice). Emails/other kinds dedupe on value. */
export function validateContacts(contacts: PublicContact[]): { valid: PublicContact[]; dropped: PublicContact[] } {
  const valid: PublicContact[] = [];
  const dropped: PublicContact[] = [];
  const seen = new Set<string>();
  for (const c of contacts) {
    if (c.kind === "phone") {
      if (!isPlausiblePhone(c.value)) { dropped.push(c); continue; }
      const key = `phone:${phoneKey(c.value)}`;
      if (seen.has(key)) { dropped.push(c); continue; }
      seen.add(key);
      valid.push(c);
    } else {
      const key = `${c.kind}:${c.value.toLowerCase().trim()}`;
      if (seen.has(key)) { dropped.push(c); continue; }
      seen.add(key);
      valid.push(c);
    }
  }
  return { valid, dropped };
}
