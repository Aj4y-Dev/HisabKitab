/**
 * Generic invite-token resolution for `/invite/[token]` — generalizes
 * gap #2's real `GET /invite/:token` / `POST /invite/:token/accept`
 * (staff invites only, on the real backend) to also cover family member
 * link invites (gap #30's `POST /families/:familyId/members/:id/invite`,
 * extended here — gap #34), one page handling both kinds via a `type`
 * discriminant rather than two separate accept flows.
 *
 * Nothing in this mock actually delivers an email/SMS, so
 * `createInviteToken` (called from handlers-staff.ts and
 * handlers-family-members.ts when an invite is sent) returns the token,
 * which those handlers surface as a mock-only `inviteUrl` superset field
 * so the UI can offer "Copy invite link" for testing — a real backend
 * would never return this; the token only ever reaches the invitee's
 * inbox. A handful of fixed demo tokens are seeded below so every state
 * (expired/accepted/wrong-identity/already-member) is reachable without
 * first walking through the invite-creation UI.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import { loadJSON, debouncedSave, INVITES_KEY } from "./mock-db";
import type { InviteDetails, InviteType, InviteState } from "@/api/manual-types";

interface StoredInvite {
  token: string;
  type: InviteType;
  state: InviteState;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  invitedIdentity: string | null;
  expiresAt: string;
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function buildDemoInvites(): Record<string, StoredInvite> {
  return {
    "demo-staff-pending": {
      token: "demo-staff-pending", type: "staff", state: "pending",
      workspaceId: "biz-1", workspaceName: "Shrestha Kirana Pasal",
      inviterName: "Ramesh Shrestha", role: "Cashier", invitedIdentity: null,
      expiresAt: daysFromNow(7),
    },
    "demo-family-pending": {
      token: "demo-family-pending", type: "family_member", state: "pending",
      workspaceId: "fam-1", workspaceName: "Shrestha Pariwar",
      inviterName: "Ramesh Shrestha", role: "adult", invitedIdentity: null,
      expiresAt: daysFromNow(7),
    },
    "demo-expired": {
      token: "demo-expired", type: "staff", state: "expired",
      workspaceId: "biz-1", workspaceName: "Shrestha Kirana Pasal",
      inviterName: "Ramesh Shrestha", role: "Manager", invitedIdentity: null,
      expiresAt: daysFromNow(-2),
    },
    "demo-accepted": {
      token: "demo-accepted", type: "staff", state: "accepted",
      workspaceId: "biz-1", workspaceName: "Shrestha Kirana Pasal",
      inviterName: "Ramesh Shrestha", role: "Stock keeper", invitedIdentity: null,
      expiresAt: daysFromNow(7),
    },
    "demo-wrong-identity": {
      token: "demo-wrong-identity", type: "staff", state: "wrong-identity",
      workspaceId: "biz-1", workspaceName: "Shrestha Kirana Pasal",
      inviterName: "Ramesh Shrestha", role: "Cashier", invitedIdentity: "someone.else@example.com",
      expiresAt: daysFromNow(7),
    },
    "demo-already-member": {
      token: "demo-already-member", type: "family_member", state: "already-member",
      workspaceId: "fam-1", workspaceName: "Shrestha Pariwar",
      inviterName: "Ramesh Shrestha", role: "adult", invitedIdentity: null,
      expiresAt: daysFromNow(7),
    },
    "demo-invalid": {
      token: "demo-invalid", type: "staff", state: "invalid",
      workspaceId: "biz-1", workspaceName: "Shrestha Kirana Pasal",
      inviterName: "Ramesh Shrestha", role: "Cashier", invitedIdentity: null,
      expiresAt: daysFromNow(7),
    },
  };
}

const persisted = loadJSON<Record<string, StoredInvite>>(INVITES_KEY);
const invites: Record<string, StoredInvite> = persisted ?? buildDemoInvites();
// A fresh load that predates one of the demo tokens (persisted from an
// older seed) should still pick it up rather than 404 forever.
for (const [k, v] of Object.entries(buildDemoInvites())) {
  if (!invites[k]) invites[k] = v;
}
const scheduleSave = debouncedSave(INVITES_KEY, () => invites);

let seq = 1;

/** Called from handlers-staff.ts / handlers-family-members.ts when an invite is sent. Returns the token. */
export function createInviteToken(params: {
  type: InviteType;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  invitedIdentity?: string | null;
  expiresInDays?: number;
}): string {
  const token = `inv-${Date.now().toString(36)}-${seq++}`;
  invites[token] = {
    token,
    type: params.type,
    state: "pending",
    workspaceId: params.workspaceId,
    workspaceName: params.workspaceName,
    inviterName: params.inviterName,
    role: params.role,
    invitedIdentity: params.invitedIdentity ?? null,
    expiresAt: daysFromNow(params.expiresInDays ?? 7),
  };
  scheduleSave();
  return token;
}

function effectiveState(invite: StoredInvite): InviteState {
  if (invite.state === "pending" && new Date(invite.expiresAt).getTime() < Date.now()) return "expired";
  return invite.state;
}

export function invitesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/invite/:token`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("invite-get");
      const invite = invites[String(params.token)];
      if (!invite) return HttpResponse.json({ statusCode: 404, message: "Invite not found" }, { status: 404 });
      const response: InviteDetails = {
        token: invite.token,
        type: invite.type,
        state: effectiveState(invite),
        workspaceId: invite.workspaceId,
        workspaceName: invite.workspaceName,
        inviterName: invite.inviterName,
        role: invite.role,
        invitedIdentity: invite.invitedIdentity,
        expiresAt: invite.expiresAt,
      };
      return HttpResponse.json(response);
    }),

    http.post(`${TENANT_API_BASE}/invite/:token/accept`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("invite-accept");
      const invite = invites[String(params.token)];
      if (!invite) return HttpResponse.json({ statusCode: 404, message: "Invite not found" }, { status: 404 });
      const state = effectiveState(invite);
      if (state !== "pending") {
        return HttpResponse.json({ statusCode: 409, message: "This invite can no longer be accepted.", state }, { status: 409 });
      }
      invite.state = "accepted";
      scheduleSave();
      return HttpResponse.json({
        message: `Welcome to ${invite.workspaceName}!`,
        type: invite.type,
        workspaceId: invite.workspaceId,
        workspaceName: invite.workspaceName,
      });
    }),

    http.post(`${TENANT_API_BASE}/invite/:token/decline`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("invite-decline");
      const invite = invites[String(params.token)];
      if (!invite) return HttpResponse.json({ statusCode: 404, message: "Invite not found" }, { status: 404 });
      invite.state = "declined";
      scheduleSave();
      return HttpResponse.json({ message: "Invite declined." });
    }),
  ];
}
