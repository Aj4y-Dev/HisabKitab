import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FamilyService } from './families.service';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { ResourceType, FeatureKey } from 'src/plans/enums';

@UseGuards(FeatureGuard)
@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Families')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({ status: 404, description: 'Family not found' })
@ApiResponse({
  status: 403,
  description: 'Family module not in plan (code FEATURE_NOT_IN_PLAN)',
})
@Controller('families')
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}

  @UseGuards(EntitlementGuard)
  @RequiresEntitlement(ResourceType.FAMILY)
  @ApiResponse({
    status: 403,
    description: "Plan limit reached for 'family' (code PLAN_LIMIT_REACHED)",
  })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFamilyDto) {
    return this.familyService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.familyService.findAll(user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.familyService.findOne(id, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateFamilyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.familyService.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.familyService.remove(id, user.id);
  }
}
