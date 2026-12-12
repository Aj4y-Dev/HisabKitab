"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import MoneyInput from "@/components/ui/money-input";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { EXPENSE_CATEGORIES } from "@/features/family/constants";
import type { FamilyBudgetInput } from "@/features/family-budgets/hooks";
import type { Budget } from "@/api/generated/models/budget";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  category: z.string(),
  memberId: z.string(),
  limitAmount: z.number().positive("Enter a limit greater than 0."),
  period: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  startDate: z.string().min(1, "Pick a start date."),
  endDate: z.string(),
});

type FormValues = z.infer<typeof schema>;

function defaultsFor(budget?: Budget): FormValues {
  return {
    category: budget?.category || EXPENSE_CATEGORIES[0],
    memberId: budget?.memberId ?? "all",
    limitAmount: budget?.limitAmount ?? 0,
    period: budget?.period ?? "MONTHLY",
    startDate: budget ? budget.startDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
    endDate: budget?.endDate ? budget.endDate.slice(0, 10) : "",
  };
}

export default function BudgetForm({
  members,
  budget,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  members: FamilyMember[];
  budget?: Budget;
  onSubmit: (values: FamilyBudgetInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(budget),
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        category: values.category,
        memberId: values.memberId === "all" ? null : values.memberId,
        limitAmount: values.limitAmount,
        period: values.period,
        startDate: values.startDate,
        endDate: values.endDate || null,
      });
    } catch (err) {
      const fields = getErrorFields(err);
      if (fields) {
        for (const [name, message] of Object.entries(fields)) {
          form.setError(name as keyof FormValues, { type: "server", message });
        }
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
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {EXPENSE_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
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
            name="memberId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Member (optional)</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Whole family</SelectItem>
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
        </div>
        <FormField
          control={form.control}
          name="limitAmount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Limit</FormLabel>
              <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="period"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Period</FormLabel>
              <FormControl>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WEEKLY">Weekly</SelectItem>
                    <SelectItem value="MONTHLY">Monthly</SelectItem>
                    <SelectItem value="YEARLY">Yearly</SelectItem>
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
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start date</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>End date (custom, optional)</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {budget ? "Save changes" : "Create budget"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
