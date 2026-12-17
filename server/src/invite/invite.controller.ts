import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InviteService } from './invite.service';
import { InviteDetailsDto } from './dto/invite-details.dto';
import { InviteAcceptedDto } from './dto/invite-accepted.dto';
import { MessageResponseDto } from 'src/common/dto/message-response.dto';
import { Public } from 'src/auth/decorators/public.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

// backend-gaps.md #34: one token flow for both staff invites (gap #2)
// and the family-member "invite to link account" action (gap #30) —
// `type` on the response tells the frontend which workspace/role
// context it's rendering. Top-level (not nested under
// businesses/:businessId or families/:familyId) since a token alone
// is enough to resolve either kind.
@ApiTags('Invites')
@Controller('invite')
export class InviteController {
  constructor(private readonly inviteService: InviteService) {}

  @Public()
  @ApiOperation({
    summary: 'Resolve an invite token to its workspace/role/inviter context',
    description:
      'Public — lets the accept page render context, and explain a ' +
      'non-pending state (already accepted/declined/expired), before ' +
      'the user logs in or registers.',
  })
  @ApiResponse({ status: 200, type: InviteDetailsDto })
  @Get(':token')
  resolve(@Param('token') token: string) {
    return this.inviteService.resolve(token);
  }

  @ApiOperation({
    summary: 'Accept an invite',
    description:
      "Requires the caller to already be authenticated — the UI's accept " +
      'page reuses the existing login/register flows first if they ' +
      "aren't. Links the caller's account to the invited Staff/" +
      'FamilyMember row.',
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 400,
    description: 'Invalid, expired, already accepted, or already declined',
  })
  @ApiResponse({
    status: 403,
    description:
      "This invite names a different email/phone than the caller's account (code WRONG_IDENTITY)",
  })
  @ApiResponse({
    status: 409,
    description:
      'The caller already has a separate membership in this exact workspace (code ALREADY_MEMBER)',
  })
  @ApiResponse({ status: 200, type: InviteAcceptedDto })
  @Post(':token/accept')
  accept(@Param('token') token: string, @CurrentUser() user: AuthUser) {
    return this.inviteService.accept(token, user.id);
  }

  @Public()
  @ApiOperation({ summary: 'Decline an invite' })
  @ApiResponse({
    status: 400,
    description: 'Invalid, expired, already accepted, or already declined',
  })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  @Post(':token/decline')
  decline(@Param('token') token: string) {
    return this.inviteService.decline(token);
  }
}
