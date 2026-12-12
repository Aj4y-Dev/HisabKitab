/**
 * Realistic 6-month dataset for the demo family (fam-1): "Shrestha Pariwar",
 * a Kathmandu household — father + mother (admins), grandmother (adult),
 * son 16 + daughter 10 (children). Mirrors business-seed.ts's conventions
 * (deterministic ids, pure data generation, no MSW here).
 *
 * Every other family (created fresh) starts empty — this is what makes
 * fam-1 the "populated" demo workspace, same as biz-1 for businesses.
 */
import type { FamilyMember } from "@/api/generated/models/familyMember";
import type { FamilyIncome } from "@/api/generated/models/familyIncome";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import type { Budget } from "@/api/generated/models/budget";
import type { Bill } from "@/api/generated/models/bill";
import type { Loan } from "@/api/generated/models/loan";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";
import type { GoalContribution } from "@/api/generated/models/goalContribution";
import type { Allowance } from "@/api/generated/models/allowance";
import { EXPENSE_PAYMENT_METHODS } from "@/features/family/constants";

export const FAMILY_ID = "fam-1";

let seq = 1;
const id = (prefix: string) => `${prefix}-${seq++}`;

export const FAMILY_MEMBER_IDS = {
  father: "fmem-1",
  mother: "fmem-2",
  grandmother: "fmem-3",
  son: "fmem-4",
  daughter: "fmem-5",
} as const;

