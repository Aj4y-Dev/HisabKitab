/**
 * Shared vocabulary for the family workspace — category/type/preset
 * lists used by both the mock seed (fixtures/family-seed.ts) and every
 * family page's dropdowns, so the two can't drift apart. Mirrors the
 * exact lists from the Phase 7 spec.
 */

export const INCOME_CATEGORIES = [
  "Salary",
  "Business income",
  "Remittance",
  "Rental income",
  "Agriculture",
  "Pension",
  "Interest",
  "Freelance",
  "Gift",
  "Other",
] as const;

export const EXPENSE_CATEGORIES = [
  "Groceries",
  "Rent",
  "Electricity (NEA)",
  "Water (Khanepani)",
  "Internet/Mobile",
  "Fuel/Transport",
  "School/College fees",
  "Medical",
  "Insurance",
  "Clothing",
  "Festivals",
  "Dining out",
  "Household",
  "Gifts and donations",
  "Other",
] as const;

export const EXPENSE_PAYMENT_METHODS = ["CASH", "ESEWA", "KHALTI", "BANK_TRANSFER", "CARD"] as const;

export const EXPENSE_PAYMENT_METHOD_LABELS: Record<(typeof EXPENSE_PAYMENT_METHODS)[number], string> = {
  CASH: "Cash",
  ESEWA: "eSewa",
  KHALTI: "Khalti",
  BANK_TRANSFER: "Bank transfer",
  CARD: "Card",
};

export const MEMBER_RELATIONSHIPS = [
  "father",
  "mother",
  "son",
  "daughter",
  "grandfather",
  "grandmother",
  "spouse",
  "other",
] as const;

export const MEMBER_RELATIONSHIP_LABELS: Record<(typeof MEMBER_RELATIONSHIPS)[number], string> = {
  father: "Father",
  mother: "Mother",
  son: "Son",
  daughter: "Daughter",
  grandfather: "Grandfather",
  grandmother: "Grandmother",
  spouse: "Spouse",
  other: "Other",
};

export const MEMBER_ROLES = ["admin", "adult", "child"] as const;

export const MEMBER_ROLE_LABELS: Record<(typeof MEMBER_ROLES)[number], string> = {
  admin: "Admin",
  adult: "Adult",
  child: "Child",
};

export const LOAN_TYPES = ["Bank loan", "Cooperative (Sahakari)", "Personal", "Dhukuti", "Gold loan", "Other"] as const;

export const SAVINGS_GOAL_TYPES = [
  "Emergency fund",
  "Education",
  "Dashain/Tihar",
  "House/Land",
  "Gold",
  "Vehicle",
  "Travel",
  "Wedding",
  "Other",
] as const;

export const BILL_PRESETS = [
  { name: "NEA Electricity", category: "Electricity (NEA)", amount: 2400, frequency: "MONTHLY" as const },
  { name: "Khanepani (Water)", category: "Water (Khanepani)", amount: 400, frequency: "MONTHLY" as const },
  { name: "Internet", category: "Internet/Mobile", amount: 1990, frequency: "MONTHLY" as const },
  { name: "Rent", category: "Rent", amount: 18000, frequency: "MONTHLY" as const },
  { name: "School fees", category: "School/College fees", amount: 14000, frequency: "QUARTERLY" as const },
  { name: "Insurance premium", category: "Insurance", amount: 9500, frequency: "YEARLY" as const },
] as const;
