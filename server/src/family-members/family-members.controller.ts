import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';

import { FamilyMembersService } from './family-members.service';
import { CreateFamilyMemberDto } from './dto/create-family-member.dto';
import { UpdateFamilyMemberDto } from './dto/update-family-member.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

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

  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.familyMembersService.findAll(familyId);
  }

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
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyMembersService.remove(id, familyId);
  }
}