function monthsAgoIso(months: number, day?: number): string {
  const d = new Date();
  if (day) d.setDate(day);
  d.setMonth(d.getMonth() - months);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export function buildFamilyMembers(): FamilyMember[] {
  return [
    {
      id: FAMILY_MEMBER_IDS.father,
      family_id: FAMILY_ID,
      account_id: "user-1", // the logged-in mock user — "mock the current user as admin by default"
      name: "Ramesh Shrestha",
      relationship: "father",
      email: "ramesh@example.com",
      phone: "+977-9801234567",
      dob: "1980-04-12",
      occupation: "Bank Officer",
      monthly_income: 62000,
      role: "admin",
      status: "active",
      joined_at: monthsAgoIso(24),
    },
    {
      id: FAMILY_MEMBER_IDS.mother,
      family_id: FAMILY_ID,
      account_id: "acct-sita-shrestha",
      name: "Sita Shrestha",
      relationship: "mother",
      email: "sita@example.com",
      phone: "+977-9812345678",
      dob: "1983-08-22",
      occupation: "Boutique Owner",
      monthly_income: 28000,
      role: "admin",
      status: "active",
      joined_at: monthsAgoIso(24),
    },
    {
      id: FAMILY_MEMBER_IDS.grandmother,
      family_id: FAMILY_ID,
      account_id: "",
      name: "Kamala Shrestha",
      relationship: "grandmother",
      email: "",
      phone: "+977-9823456789",
      dob: "1955-01-15",
      occupation: "Retired",
      monthly_income: 8000,
      role: "adult",
      status: "active",
      joined_at: monthsAgoIso(24),
    },
    {
      id: FAMILY_MEMBER_IDS.son,
      family_id: FAMILY_ID,
      account_id: "acct-bibek-shrestha",
      name: "Bibek Shrestha",
      relationship: "son",
      email: "",
      phone: "",
      dob: bsBirthYearAgo(16),
      occupation: "Student",
      monthly_income: 0,
      role: "child",
      status: "active",
      joined_at: monthsAgoIso(24),
    },
    {
      id: FAMILY_MEMBER_IDS.daughter,
      family_id: FAMILY_ID,
      account_id: "",
      name: "Asmita Shrestha",
      relationship: "daughter",
      email: "",
      phone: "",
      dob: bsBirthYearAgo(10),
      occupation: "Student",
      monthly_income: 0,
      role: "child",
      status: "active",
      joined_at: monthsAgoIso(24),
    },
  ];
}

function bsBirthYearAgo(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Income — father's salary + mother's business income every month, the
// grandmother's small pension most months, and an occasional remittance
// from a brother abroad (recorded against the mother, who manages it).
// ---------------------------------------------------------------------------

export function buildFamilyIncomes(): FamilyIncome[] {
  const incomes: FamilyIncome[] = [];
  for (let m = 5; m >= 0; m--) {
    const day = 1 + Math.floor(Math.random() * 3);
    incomes.push({
      id: id("finc"),
      familyId: FAMILY_ID,
      memberId: FAMILY_MEMBER_IDS.father,
      source: "Nepal Bank Ltd.",
      category: "Salary",
      amount: round2(62000 + (Math.random() * 2000 - 1000)),
      date: monthsAgoIso(m, day),
      notes: "Monthly salary",
    });
    incomes.push({
      id: id("finc"),
      familyId: FAMILY_ID,
      memberId: FAMILY_MEMBER_IDS.mother,
      source: "Boutique sales",
      category: "Business income",
      amount: round2(20000 + Math.random() * 16000),
      date: monthsAgoIso(m, day + 2),
      notes: "",
    });
    if (Math.random() < 0.7) {
      incomes.push({
        id: id("finc"),
        familyId: FAMILY_ID,
        memberId: FAMILY_MEMBER_IDS.grandmother,
        source: "Government pension",
        category: "Pension",
        amount: 8000,
        date: monthsAgoIso(m, 5),
        notes: "",
      });
    }
    if (m % 2 === 0) {
      incomes.push({
        id: id("finc"),
        familyId: FAMILY_ID,
        memberId: FAMILY_MEMBER_IDS.mother,
        source: "Brother (Qatar)",
        category: "Remittance",
        amount: round2(15000 + Math.random() * 10000),
        date: monthsAgoIso(m, 10),
        notes: "Remittance from brother working abroad",
      });
    }
  }
  incomes.sort((a, b) => b.date.localeCompare(a.date));
  return incomes;
}

// ---------------------------------------------------------------------------
// Expenses — recurring bills (kept consistent with buildFamilyBills below),
// groceries/transport/etc. scattered through each month, and a Dashain/Tihar
// spike in Asoj/Kartik (BS) — roughly the last ~45-75 days of the 6-month
// window landing there most years, approximated here as months 1-2 back.
// ---------------------------------------------------------------------------

function randomMember(includeKids = false): string {
  const pool = includeKids
    ? Object.values(FAMILY_MEMBER_IDS)
    : [FAMILY_MEMBER_IDS.father, FAMILY_MEMBER_IDS.mother, FAMILY_MEMBER_IDS.grandmother];
  return pick(pool);
}

export function buildFamilyExpenses(): FamilyExpense[] {
  const expenses: FamilyExpense[] = [];

  for (let m = 5; m >= 0; m--) {
    const isDashainMonth = m === 1 || m === 2; // ~Asoj/Kartik equivalent in this rolling window

    // Fixed monthly costs (paired 1:1 with buildFamilyBills' paid history).
    expenses.push(mkExpense("Rent", 18000, monthsAgoIso(m, 2), FAMILY_MEMBER_IDS.father, "BANK_TRANSFER", true));
    expenses.push(mkExpense("Electricity (NEA)", round2(1800 + Math.random() * 1400), monthsAgoIso(m, 6), FAMILY_MEMBER_IDS.father, "ESEWA", true));
    expenses.push(mkExpense("Water (Khanepani)", round2(300 + Math.random() * 200), monthsAgoIso(m, 7), FAMILY_MEMBER_IDS.mother, "CASH", true));
    expenses.push(mkExpense("Internet/Mobile", 1990, monthsAgoIso(m, 8), FAMILY_MEMBER_IDS.father, "KHALTI", true));

    // School fees every ~3 months (a "term").
    if (m % 3 === 0) {
      expenses.push(mkExpense("School/College fees", round2(12000 + Math.random() * 4000), monthsAgoIso(m, 10), FAMILY_MEMBER_IDS.mother, "BANK_TRANSFER", false));
    }

    // Groceries — frequent, several times a month.
    const groceryCount = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < groceryCount; i++) {
      expenses.push(
        mkExpense(
          "Groceries",
          round2(800 + Math.random() * 2200),
          monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)),
          randomMember(),
          pick(EXPENSE_PAYMENT_METHODS),
          false,
        ),
      );
    }

    // Transport, dining out, household — scattered.
    for (let i = 0; i < 4; i++) {
      expenses.push(mkExpense("Fuel/Transport", round2(400 + Math.random() * 1500), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(), pick(EXPENSE_PAYMENT_METHODS), false));
    }
    for (let i = 0; i < 3; i++) {
      expenses.push(mkExpense("Dining out", round2(600 + Math.random() * 1800), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(true), pick(EXPENSE_PAYMENT_METHODS), Math.random() < 0.4));
    }
    for (let i = 0; i < 2; i++) {
      expenses.push(mkExpense("Household", round2(500 + Math.random() * 2500), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(), pick(EXPENSE_PAYMENT_METHODS), false));
    }
    if (Math.random() < 0.5) {
      expenses.push(mkExpense("Medical", round2(500 + Math.random() * 3500), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(true), pick(EXPENSE_PAYMENT_METHODS), false));
    }
    if (Math.random() < 0.3) {
      expenses.push(mkExpense("Clothing", round2(1500 + Math.random() * 4000), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(), pick(EXPENSE_PAYMENT_METHODS), false));
    }
    if (Math.random() < 0.25) {
      expenses.push(mkExpense("Gifts and donations", round2(500 + Math.random() * 2000), monthsAgoIso(m, 1 + Math.floor(Math.random() * 27)), randomMember(), pick(EXPENSE_PAYMENT_METHODS), false));
    }

    // Dashain/Tihar spike.
    if (isDashainMonth) {
      expenses.push(mkExpense("Festivals", round2(8000 + Math.random() * 12000), monthsAgoIso(m, 12), FAMILY_MEMBER_IDS.father, "CASH", true));
      expenses.push(mkExpense("Festivals", round2(3000 + Math.random() * 6000), monthsAgoIso(m, 18), FAMILY_MEMBER_IDS.mother, "ESEWA", true));
      expenses.push(mkExpense("Clothing", round2(4000 + Math.random() * 6000), monthsAgoIso(m, 14), FAMILY_MEMBER_IDS.mother, "CARD", true));
    }

    // Insurance — once a year; land it in month index 4 of this 6-month window.
    if (m === 4) {
      expenses.push(mkExpense("Insurance", 9500, monthsAgoIso(m, 15), FAMILY_MEMBER_IDS.father, "BANK_TRANSFER", false));
    }
  }

  expenses.sort((a, b) => b.date.localeCompare(a.date));
  return expenses;
}

