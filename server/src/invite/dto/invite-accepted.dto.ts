import { InviteType } from './invite-details.dto';

export class InviteAcceptedDto {
  type!: InviteType;
  workspaceId!: string;
  workspaceName!: string;
  role!: string;
}
