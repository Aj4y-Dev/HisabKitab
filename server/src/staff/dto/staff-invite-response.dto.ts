// Response shapes for the staff invite flow (backend-gaps.md #2).

export class StaffInviteCreatedDto {
  id!: string;
  status!: 'pending';
  invitedAt!: string;
}

export class InviteTokenInfoDto {
  businessName!: string;
  role!: string;
  inviterName!: string;
  expiresAt!: string;
}
