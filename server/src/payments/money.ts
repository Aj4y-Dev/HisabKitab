/**
 * Every amount comparison against a gateway must happen in integer
 * paisa — never compare floats, and never compare a rupee string from
 * one side against a rupee number on the other. Payment.amount is
 * always stored as NPR rupees (decimal(12,2)); each gateway's own wire
 * format is converted explicitly at the boundary:
 *  - Khalti speaks paisa natively (amount, total_amount fields).
 *  - eSewa speaks rupees (as a string, inconsistently formatted —
 *    "2499", "2499.0", "2499.00" have all been observed), so its
 *    response is parsed to a number and converted to paisa before
 *    comparison, same as our own side.
 */
export function rupeesToPaisa(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paisaToRupees(paisa: number): number {
  return paisa / 100;
}

/** Parses a gateway-supplied amount (string or number, rupees) into integer paisa, or null if unparseable. */
export function parseRupeesToPaisa(value: unknown): number | null {
  const n = typeof value === 'string' ? Number.parseFloat(value) : value;
  if (typeof n !== 'number' || Number.isNaN(n)) {
    return null;
  }
  return rupeesToPaisa(n);
}