function mkExpense(
  category: string,
  amount: number,
  date: string,
  memberId: string,
  paymentMethod: (typeof EXPENSE_PAYMENT_METHODS)[number],
  isShared: boolean,
): FamilyExpense {
  return {
    id: id("fexp"),
    familyId: FAMILY_ID,
    memberId,
    amount,
    category,
    date,
    paymentMethod,
    isShared,
    sharedWith: isShared ? [FAMILY_MEMBER_IDS.father, FAMILY_MEMBER_IDS.mother] : null,
    attachmentUrl: "",
    notes: "",
  };
}

// ---------------------------------------------------------------------------
// Budgets — 6, a mix of periods, some deliberately tight so a few read as
// over/near their limit once actual expenses (above) are summed against them.
// ---------------------------------------------------------------------------

export function buildFamilyBudgets(): Budget[] {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  return [
    { id: id("fbud"), familyId: FAMILY_ID, memberId: null, category: "Groceries", limitAmount: 12000, period: "MONTHLY", startDate: monthStart.toISOString(), endDate: null },
    { id: id("fbud"), familyId: FAMILY_ID, memberId: null, category: "Dining out", limitAmount: 3000, period: "MONTHLY", startDate: monthStart.toISOString(), endDate: null },
    { id: id("fbud"), familyId: FAMILY_ID, memberId: null, category: "Fuel/Transport", limitAmount: 5000, period: "MONTHLY", startDate: monthStart.toISOString(), endDate: null },
    { id: id("fbud"), familyId: FAMILY_ID, memberId: null, category: "Festivals", limitAmount: 20000, period: "YEARLY", startDate: new Date(new Date().getFullYear(), 0, 1).toISOString(), endDate: null },
    { id: id("fbud"), familyId: FAMILY_ID, memberId: null, category: "Household", limitAmount: 4000, period: "MONTHLY", startDate: monthStart.toISOString(), endDate: null },
    { id: id("fbud"), familyId: FAMILY_ID, memberId: FAMILY_MEMBER_IDS.mother, category: "Clothing", limitAmount: 3000, period: "MONTHLY", startDate: monthStart.toISOString(), endDate: null },
  ];
}

