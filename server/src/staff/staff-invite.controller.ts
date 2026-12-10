import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StaffService } from './staff.service';
import { InviteTokenInfoDto } from './dto/staff-invite-response.dto';
import { Public } from 'src/auth/decorators/public.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

// Top-level (not nested under businesses/:businessId) — backend-gaps.md
// #2's second and third legs of the staff invite flow. The first leg,
// POST /businesses/:businessId/staff/invite, lives on StaffController
// since it needs BusinessAccessGuard.
@ApiTags('Staff')
@Controller('invite')
export class StaffInviteController {
  constructor(private readonly staffService: StaffService) {}

  @Public()
  @ApiOperation({
    summary: 'Resolve an invite token to its business/role/inviter context',
    description:
      'Public — lets the accept page render context before the user logs ' +
      'in or registers.',
  })
  @ApiResponse({ status: 200, type: InviteTokenInfoDto })
  @ApiResponse({ status: 400, description: 'Invalid or expired invite link' })
  @Get(':token')
  resolve(@Param('token') token: string) {
    return this.staffService.resolveInviteToken(token);
  }

  @ApiOperation({
    summary: 'Accept a staff invite',
    description:
      "Requires the caller to already be authenticated — the UI's accept " +
      'page reuses the existing login/register flows first if they aren\'t. ' +
      "Links the caller's account to the invited Staff row and returns the " +
      'now-active membership.',
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired invite link',
  })
  @ApiResponse({
    status: 409,
    description: 'This staff member is already linked to an account',
  })
  @Post(':token/accept')
  accept(@Param('token') token: string, @CurrentUser() user: AuthUser) {
    return this.staffService.acceptInvite(token, user.id);
  }
}
