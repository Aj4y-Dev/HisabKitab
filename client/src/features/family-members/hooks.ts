"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { FamilyMember } from "@/api/generated/models/familyMember";

export type FamilyMemberWithVisibility = FamilyMember & { incomeHidden: boolean };

export interface FamilyMemberInput {
  account_id?: string;
  name: string;
  relationship?: string;
  email?: string;
  phone?: string;
  dob?: string;
  occupation?: string;
  monthly_income?: number;
  role?: string;
  status?: string;
}

export function useFamilyMembers(familyId: string) {
  return useQuery({
    queryKey: ["family-members", familyId],
    queryFn: () => customInstance<FamilyMemberWithVisibility[]>({ url: `/families/${familyId}/members`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useFamilyMember(familyId: string, id: string) {
  return useQuery({
    queryKey: ["family-members", familyId, "one", id],
    queryFn: () => customInstance<FamilyMemberWithVisibility>({ url: `/families/${familyId}/members/${id}`, method: "GET" }),
    enabled: !!familyId && !!id,
  });
}

export function useInvalidateFamilyMembers(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-members", familyId] });
}

export function useCreateFamilyMember(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyMemberInput) => customInstance<FamilyMember>({ url: `/families/${familyId}/members`, method: "POST", data }),
  });
}

export function useUpdateFamilyMember(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyMemberInput> }) =>
      customInstance<FamilyMember>({ url: `/families/${familyId}/members/${id}`, method: "PATCH", data }),
  });
}

export function useRemoveFamilyMember(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/members/${id}`, method: "DELETE" }),
  });
}

/** docs/backend-gaps.md gap (new) — "Invite to link account" has no real endpoint yet. */
export function useInviteFamilyMember(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/members/${id}/invite`, method: "POST" }),
  });
}