// ---------------------------------------------------------------------------
// Bills — recurring household bills, with enough history that Upcoming/
// Overdue/Paid all have real rows.
// ---------------------------------------------------------------------------

export function buildFamilyBills(): Bill[] {
  const bills: Bill[] = [];
  const now = new Date();

  function dueOn(daysFromNow: number): string {
    const d = new Date(now);
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }

  // Upcoming (next 7-20 days).
  bills.push(mkBill("NEA Electricity", 2650, "MONTHLY", dueOn(3), null, "PENDING"));
  bills.push(mkBill("Internet", 1990, "MONTHLY", dueOn(5), null, "PENDING"));
  bills.push(mkBill("Khanepani (Water)", 420, "MONTHLY", dueOn(12), null, "PENDING"));
  bills.push(mkBill("Rent", 18000, "MONTHLY", dueOn(18), null, "PENDING"));

  // Overdue.
  bills.push(mkBill("School fees", 14500, "QUARTERLY", dueOn(-4), null, "OVERDUE"));
  bills.push(mkBill("Insurance premium", 9500, "YEARLY", dueOn(-10), null, "OVERDUE"));

  // Paid history, last few months.
  for (let m = 1; m <= 5; m++) {
    bills.push(mkBill("NEA Electricity", round2(1800 + Math.random() * 1400), "MONTHLY", monthsAgoIso(m, 6), FAMILY_MEMBER_IDS.father, "PAID"));
    bills.push(mkBill("Internet", 1990, "MONTHLY", monthsAgoIso(m, 8), FAMILY_MEMBER_IDS.father, "PAID"));
    bills.push(mkBill("Khanepani (Water)", round2(300 + Math.random() * 200), "MONTHLY", monthsAgoIso(m, 7), FAMILY_MEMBER_IDS.mother, "PAID"));
    bills.push(mkBill("Rent", 18000, "MONTHLY", monthsAgoIso(m, 2), FAMILY_MEMBER_IDS.father, "PAID"));
  }

  return bills;
}

function mkBill(
  name: string,
  amount: number,
  frequency: Bill["frequency"],
  dueDate: string,
  paidBy: string | null,
  status: Bill["status"],
): Bill {
  return {
    id: id("fbill"),
    familyId: FAMILY_ID,
    name,
    amount,
    frequency,
    dueDate,
    paidBy,
    status,
    nextDue: status === "PAID" && frequency !== "ONE_TIME" ? nextDueAfter(dueDate, frequency) : null,
  };
}

