"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PhoneInput from "@/components/ui/phone-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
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
import type { SupplierInput } from "@/features/suppliers/hooks";
import type { Supplier } from "@/api/generated/models/supplier";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a supplier name."),
  company: z.string().trim(),
  phoneLocal: z.string().trim(),
  email: z.string().trim(),
  address: z.string().trim(),
  pan: z.string().trim(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

type FormValues = z.infer<typeof schema>;

function localPhone(phone: string): string {
  return phone.replace(/^\+977-?/, "");
}

function defaultsFor(supplier?: Supplier): FormValues {
  return {
    name: supplier?.name ?? "",
    company: supplier?.company ?? "",
    phoneLocal: supplier ? localPhone(supplier.phone) : "",
    email: supplier?.email ?? "",
    address: supplier?.address ?? "",
    pan: supplier?.pan ?? "",
    status: supplier?.status ?? "ACTIVE",
  };
}

export default function SupplierForm({
  supplier,
  onSubmit,
  onCancel,
  isSubmitting,
  guardNavigation = true,
}: {
  supplier?: Supplier;
  onSubmit: (values: SupplierInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  guardNavigation?: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(supplier),
  });

  useUnsavedChangesGuard(guardNavigation && form.formState.isDirty);

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        name: values.name,
        company: values.company,
        phone: values.phoneLocal ? `+977-${values.phoneLocal}` : "",
        email: values.email,
        address: values.address,
        pan: values.pan,
        status: values.status,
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
                <Input {...field} placeholder="Supplier name" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="company"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Company</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Optional" />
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
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Status</FormLabel>
              <FormControl>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {supplier ? "Save changes" : "Add supplier"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
