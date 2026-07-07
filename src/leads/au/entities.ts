// Australian entity keys (Phase C1/C2 — ABN/ACN typed strong keys; see
// docs/AUSTRALIAN_ENTITY_AND_CAPABILITY_AUDIT.md).
//
// ABN: 11 digits, ATO modulus-89 check (subtract 1 from the first digit,
// weighted sum divisible by 89). ACN: 9 digits, ASIC complement-of-modulus-10
// check. A syntactically valid number is NOT proof of registration — validity
// gates whether the value may be used as a strong key at all; registration
// remains an evidence question (ABR/ASIC source needed for that claim).

export const ABN_WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19] as const;
export const ACN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

/** Digits-only normalisation ("51 824 753 556" → "51824753556"). */
export function normaliseAbn(value: string): string {
  return value.replace(/\D/g, "");
}

export function normaliseAcn(value: string): string {
  return value.replace(/\D/g, "");
}

/** ATO ABN check-digit validation (modulus 89). */
export function isValidAbn(value: string): boolean {
  const digits = normaliseAbn(value);
  if (!/^\d{11}$/.test(digits)) return false;
  const nums = digits.split("").map(Number);
  nums[0] = nums[0]! - 1;
  const sum = nums.reduce((acc, d, i) => acc + d * ABN_WEIGHTS[i]!, 0);
  return sum % 89 === 0;
}

/** ASIC ACN check-digit validation (complement of modulus 10). */
export function isValidAcn(value: string): boolean {
  const digits = normaliseAcn(value);
  if (!/^\d{9}$/.test(digits)) return false;
  const nums = digits.split("").map(Number);
  const sum = nums.slice(0, 8).reduce((acc, d, i) => acc + d * ACN_WEIGHTS[i]!, 0);
  const complement = (10 - (sum % 10)) % 10;
  return complement === nums[8];
}

export interface AbnKeyResult {
  ok: boolean;
  normalised?: string;
  reason?: string;
}

/** Gate an extracted ABN before it may become a strong key. Invalid values are
 *  refused with the reason — never silently dropped, never guessed. */
export function abnStrongKey(value: string | undefined): AbnKeyResult {
  if (!value) return { ok: false, reason: "no value" };
  const normalised = normaliseAbn(value);
  if (!/^\d{11}$/.test(normalised)) return { ok: false, reason: `not 11 digits (${normalised.length})` };
  if (!isValidAbn(normalised)) return { ok: false, reason: "ABN check-digit failed (modulus 89)" };
  return { ok: true, normalised };
}

export function acnStrongKey(value: string | undefined): AbnKeyResult {
  if (!value) return { ok: false, reason: "no value" };
  const normalised = normaliseAcn(value);
  if (!/^\d{9}$/.test(normalised)) return { ok: false, reason: `not 9 digits (${normalised.length})` };
  if (!isValidAcn(normalised)) return { ok: false, reason: "ACN check-digit failed" };
  return { ok: true, normalised };
}

/** Australian entity-distinction vocabulary (Phase C3). These are DISTINCT
 *  concepts that must never be collapsed; a name alone never merges any pair
 *  of them (the shared resolver already enforces name-alone-never-merges). */
export type AuEntityDistinction =
  | "legal_entity"
  | "trading_name"
  | "registered_business_name"
  | "parent_company"
  | "australian_subsidiary"
  | "joint_venture"
  | "consortium_member"
  | "alliance_member"
  | "business_unit"
  | "brand"
  | "trust"
  | "government_business_enterprise";
