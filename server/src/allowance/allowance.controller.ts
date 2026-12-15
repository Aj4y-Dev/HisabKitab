import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AllowanceService } from './allowance.service';
import { CreateAllowanceDto } from './dto/create-allowance.dto';
import { UpdateAllowanceDto } from './dto/update-allowance.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Allowances')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or allowance not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/allowances')
export class AllowanceController {
  constructor(private readonly allowanceService: AllowanceService) {}

  @Post()
  create(@Param('familyId') familyId: string, @Body() dto: CreateAllowanceDto) {
    return this.allowanceService.create(familyId, dto);
  }

  @FamilyPrivacyResource('allowance')
  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.allowanceService.findAllForFamily(familyId);
  }

  @FamilyPrivacyResource('allowance')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.allowanceService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateAllowanceDto,
  ) {
    return this.allowanceService.update(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.allowanceService.remove(id, familyId);
  }
}
