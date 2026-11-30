import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FamilyIncomeService } from './family-income.service';
import { CreateFamilyIncomeDto } from './dto/create-family-income.dto';
import { UpdateFamilyIncomeDto } from './dto/update-family-income.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Family Income')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or income record not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/incomes')
export class FamilyIncomeController {
  constructor(private readonly familyIncomeService: FamilyIncomeService) {}

  @Post()
  create(
    @Param('familyId') familyId: string,
    @Body() dto: CreateFamilyIncomeDto,
  ) {
    return this.familyIncomeService.create(familyId, dto);
  }

  @Get()
  findAll(
    @Param('familyId') familyId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.familyIncomeService.findAllForFamily(familyId, from, to);
  }

  @RequiresFeature(FeatureKey.REPORTS)
  @Get('summary')
  getMemberSummary(
    @Param('familyId') familyId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.familyIncomeService.getMemberSummary(familyId, from, to);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyIncomeService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateFamilyIncomeDto,
  ) {
    return this.familyIncomeService.update(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyIncomeService.remove(id, familyId);
  }
}
