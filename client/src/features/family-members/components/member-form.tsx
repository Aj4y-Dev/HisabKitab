"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PhoneInput from "@/components/ui/phone-input";
import MoneyInput from "@/components/ui/money-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { useUnsavedChangesGuard } from "@/lib/guarded-navigation";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import { useToast } from "@/components/ui/toast";
import { adToBs } from "@/utils/nepali-date";
import { MEMBER_RELATIONSHIPS, MEMBER_RELATIONSHIP_LABELS, MEMBER_ROLES, MEMBER_ROLE_LABELS } from "@/features/family/constants";
import type { FamilyMemberInput } from "@/features/family-members/hooks";
import type { FamilyMember } from "@/api/generated/models/familyMember";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name."),
  relationship: z.string(),
  role: z.string(),
  dob: z.string(),
  occupation: z.string().trim(),
  monthlyIncome: z.number().min(0, "Income can't be negative."),
  phone: z.string().trim(),
  email: z.string().trim().refine((v) => v === "" || /\S+@\S+\.\S+/.test(v), "Enter a valid email."),
  hasAccount: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function defaultsFor(member?: FamilyMember): FormValues {
  return {
    name: member?.name ?? "",
    relationship: member?.relationship || "other",
    role: member?.role || "adult",
    dob: member?.dob ?? "",
    occupation: member?.occupation ?? "",
    monthlyIncome: member?.monthly_income ?? 0,
    phone: member?.phone ?? "",
    email: member?.email ?? "",
    hasAccount: !!member?.account_id,
  };
}

export default function MemberForm({
  member,
  onSubmit,
  onCancel,
  isSubmitting,
}: {
  member?: FamilyMember;
  onSubmit: (values: FamilyMemberInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}) {
  const { toast } = useToast();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(member),
  });

  useUnsavedChangesGuard(form.formState.isDirty);

  const dob = form.watch("dob");
  const bsDob = dob ? adToBs(new Date(dob)).format("YYYY MMMM D") : null;

  async function handleSubmit(values: FormValues) {
    try {
      await onSubmit({
        name: values.name,
        relationship: values.relationship,
        role: values.role,
        dob: values.dob || undefined,
        occupation: values.occupation,
        monthly_income: values.monthlyIncome,
        phone: values.phone,
        email: values.email,
        // Member-without-account stays allowed (docs/backend-gaps.md gap #6
        // documents account_id as optional on the real backend) — leaving
        // "hasAccount" off simply omits account_id.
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
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl><Input {...field} placeholder="e.g. Ramesh Shrestha" /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="relationship"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Relationship</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEMBER_RELATIONSHIPS.map((r) => (
                        <SelectItem key={r} value={r}>{MEMBER_RELATIONSHIP_LABELS[r]}</SelectItem>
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
            name="role"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Role</FormLabel>
                <FormControl>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={field.name} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEMBER_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>{MEMBER_ROLE_LABELS[r]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormControl>
                <FormDescription>Admins see everything. Adults see shared + their own data. Children see only their allowance and goals.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="dob"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date of birth</FormLabel>
                <FormControl><Input {...field} type="date" /></FormControl>
                {bsDob && <FormDescription>{bsDob} BS</FormDescription>}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="occupation"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Occupation</FormLabel>
                <FormControl><Input {...field} placeholder="e.g. Student, Bank Officer" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="monthlyIncome"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Monthly income</FormLabel>
              <FormControl><MoneyInput value={field.value} onChange={(v) => field.onChange(v ?? 0)} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Phone</FormLabel>
                <FormControl><PhoneInput value={field.value} onChange={field.onChange} /></FormControl>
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
                <FormControl><Input {...field} type="email" placeholder="Optional" /></FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" loading={isSubmitting}>
            {member ? "Save changes" : "Add member"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
