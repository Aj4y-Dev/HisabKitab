/**
 * AD -> BS (Bikram Sambat) conversion, backed by `nepali-date-converter` —
 * exact calendar math, not a fixed-offset approximation (Nepali month
 * lengths vary 29-32 days year to year). Mirrors
 * `client/src/utils/nepali-date.ts`'s `adToBs` — used here only for the
 * family dashboard aggregate's `monthLabelBs` (backend-gaps.md #29).
 */
import NepaliDate from 'nepali-date-converter';

export function adToBs(date: Date): NepaliDate {
  return new NepaliDate(date);
}
