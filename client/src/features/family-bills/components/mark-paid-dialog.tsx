"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/money-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { EXPENSE_PAYMENT_METHODS, EXPENSE_PAYMENT_METHOD_LABELS } from "@/features/family/constants";
import type { MarkBillPaidInput } from "@/features/family-bills/hooks";
import type { Bill } from "@/api/generated/models/bill";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  paidBy: z.string().min(1, "Select who paid."),
  amount: z.number().positive("Enter an amount greater than 0."),
  date: z.string().min(1, "Pick a date."),
  method: z.string(),
});

type FormValues = z.infer<typeof schema>;

export default function MarkPaidDialog({
  bill,
  members,
  onClose,
  onSubmit,
  isSubmitting,
}: {
  bill: Bill | null;
  members: FamilyMember[];
  onClose: () => void;
  onSubmit: (data: MarkBillPaidInput) => Promise<void>;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: { paidBy: bill?.paidBy ?? members[0]?.id ?? "", amount: bill?.amount ?? 0, date: new Date().toISOString().slice(0, 10), method: "CASH" },
  });

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({ paidBy: values.paidBy, amount: values.amount, date: values.date, method: values.method as MarkBillPaidInput["method"] });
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
    <Dialog open={!!bill} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark &quot;{bill?.name}&quot; as paid</DialogTitle>
        </DialogHeader>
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
              name="paidBy"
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
            <FormField
              control={form.control}
              name="method"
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
            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" loading={isSubmitting}>Mark paid</Button>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
