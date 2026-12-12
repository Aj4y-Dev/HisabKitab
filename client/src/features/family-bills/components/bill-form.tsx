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
import type { FamilyBillInput } from "@/features/family-bills/hooks";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a bill name."),
  amount: z.number().positive("Enter an amount greater than 0."),
  frequency: z.enum(["ONE_TIME", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  dueDate: z.string().min(1, "Pick a due date."),
});

type FormValues = z.infer<typeof schema>;

export default function BillForm({
  initial,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  initial?: Partial<FormValues>;
  onSubmit: (values: FamilyBillInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? "",
      amount: initial?.amount ?? 0,
      frequency: initial?.frequency ?? "MONTHLY",
      dueDate: initial?.dueDate ?? new Date().toISOString().slice(0, 10),
    },
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit(values);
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
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Bill name</FormLabel>
              <FormControl><Input {...field} placeholder="e.g. NEA Electricity" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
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
            name="frequency"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Frequency</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ONE_TIME">One-time</SelectItem>
                      <SelectItem value="WEEKLY">Weekly</SelectItem>
                      <SelectItem value="MONTHLY">Monthly</SelectItem>
                      <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                      <SelectItem value="YEARLY">Yearly</SelectItem>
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
          name="dueDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Due date</FormLabel>
              <FormControl><Input {...field} type="date" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>Add bill</Button>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Form>
  );
}
