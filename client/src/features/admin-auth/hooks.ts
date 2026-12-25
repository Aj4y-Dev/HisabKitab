"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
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
      customInstance<AdminLoginResponse>({ url: `${ADMIN_API_PREFIX}/auth/login`, method: "POST", data }),
  });
}

export function useAdminSetupMfa() {
  return useMutation({
    mutationFn: (pendingToken: string) =>
      customInstance<AdminSetupMfaResponse>({
        url: `${ADMIN_API_PREFIX}/auth/setup-mfa`,
        method: "POST",
        headers: { Authorization: `Bearer ${pendingToken}` },
      }),
  });
}

export function useAdminVerifyMfa() {
  return useMutation({
    // Server guards verify-mfa with AdminMfaPendingGuard (Bearer pendingToken)
    // and validates body against AdminVerifyMfaDto ({ code } only).
    mutationFn: ({ pendingToken, code }: { pendingToken: string; code: string }) =>
      customInstance<AdminVerifyMfaResponse>({
        url: `${ADMIN_API_PREFIX}/auth/verify-mfa`,
        method: "POST",
        headers: { Authorization: `Bearer ${pendingToken}` },
        data: { code },
      }),
  });
}

export function useAdminInvite(token: string) {
  return useQuery({
    queryKey: ["admin-invite", token],
    queryFn: () => customInstance<AdminInviteDetails>({ url: `${ADMIN_API_PREFIX}/admins/invite/${token}`, method: "GET" }),
    enabled: !!token,
    retry: false,
  });
}

export function useAdminAcceptInvite() {
  return useMutation({
    mutationFn: (data: { token: string; password: string }) =>
      customInstance<AdminAcceptInviteResponse>({ url: `${ADMIN_API_PREFIX}/admins/accept-invite`, method: "POST", data }),
  });
}
