/**
 * Family members — CRUD matches the real generated `family-members.ts`
 * client exactly (create/list/one/update/remove). `account_id` is typed
 * required on CreateFamilyMemberDto but docs/backend-gaps.md gap #6
 * documents the real backend actually made it optional ("No login"
 * members) — the mock follows that documented behavior, not the stale
 * generated type. monthly_income is redacted (set to 0, `incomeHidden:
 * true`) on the list/one response per family-privacy.ts's rules, same as
 * every other family resource — "a member without an account" is still
 * visible to everyone, only the income figure itself is privacy-gated.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { FamilyMember } from "@/api/generated/models/familyMember";
import { getFamilyDataset, nextFamilyMockId } from "./family-dataset";
import { getFamilyViewer, visibleMembers } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { createInviteToken } from "./handlers-invites";
import { getFamilyName } from "./handlers";
import { MOCK_AUTH_USER } from "./mock-session";

export function familyMembersHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/members`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-members-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(visibleMembers(dataset.members, viewer, dataset));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/members/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-member-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const member = dataset.members.find((m) => m.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Family member not found" }, { status: 404 });
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(visibleMembers([member], viewer, dataset)[0]);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/members`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a name." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyMember>;
      if (!body.name?.trim()) return validationError({ name: "Enter a name." });

      const member: FamilyMember = {
        id: nextFamilyMockId("fmem"),
        family_id: String(params.familyId),
        account_id: body.account_id ?? "",
        name: body.name.trim(),
        relationship: body.relationship ?? "other",
        email: body.email ?? "",
        phone: body.phone ?? "",
        dob: body.dob ?? "",
        occupation: body.occupation ?? "",
        monthly_income: body.monthly_income ?? 0,
        role: body.role ?? "adult",
        status: body.status ?? "active",
        joined_at: new Date().toISOString(),
      };
      dataset.members.push(member);
      return HttpResponse.json(member, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/members/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a valid name." });
      const dataset = getFamilyDataset(String(params.familyId));
      const member = dataset.members.find((m) => m.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Family member not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyMember>;
      Object.assign(member, body);
      return HttpResponse.json(member);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/members/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.members.findIndex((m) => m.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Family member not found" }, { status: 404 });
      // Removing a member marks them a former member rather than deleting
      // their historical records (income/expenses/etc. keep referencing
      // this id) — matches the confirm dialog copy the Members page shows.
      dataset.members[idx].status = "former";
      return HttpResponse.json({ message: "Member removed. Their past records are kept, marked as a former member." });
    }),

    // docs/backend-gaps.md gap #30 — "Invite to link account" has no
    // documented real endpoint yet; mocked here as a superset action.
    http.post(`${TENANT_API_BASE}/families/:familyId/members/:id/invite`, async ({ params }) => {
      await applySlowScenario();
      const familyId = String(params.familyId);
      const dataset = getFamilyDataset(familyId);
      const member = dataset.members.find((m) => m.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Family member not found" }, { status: 404 });
      if (!member.email && !member.phone) {
        return validationError({ email: "Add an email or phone number before inviting." });
      }
      // `inviteUrl` is a mock-only superset — see handlers-invites.ts's
      // header comment for why a real backend would never return this.
      const token = createInviteToken({
        type: "family_member",
        workspaceId: familyId,
        workspaceName: getFamilyName(familyId),
        inviterName: MOCK_AUTH_USER.fullName ?? "The family admin",
        role: member.role,
        invitedIdentity: member.email || member.phone || null,
      });
      return HttpResponse.json({ message: "Invite sent.", inviteUrl: `/invite/${token}` });
    }),
  ];
}
