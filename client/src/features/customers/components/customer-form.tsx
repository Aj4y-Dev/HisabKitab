"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PhoneInput from "@/components/ui/phone-input";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorCode, getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import type { CustomerRow, CustomerInput } from "@/features/customers/hooks";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a customer name."),
  phoneLocal: z.string().trim(),
  email: z.string().trim(),
  address: z.string().trim(),
  pan: z.string().trim(),
  notes: z.string().trim(),
});

type FormValues = z.infer<typeof schema>;

function localPhone(phone: string): string {
  return phone.replace(/^\+977-?/, "");
}

function defaultsFor(customer?: CustomerRow): FormValues {
  return {
    name: customer?.name ?? "",
    phoneLocal: customer ? localPhone(customer.phone) : "",
    email: customer?.email ?? "",
    address: customer?.address ?? "",
    pan: customer?.pan ?? "",
    notes: customer?.notes ?? "",
  };
}

export default function CustomerForm({
  customer,
  onSubmit,
  onCancel,
  isSubmitting,
  /** Skip the unsaved-changes nav guard when embedded in a dialog (it's modal already). */
  guardNavigation = true,
  submitLabel,
}: {
  customer?: CustomerRow;
  onSubmit: (values: CustomerInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  guardNavigation?: boolean;
  submitLabel?: string;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(customer),
  });

  // Always called (Rules of Hooks) — passing `false` when embedded in a
  // dialog (already modal, doesn't need the nav guard) makes it a no-op
  // rather than skipping the hook conditionally.
  useUnsavedChangesGuard(guardNavigation && form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        name: values.name,
        phone: values.phoneLocal ? `+977-${values.phoneLocal}` : "",
        email: values.email,
        address: values.address,
        pan: values.pan,
        notes: values.notes,
      });
    } catch (err) {
      if (getErrorCode(err) === "PLAN_LIMIT_REACHED") return;
      const fields = getErrorFields(err);
      if (fields) {
        for (const [name, message] of Object.entries(fields)) {
          const field = name === "phone" ? "phoneLocal" : (name as keyof FormValues);
          form.setError(field, { type: "server", message });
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
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Customer name" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phoneLocal"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone</FormLabel>
              <FormControl>
                <PhoneInput id={field.name} value={field.value} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input {...field} type="email" placeholder="Optional" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Address</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Optional" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="pan"
          render={({ field }) => (
            <FormItem>
              <FormLabel>PAN</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Optional" />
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
              <FormControl>
                <Textarea {...field} rows={2} placeholder="Optional" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {submitLabel ?? (customer ? "Save changes" : "Add customer")}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
