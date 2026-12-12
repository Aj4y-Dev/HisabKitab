"use client";

import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import MoneyInput from "@/components/ui/money-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHODS, EXPENSE_PAYMENT_METHOD_LABELS } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";
import type { FamilyExpenseInput } from "@/features/family-expenses/hooks";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  memberId: z.string().min(1, "Select who paid."),
  category: z.string(),
  amount: z.number().positive("Enter an amount greater than 0."),
  date: z.string().min(1, "Pick a date."),
  paymentMethod: z.string(),
  notes: z.string().trim(),
  isShared: z.boolean(),
  sharedWith: z.array(z.string()),
});

type FormValues = z.infer<typeof schema>;

function defaultsFor(members: FamilyMember[], expense?: FamilyExpense): FormValues {
  return {
    memberId: expense?.memberId ?? members[0]?.id ?? "",
    category: expense?.category || EXPENSE_CATEGORIES[0],
    amount: expense?.amount ?? 0,
    date: expense ? expense.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    paymentMethod: expense?.paymentMethod ?? "CASH",
    notes: expense?.notes ?? "",
    isShared: expense?.isShared ?? false,
    sharedWith: expense?.sharedWith ?? [],
  };
}

export default function ExpenseForm({
  members,
  expense,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  members: FamilyMember[];
  expense?: FamilyExpense;
  onSubmit: (values: FamilyExpenseInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(members, expense),
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  const isShared = form.watch("isShared");
  const sharedWith = form.watch("sharedWith");
  const amount = form.watch("amount");
  const perPerson = useMemo(() => (sharedWith.length > 0 ? amount / sharedWith.length : 0), [amount, sharedWith.length]);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        memberId: values.memberId,
        category: values.category,
        amount: values.amount,
        date: values.date,
        paymentMethod: values.paymentMethod as FamilyExpenseInput["paymentMethod"],
        isShared: values.isShared,
        sharedWith: values.isShared ? values.sharedWith : undefined,
        notes: values.notes,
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
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Amount</FormLabel>
                <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="memberId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Paid by</FormLabel>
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
                    {EXPENSE_PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>{EXPENSE_PAYMENT_METHOD_LABELS[m]}</SelectItem>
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
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notes</FormLabel>
              <FormControl><Textarea {...field} rows={2} placeholder="Optional" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="isShared"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(!!c)} />
                </FormControl>
                <FormLabel className="!mt-0 font-normal">Shared expense</FormLabel>
              </div>
            </FormItem>
          )}
        />
        {isShared && (
          <FormField
            control={form.control}
            name="sharedWith"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Split between</FormLabel>
                <div className="flex flex-col gap-2 rounded-lg border border-border p-3 dark:border-dark-border">
                  {members.map((m) => (
                    <label key={m.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={field.value.includes(m.id)}
                        onCheckedChange={(c) => {
                          field.onChange(c ? [...field.value, m.id] : field.value.filter((id) => id !== m.id));
                        }}
                      />
                      {m.name}
                    </label>
                  ))}
                </div>
                <FormDescription>
                  {sharedWith.length > 0 ? `${formatMoney(perPerson)} each (equal split)` : "Select at least one member."}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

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
