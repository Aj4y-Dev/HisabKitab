/**
 * Shared AD <-> BS (Bikram Sambat) conversion, backed by
 * `nepali-date-converter` — exact calendar math, not an approximation.
 * Nepali month lengths vary (29-32 days) year to year, so anything that
 * needs a BS month/fiscal-year boundary must go through this, never a
 * fixed Gregorian offset.
 */
import NepaliDate from "nepali-date-converter";

export { NepaliDate };

/** Converts a JS (AD) Date to its Bikram Sambat calendar equivalent. */
export function adToBs(date: Date): NepaliDate {
  return new NepaliDate(date);
}

/** Converts a Bikram Sambat date (year, 0-indexed month, day) to its JS (AD) Date equivalent. */
export function bsToAd(year: number, month: number, day: number): Date {
  return new NepaliDate(year, month, day).toJsDate();
}

/**
 * "2083 Shrawan 1 (2026-07-17)" — the BS date with its AD equivalent
 * alongside, for contexts (fiscal-year labels, reports) where showing only
 * one calendar would be ambiguous to a Nepali user.
 */
export function formatBsWithAd(date: Date): string {
  const bsLabel = adToBs(date).format("YYYY MMMM D");
  const adLabel = date.toISOString().slice(0, 10);
  return `${bsLabel} (${adLabel})`;
}

export interface FiscalYearRange {
  from: Date;
  to: Date;
  /** e.g. "FY 2083/84" */
  label: string;
}

/**
 * Nepal's government fiscal year containing `date`: Shrawan 1 through the
 * last day of Asar (Ashadh) the following BS year. The end date is derived
 * by converting the *next* fiscal year's start back to AD and stepping back
 * one day — exact regardless of how many days Asar has that year.
 */
export function nepaliFiscalYearRange(date: Date = new Date()): FiscalYearRange {
  const bsToday = adToBs(date);
  const bsYear = bsToday.getYear();
  const bsMonth = bsToday.getMonth(); // Baisakh=0 ... Asar=2, Shrawan=3 ... Chaitra=11

  // Baisakh/Jestha/Asar (0-2) still belong to the fiscal year that started
  // the PREVIOUS Shrawan; Shrawan onward (3-11) belongs to the current one.
  const fyStartYear = bsMonth >= 3 ? bsYear : bsYear - 1;

  const from = bsToAd(fyStartYear, 3, 1);
  const nextFyStart = bsToAd(fyStartYear + 1, 3, 1);
  const to = new Date(nextFyStart.getTime() - 24 * 60 * 60 * 1000);

  return {
    from,
    to,
    label: `FY ${fyStartYear}/${String(fyStartYear + 1).slice(-2)}`,
  };
}
