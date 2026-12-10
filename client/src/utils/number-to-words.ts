/** Indian/Nepali numbering (ones/thousand/lakh/crore) number-to-words, for invoice "amount in words". */

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return TENS[ten] + (one ? ` ${ONES[one]}` : "");
}

function threeDigits(n: number): string {
  if (n < 100) return twoDigits(n);
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  return `${ONES[hundred]} Hundred${rest ? ` ${twoDigits(rest)}` : ""}`;
}

function numberToWords(n: number): string {
  if (n === 0) return "Zero";
  let remaining = n;
  const crore = Math.floor(remaining / 10_000_000);
  remaining %= 10_000_000;
  const lakh = Math.floor(remaining / 100_000);
  remaining %= 100_000;
  const thousand = Math.floor(remaining / 1_000);
  remaining %= 1_000;
  const rest = remaining;

  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return parts.join(" ");
}

/** "Rupees One Thousand Two Hundred Fifty Only" — the invoice-footer amount-in-words line. */
export function amountInWords(amount: number): string {
  const rupees = Math.floor(amount);
  const paisa = Math.round((amount - rupees) * 100);
  let words = `Rupees ${numberToWords(rupees)}`;
  if (paisa > 0) words += ` and ${numberToWords(paisa)} Paisa`;
  return `${words} Only`;
}
