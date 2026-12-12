"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/money-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { INCOME_CATEGORIES } from "@/features/family/constants";
import type { FamilyIncomeInput, RedactedFamilyIncome } from "@/features/family-income/hooks";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  memberId: z.string().min(1, "Select a family member."),
  source: z.string().trim(),
  category: z.string(),
  amount: z.number().positive("Enter an amount greater than 0."),
  date: z.string().min(1, "Pick a date."),
  notes: z.string().trim(),
  recurring: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function defaultsFor(members: FamilyMember[], income?: RedactedFamilyIncome): FormValues {
  return {
    memberId: income?.memberId ?? members[0]?.id ?? "",
    source: income?.source ?? "",
    category: income?.category || INCOME_CATEGORIES[0],
    amount: income?.amount ?? 0,
    date: income ? income.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    notes: income?.notes ?? "",
    recurring: false,
  };
}

export default function IncomeForm({
  members,
  income,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  members: FamilyMember[];
  income?: RedactedFamilyIncome;
  onSubmit: (values: FamilyIncomeInput, recurring: boolean) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const [showHint, setShowHint] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(members, income),
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit(
        { memberId: values.memberId, source: values.source, category: values.category, amount: values.amount, date: values.date, notes: values.notes },
        values.recurring,
      );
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
          name="memberId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Member</FormLabel>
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
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {INCOME_CATEGORIES.map((c) => (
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
            name="source"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Source</FormLabel>
                <FormControl><Input {...field} placeholder="e.g. Nepal Bank Ltd." /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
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
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notes</FormLabel>
              <FormControl><Input {...field} placeholder="Optional" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="recurring"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={(c) => { field.onChange(!!c); setShowHint(!!c); }} />
                </FormControl>
                <FormLabel className="!mt-0 font-normal">Add every month</FormLabel>
              </div>
              {showHint && (
                <FormDescription className="flex items-start gap-1.5">
                  <Info size={13} className="mt-0.5 shrink-0" />
                  We&apos;ll remind you to log this income again next month.
                </FormDescription>
              )}
            </FormItem>
          )}
        />
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {income ? "Save changes" : "Add income"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
