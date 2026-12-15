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
import { BillService } from './bill.service';
import { CreateBillDto } from './dto/create-bill.dto';
import { UpdateBillDto } from './dto/update-bill.dto';
import { MarkBillPaidDto } from './dto/mark-bill-paid.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Bills')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or bill not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/bills')
export class BillController {
  constructor(private readonly billService: BillService) {}

  @Post()
  create(@Param('familyId') familyId: string, @Body() dto: CreateBillDto) {
    return this.billService.create(familyId, dto);
  }

  @FamilyPrivacyResource('bill')
  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.billService.findAllForFamily(familyId);
  }

  @FamilyPrivacyResource('bill')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.billService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateBillDto,
  ) {
    return this.billService.update(id, familyId, dto);
  }

  @Post(':id/mark-paid')
  markAsPaid(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: MarkBillPaidDto,
  ) {
    return this.billService.markAsPaid(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.billService.remove(id, familyId);
  }
}