function nextDueAfter(dueDateIso: string, frequency: Bill["frequency"]): string {
  const d = new Date(dueDateIso);
  if (frequency === "WEEKLY") d.setDate(d.getDate() + 7);
  else if (frequency === "MONTHLY") d.setMonth(d.getMonth() + 1);
  else if (frequency === "QUARTERLY") d.setMonth(d.getMonth() + 3);
  else if (frequency === "YEARLY") d.setFullYear(d.getFullYear() + 1);
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Loans — a bank home loan and a cooperative (sahakari) loan, both active
// with a plausible amortization-ish remaining balance.
// ---------------------------------------------------------------------------

export function buildFamilyLoans(): Loan[] {
  return [
    {
      id: id("floan"),
      familyId: FAMILY_ID,
      memberId: FAMILY_MEMBER_IDS.father,
      type: "Bank loan",
      lender: "Nepal Bank Ltd. — Home Loan",
      principal: 3500000,
      interestRate: 9.5,
      emiAmount: 32500,
      remaining: 3100000,
      dueDate: nextMonthDay(5),
      status: "ACTIVE",
    },
    {
      id: id("floan"),
      familyId: FAMILY_ID,
      memberId: FAMILY_MEMBER_IDS.mother,
      type: "Cooperative (Sahakari)",
      lender: "Samriddhi Sahakari Sanstha",
      principal: 300000,
      interestRate: 13,
      emiAmount: 9800,
      remaining: 184000,
      dueDate: nextMonthDay(10),
      status: "ACTIVE",
    },
  ];
}

function nextMonthDay(day: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  d.setDate(day);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Savings goals — mostly shared family goals, plus one goal owned by the
// son (demonstrates a child-owned goal, visible to that child).
// ---------------------------------------------------------------------------

function buildContributions(goalId: string, entries: { memberId: string; amount: number; monthsAgo: number }[]): GoalContribution[] {
  return entries.map((e) => ({
    id: id("fcontrib"),
    goalId,
    memberId: e.memberId,
    amount: e.amount,
    date: monthsAgoIso(e.monthsAgo, 15),
  }));
}

export function buildFamilySavingsGoals(): SavingsGoal[] {
  const emergencyId = id("fgoal");
  const dashainId = id("fgoal");
  const landId = id("fgoal");
  const bikeId = id("fgoal");

  const emergencyContrib = buildContributions(emergencyId, [
    { memberId: FAMILY_MEMBER_IDS.father, amount: 15000, monthsAgo: 5 },
    { memberId: FAMILY_MEMBER_IDS.father, amount: 15000, monthsAgo: 3 },
    { memberId: FAMILY_MEMBER_IDS.mother, amount: 10000, monthsAgo: 1 },
  ]);
  const dashainContrib = buildContributions(dashainId, [
    { memberId: FAMILY_MEMBER_IDS.mother, amount: 5000, monthsAgo: 4 },
    { memberId: FAMILY_MEMBER_IDS.father, amount: 5000, monthsAgo: 2 },
  ]);
  const landContrib = buildContributions(landId, [
    { memberId: FAMILY_MEMBER_IDS.father, amount: 50000, monthsAgo: 5 },
    { memberId: FAMILY_MEMBER_IDS.father, amount: 50000, monthsAgo: 2 },
  ]);
  const bikeContrib = buildContributions(bikeId, [
    { memberId: FAMILY_MEMBER_IDS.son, amount: 500, monthsAgo: 3 },
    { memberId: FAMILY_MEMBER_IDS.son, amount: 800, monthsAgo: 1 },
  ]);

  return [
    {
      id: emergencyId,
      familyId: FAMILY_ID,
      name: "Emergency Fund",
      type: "Emergency fund",
      ownerId: null,
      targetAmount: 150000,
      currentBalance: emergencyContrib.reduce((s, c) => s + c.amount, 0),
      expectedDate: monthsFromNowIso(8),
      status: "ACTIVE",
      contributions: emergencyContrib,
    },
    {
      id: dashainId,
      familyId: FAMILY_ID,
      name: "Dashain/Tihar Fund",
      type: "Dashain/Tihar",
      ownerId: null,
      targetAmount: 30000,
      currentBalance: dashainContrib.reduce((s, c) => s + c.amount, 0),
      expectedDate: monthsFromNowIso(3),
      status: "ACTIVE",
      contributions: dashainContrib,
    },
    {
      id: landId,
      familyId: FAMILY_ID,
      name: "Land Fund",
      type: "House/Land",
      ownerId: null,
      targetAmount: 1000000,
      currentBalance: landContrib.reduce((s, c) => s + c.amount, 0),
      expectedDate: monthsFromNowIso(36),
      status: "ACTIVE",
      contributions: landContrib,
    },
    {
      id: bikeId,
      familyId: FAMILY_ID,
      name: "New Bicycle",
      type: "Other",
      ownerId: FAMILY_MEMBER_IDS.son,
      targetAmount: 8000,
      currentBalance: bikeContrib.reduce((s, c) => s + c.amount, 0),
      expectedDate: monthsFromNowIso(4),
      status: "ACTIVE",
      contributions: bikeContrib,
    },
  ];
}

function monthsFromNowIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Allowances — both children, weekly/monthly mix.
// ---------------------------------------------------------------------------

export function buildFamilyAllowances(): Allowance[] {
  return [
    {
      id: id("fallow"),
      familyId: FAMILY_ID,
      childId: FAMILY_MEMBER_IDS.son,
      parentId: FAMILY_MEMBER_IDS.father,
      amount: 1500,
      period: "MONTHLY",
      spendingLimit: 2000,
      startDate: monthsAgoIso(6),
    },
    {
      id: id("fallow"),
      familyId: FAMILY_ID,
      childId: FAMILY_MEMBER_IDS.daughter,
      parentId: FAMILY_MEMBER_IDS.mother,
      amount: 300,
      period: "WEEKLY",
      spendingLimit: null,
      startDate: monthsAgoIso(6),
    },
  ];
}
