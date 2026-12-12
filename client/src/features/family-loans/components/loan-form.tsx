"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/money-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { LOAN_TYPES } from "@/features/family/constants";
import type { FamilyLoanInput } from "@/features/family-loans/hooks";
import type { Loan } from "@/api/generated/models/loan";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  memberId: z.string(),
  type: z.string().min(1, "Choose a loan type."),
  lender: z.string().trim(),
  principal: z.number().positive("Enter a principal amount greater than 0."),
  interestRate: z.number().min(0, "Must be 0-50%.").max(50, "Must be 0-50%."),
  emiAmount: z.number().min(0, "EMI must be 0 or more."),
  dueDate: z.string(),
});

type FormValues = z.infer<typeof schema>;

export default function LoanForm({
  members,
  loan,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  members: FamilyMember[];
  loan?: Loan;
  onSubmit: (values: FamilyLoanInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      memberId: loan?.memberId ?? members[0]?.id ?? "",
      type: loan?.type || LOAN_TYPES[0],
      lender: loan?.lender ?? "",
      principal: loan?.principal ?? 0,
      interestRate: loan?.interestRate ?? 0,
      emiAmount: loan?.emiAmount ?? 0,
      dueDate: loan?.dueDate ? loan.dueDate.slice(0, 10) : "",
    },
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        memberId: values.memberId || null,
        type: values.type,
        lender: values.lender,
        principal: values.principal,
        interestRate: values.interestRate,
        emiAmount: values.emiAmount || null,
        dueDate: values.dueDate || null,
      });
    } catch (err) {
      const fields = getErrorFields(err);
      if (fields) {
        for (const [name, message] of Object.entries(fields)) form.setError(name as keyof FormValues, { type: "server", message });
      } else {
        toast({ title: getErrorMessage(err), variant: "error" });
      }
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Type</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {LOAN_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="lender"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Lender</FormLabel>
                <FormControl><Input {...field} placeholder="e.g. Nepal Bank Ltd." /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="memberId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Borrower</FormLabel>
              <FormControl>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={field.name} className="w-full"><SelectValue placeholder="Select a member" /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="principal"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Principal</FormLabel>
                <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="interestRate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Interest rate (%)</FormLabel>
                <FormControl>
                  <Input type="number" step="0.1" value={field.value} onChange={(e) => field.onChange(Number(e.target.value) || 0)} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="emiAmount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>EMI</FormLabel>
                <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="dueDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Next due date</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>{loan ? "Save changes" : "Add loan"}</Button>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Form>
  );
}
