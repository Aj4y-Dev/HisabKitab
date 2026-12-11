"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Staff } from "@/api/generated/models/staff";
import type { Permission } from "@/api/generated/models/permission";
import type { StaffInviteResponse } from "@/api/manual-types";

export interface StaffInput {
  name: string;
  phone?: string;
  email?: string;
  role?: string;
  status?: Staff["status"];
}

export function useStaffList(businessId: string) {
  return useQuery({
    queryKey: ["staff", businessId],
    queryFn: () => customInstance<Staff[]>({ url: `/businesses/${businessId}/staff`, method: "GET" }),
    enabled: !!businessId,
  });
}

export function useStaffMember(businessId: string, id: string) {
  return useQuery({
    queryKey: ["staff", businessId, "one", id],
    queryFn: () => customInstance<Staff>({ url: `/businesses/${businessId}/staff/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

export function useInvalidateStaff(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["staff", businessId] });
}

export function useCreateStaff(businessId: string) {
  return useMutation({
    mutationFn: (data: StaffInput) =>
      customInstance<Staff>({ url: `/businesses/${businessId}/staff`, method: "POST", data }),
  });
}

export function useUpdateStaff(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<StaffInput> }) =>
      customInstance<Staff>({ url: `/businesses/${businessId}/staff/${id}`, method: "PATCH", data }),
  });
}

/** docs/backend-gaps.md gap #25 — no real endpoint for this; superset body on the same PATCH /staff/:id. */
export function useUpdateStaffPermissions(businessId: string) {
  return useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: Omit<Permission, "id" | "staffId">[] }) =>
      customInstance<Staff>({ url: `/businesses/${businessId}/staff/${id}`, method: "PATCH", data: { permissions } }),
  });
}

export function useRemoveStaff(businessId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<{ message: string }>({ url: `/businesses/${businessId}/staff/${id}`, method: "DELETE" }),
  });
}

/** docs/backend-gaps.md gap #2 — real, but not in the generated client yet. */
export function useInviteStaff(businessId: string) {
  return useMutation({
    mutationFn: (data: { email?: string; phone?: string; role: string }) =>
      customInstance<StaffInviteResponse>({ url: `/businesses/${businessId}/staff/invite`, method: "POST", data }),
  });
}

export function useResendInvite(businessId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<{ message: string }>({
        url: `/businesses/${businessId}/staff/${id}/invite/resend`,
        method: "POST",
      }),
  });
}
