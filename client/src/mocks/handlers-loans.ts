/**
 * Family loans — matches the real generated `loans.ts` client exactly
 * (create/list/one/update/remove + the real `.../loans/:id/payments`
 * action). RecordLoanPaymentDto only declares `amount`; date/method are
 * accepted as an optional superset on the same route (docs/backend-gaps.md
 * gap, new) since the detail page's "record payment" dialog needs them
 * for its payment-history list and to create the matching expense.
 *
 * A payment also creates a FamilyExpense (category "Household", payer =
 * whoever the dialog names) so "bill/loan payments create expenses"
 * holds, and reduces `remaining`, clamped to 0 and flipping `status` to
 * CLOSED when the loan is paid off — a subtle, not celebratory-looking,
 * terminal state per the spec.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Loan } from "@/api/generated/models/loan";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import { getFamilyDataset, nextFamilyMockId, type FamilyDataset } from "./family-dataset";
import { getFamilyViewer, visibleLoans } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  amount: number;
  date: string;
  method: FamilyExpense["paymentMethod"];
}

// Keyed by loanId — not part of FamilyDataset's persisted shape since no
// page needs it to survive a reload independent of the loan's own
// `remaining` figure; the detail page re-derives "payment history" from
// this per-session map, acceptable for a mock.
const paymentsByLoan = new Map<string, LoanPayment[]>();

export function loansHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/loans`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("loans-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(scenario === "empty" ? [] : visibleLoans(dataset.loans, viewer));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/loans/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("loan-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const loan = dataset.loans.find((l) => l.id === params.id);
      if (!loan) return HttpResponse.json({ statusCode: 404, message: "Loan not found" }, { status: 404 });
      return HttpResponse.json({ ...loan, payments: paymentsByLoan.get(loan.id) ?? [] });
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/loans`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ principal: "Enter a principal amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<Loan>;
      if (!body.type?.trim()) return validationError({ type: "Choose a loan type." });
      if (!body.principal || body.principal <= 0) return validationError({ principal: "Enter a principal amount greater than 0." });
      if (body.interestRate != null && (body.interestRate < 0 || body.interestRate > 50)) {
        return validationError({ interestRate: "Interest rate must be between 0 and 50%." });
      }
      if (body.emiAmount != null && body.emiAmount <= 0) return validationError({ emiAmount: "EMI must be greater than 0." });

      const loan: Loan = {
        id: nextFamilyMockId("floan"),
        familyId: String(params.familyId),
        memberId: body.memberId ?? null,
        type: body.type,
        lender: body.lender ?? "",
        principal: round2(body.principal),
        interestRate: body.interestRate ?? null,
        emiAmount: body.emiAmount ?? null,
        remaining: round2(body.principal),
        dueDate: body.dueDate ? new Date(body.dueDate).toISOString() : null,
        status: "ACTIVE",
      };
      dataset.loans.push(loan);
      return HttpResponse.json(loan, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/loans/:id/payments`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a payment amount greater than 0." });
      const dataset: FamilyDataset = getFamilyDataset(String(params.familyId));
      const loan = dataset.loans.find((l) => l.id === params.id);
      if (!loan) return HttpResponse.json({ statusCode: 404, message: "Loan not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { amount?: number; date?: string; method?: FamilyExpense["paymentMethod"]; paidBy?: string };
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter a payment amount greater than 0." });

      const amount = round2(body.amount);
      const date = body.date ? new Date(body.date).toISOString() : new Date().toISOString();
      const payment: LoanPayment = { id: nextFamilyMockId("floanpay"), loanId: loan.id, amount, date, method: body.method ?? "CASH" };
      const existing = paymentsByLoan.get(loan.id) ?? [];
      existing.unshift(payment);
      paymentsByLoan.set(loan.id, existing);

      loan.remaining = Math.max(0, round2(loan.remaining - amount));
      if (loan.remaining === 0) loan.status = "CLOSED";
      if (loan.status === "ACTIVE" && loan.dueDate) {
        const next = new Date(loan.dueDate);
        next.setMonth(next.getMonth() + 1);
        loan.dueDate = next.toISOString();
      }

      const expense: FamilyExpense = {
        id: nextFamilyMockId("fexp"),
        familyId: String(params.familyId),
        memberId: body.paidBy ?? loan.memberId,
        amount,
        category: "Household",
        date,
        paymentMethod: payment.method,
        isShared: true,
        sharedWith: null,
        attachmentUrl: "",
        notes: `${loan.lender || loan.type} loan payment`,
      };
      dataset.expenses.unshift(expense);

      return HttpResponse.json({ ...loan, payments: paymentsByLoan.get(loan.id) ?? [] });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/loans/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ principal: "Enter a valid principal amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const loan = dataset.loans.find((l) => l.id === params.id);
      if (!loan) return HttpResponse.json({ statusCode: 404, message: "Loan not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Loan>;
      if (body.interestRate != null && (body.interestRate < 0 || body.interestRate > 50)) {
        return validationError({ interestRate: "Interest rate must be between 0 and 50%." });
      }
      Object.assign(loan, body);
      return HttpResponse.json(loan);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/loans/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.loans.findIndex((l) => l.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Loan not found" }, { status: 404 });
      const [removed] = dataset.loans.splice(idx, 1);
      paymentsByLoan.delete(removed.id);
      return HttpResponse.json({ message: "Loan deleted." });
    }),
  ];
}
