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

/** Keep only well-formed contacts; drop malformed phones (audit trail via the
 *  returned `dropped` list). Emails/other kinds pass through unchanged. */
export function validateContacts(contacts: PublicContact[]): { valid: PublicContact[]; dropped: PublicContact[] } {
  const valid: PublicContact[] = [];
  const dropped: PublicContact[] = [];
  for (const c of contacts) {
    if (c.kind === "phone" && !isPlausiblePhone(c.value)) dropped.push(c);
    else valid.push(c);
  }
  return { valid, dropped };
}
