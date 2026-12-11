"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { EXPENSE_CATEGORIES } from "@/features/expenses/constants";
import type { ExpenseInput } from "@/features/expenses/hooks";
import type { Expense } from "@/api/generated/models/expense";

const PAYMENT_METHODS = ["Cash", "eSewa", "Khalti", "Bank transfer"] as const;

const schema = z.object({
  category: z.string().trim().min(1, "Pick a category."),
  customCategory: z.string().trim(),
  amount: z.number().positive("Enter an amount greater than 0."),
  date: z.string().min(1, "Pick a date."),
  paymentMethod: z.string(),
  description: z.string().trim(),
});

type FormValues = z.infer<typeof schema>;

function defaultsFor(expense?: Expense): FormValues {
  const knownCategory = expense && EXPENSE_CATEGORIES.includes(expense.category) ? expense.category : expense ? "Other" : "";
  return {
    category: knownCategory || "",
    customCategory: expense && !EXPENSE_CATEGORIES.includes(expense.category) ? expense.category : "",
    amount: expense?.amount ?? 0,
    date: expense ? expense.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    paymentMethod: "Cash",
    description: expense?.description ?? "",
  };
}

export default function ExpenseForm({
  expense,
  onSubmit,
  onCancel,
  isSubmitting,
  guardNavigation = true,
}: {
  expense?: Expense;
  onSubmit: (values: ExpenseInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  guardNavigation?: boolean;
}) {
  const { toast } = useToast();
  const [showCustomCategory, setShowCustomCategory] = useState(
    !!expense && !EXPENSE_CATEGORIES.includes(expense.category) && expense.category !== "",
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(expense),
  });

  useUnsavedChangesGuard(guardNavigation && form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    const category = values.category === "Other" && values.customCategory.trim() ? values.customCategory.trim() : values.category;
    try {
      await onSubmit({
        category,
        amount: values.amount,
        date: values.date,
        description: values.description
          ? `${values.description} (${values.paymentMethod})`
          : `Paid via ${values.paymentMethod}`,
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
        <FormField
          control={form.control}
          name="category"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Category</FormLabel>
              <FormControl>
                <Select
                  value={field.value}
                  onValueChange={(v) => {
                    field.onChange(v);
                    setShowCustomCategory(v === "Other");
                  }}
                >
                  <SelectTrigger id={field.name} className="w-full"><SelectValue placeholder="Pick a category" /></SelectTrigger>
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
        {showCustomCategory && (
          <FormField
            control={form.control}
            name="customCategory"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Custom category name</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="e.g. Shop insurance" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Amount</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    value={field.value || ""}
                    onChange={(e) => field.onChange(Number(e.target.value) || 0)}
                    placeholder="0"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <FormControl>
                  <Input {...field} type="date" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="paymentMethod"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Payment method</FormLabel>
              <FormControl>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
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
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea {...field} rows={2} placeholder="Optional" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-charcoal dark:text-dark-text">Attachment</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled
                className="flex items-center gap-2 self-start rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground opacity-60 dark:border-dark-border"
              >
                <Paperclip size={14} />
                Attach receipt
              </button>
            </TooltipTrigger>
            <TooltipContent>Receipt attachments aren&apos;t wired up yet — see docs/backend-gaps.md.</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {expense ? "Save changes" : "Add expense"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
