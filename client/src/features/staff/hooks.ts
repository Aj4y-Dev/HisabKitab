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
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["staff", businessId] });
    void queryClient.invalidateQueries({ queryKey: ["me-permissions", businessId] });
  };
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

/**
 * Replaces the full grant list for a staff member via the real
 * PermissionController (`PUT /staff/:staffId/permissions`, OWNER-only).
 */
export function useUpdateStaffPermissions(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: Omit<Permission, "id" | "staffId">[] }) =>
      customInstance<Permission[]>({
        url: `/staff/${id}/permissions`,
        method: "PUT",
        data: {
          permissions: permissions.map(({ resource, action, granted }) => ({
            resource,
            action,
            granted,
          })),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["staff", businessId] });
      void queryClient.invalidateQueries({ queryKey: ["me-permissions", businessId] });
    },
  });
}

/** Resets a staff member's permissions to their current role's server-side preset. */
export function useResetStaffPermissions(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<Permission[]>({
        url: `/staff/${id}/permissions/reset-to-role-defaults`,
        method: "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["staff", businessId] });
      void queryClient.invalidateQueries({ queryKey: ["me-permissions", businessId] });
    },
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
