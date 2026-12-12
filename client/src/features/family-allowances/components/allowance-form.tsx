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
import type { FamilyAllowanceInput } from "@/features/family-allowances/hooks";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z
  .object({
    childId: z.string().min(1, "Select a child."),
    parentId: z.string().min(1, "Select a parent."),
    amount: z.number().positive("Enter an amount greater than 0."),
    period: z.enum(["WEEKLY", "BIWEEKLY", "MONTHLY"]),
    spendingLimit: z.number().min(0, "Can't be negative."),
    startDate: z.string().min(1, "Pick a start date."),
  })
  .refine((v) => v.childId !== v.parentId, { message: "The child and parent must be different members.", path: ["childId"] });

type FormValues = z.infer<typeof schema>;

export default function AllowanceForm({
  members,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  members: FamilyMember[];
  onSubmit: (values: FamilyAllowanceInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const children = members.filter((m) => m.role === "child");
  const parents = members.filter((m) => m.role !== "child");
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { childId: children[0]?.id ?? "", parentId: parents[0]?.id ?? "", amount: 0, period: "MONTHLY", spendingLimit: 0, startDate: new Date().toISOString().slice(0, 10) },
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({ ...values, spendingLimit: values.spendingLimit || null });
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
            name="childId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Child</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue placeholder="Select a child" /></SelectTrigger>
                    <SelectContent>
                      {children.map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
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
            name="parentId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Parent</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue placeholder="Select a parent" /></SelectTrigger>
                    <SelectContent>
                      {parents.map((m) => (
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
            name="period"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Period</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WEEKLY">Weekly</SelectItem>
                      <SelectItem value="BIWEEKLY">Biweekly</SelectItem>
                      <SelectItem value="MONTHLY">Monthly</SelectItem>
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
            name="spendingLimit"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Spending limit (optional)</FormLabel>
                <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>Create allowance</Button>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Form>
  );
}
