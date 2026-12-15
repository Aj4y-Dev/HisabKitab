"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type {
  AdminLoginResponse,
  AdminSetupMfaResponse,
  AdminVerifyMfaResponse,
  AdminInviteDetails,
  AdminAcceptInviteResponse,
} from "@/api/admin-types";

export function useAdminLogin() {
  return useMutation({
    mutationFn: (data: { email: string; password: string }) =>
      customInstance<AdminLoginResponse>({ url: "/admin/v1/auth/login", method: "POST", data }),
  });
}

export function useAdminSetupMfa() {
  return useMutation({
    mutationFn: (pendingToken: string) =>
      customInstance<AdminSetupMfaResponse>({
        url: "/admin/v1/auth/setup-mfa",
        method: "POST",
        headers: { Authorization: `Bearer ${pendingToken}` },
      }),
  });
}

export function useAdminVerifyMfa() {
  return useMutation({
    mutationFn: (data: { pendingToken: string; code: string }) =>
      customInstance<AdminVerifyMfaResponse>({ url: "/admin/v1/auth/verify-mfa", method: "POST", data }),
  });
}

export function useAdminInvite(token: string) {
  return useQuery({
    queryKey: ["admin-invite", token],
    queryFn: () => customInstance<AdminInviteDetails>({ url: `/admin/v1/admins/invite/${token}`, method: "GET" }),
    enabled: !!token,
    retry: false,
  });
}

export function useAdminAcceptInvite() {
  return useMutation({
    mutationFn: (data: { token: string; password: string }) =>
      customInstance<AdminAcceptInviteResponse>({ url: "/admin/v1/admins/accept-invite", method: "POST", data }),
  });
}
