import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';

import { FamilyMembersService } from './family-members.service';
import { CreateFamilyMemberDto } from './dto/create-family-member.dto';
import { UpdateFamilyMemberDto } from './dto/update-family-member.dto';
import { MessageResponseDto } from 'src/common/dto/message-response.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';

// Previously a flat /family-members/:id route with family_id taken from
// the request body and no ownership check of any kind — any caller could
// list, read, edit, or delete any family's members. Nested under
// families/:familyId/members + FamilyAccessGuard like every other
// family-scoped resource.
@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Family Members')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or family member not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/members')
export class FamilyMembersController {
  constructor(private readonly familyMembersService: FamilyMembersService) {}

  @Post()
  create(
    @Param('familyId') familyId: string,
    @Body() createFamilyMemberDto: CreateFamilyMemberDto,
  ) {
    return this.familyMembersService.create(familyId, createFamilyMemberDto);
  }

  @FamilyPrivacyResource('member')
  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.familyMembersService.findAll(familyId);
  }

  @FamilyPrivacyResource('member')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyMembersService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() updateFamilyMemberDto: UpdateFamilyMemberDto,
  ) {
    return this.familyMembersService.update(
      id,
      familyId,
      updateFamilyMemberDto,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyMembersService.remove(id, familyId);
  }

  @ApiResponse({
    status: 400,
    description: 'Already has an account, or no email/phone on file',
  })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  @Post(':id/invite')
  inviteToClaimAccount(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
  ) {
    return this.familyMembersService.inviteToClaimAccount(id, familyId);
  }
}
