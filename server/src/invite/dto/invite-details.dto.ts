// Response shape for GET /invite/:token — backend-gaps.md #34's unified
// contract covering both staff and family-member invites. Plain class
// (no class-validator decorators — never a request body), same
// convention as SubscriptionMeResponseDto.
export type InviteType = 'staff' | 'family_member';

export type InviteState =
  | 'pending'
  | 'expired'
  | 'accepted'
  | 'declined'
  | 'invalid'
  | 'wrong-identity'
  | 'already-member';

export class InviteDetailsDto {
  token!: string;
  type!: InviteType;
  state!: InviteState;
  workspaceId!: string;
  workspaceName!: string;
  inviterName!: string;
  role!: string;
  invitedIdentity!: string | null;
  expiresAt!: string;
}
