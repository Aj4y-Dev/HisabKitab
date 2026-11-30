import { paisaToRupees, parseRupeesToPaisa, rupeesToPaisa } from './money';

describe('money', () => {
  describe('rupeesToPaisa', () => {
    it('converts whole rupees', () => {
      expect(rupeesToPaisa(2499)).toBe(249900);
    });

    it('converts fractional rupees', () => {
      expect(rupeesToPaisa(999.5)).toBe(99950);
    });

    it('rounds away floating-point drift', () => {
      // 0.1 + 0.2 === 0.30000000000000004 in IEEE754 — the conversion
      // must not leak that drift into the integer result.
      expect(rupeesToPaisa(0.1 + 0.2)).toBe(30);
    });

    it('handles zero', () => {
      expect(rupeesToPaisa(0)).toBe(0);
    });
  });

  describe('paisaToRupees', () => {
    it('converts back to rupees', () => {
      expect(paisaToRupees(249900)).toBe(2499);
    });

    it('round-trips through rupeesToPaisa', () => {
      expect(paisaToRupees(rupeesToPaisa(24999.99))).toBeCloseTo(24999.99, 2);
    });
  });

  describe('parseRupeesToPaisa', () => {
    it('parses an inconsistently-formatted eSewa amount string', () => {
      expect(parseRupeesToPaisa('2499')).toBe(249900);
      expect(parseRupeesToPaisa('2499.0')).toBe(249900);
      expect(parseRupeesToPaisa('2499.00')).toBe(249900);
    });

    it('parses a plain number', () => {
      expect(parseRupeesToPaisa(2499)).toBe(249900);
    });

    it('returns null for unparseable input', () => {
      expect(parseRupeesToPaisa('not-a-number')).toBeNull();
      expect(parseRupeesToPaisa(undefined)).toBeNull();
      expect(parseRupeesToPaisa(null)).toBeNull();
    });
  });
});
