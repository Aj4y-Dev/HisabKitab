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
import { LoanService } from './loan.service';
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { RecordLoanPaymentDto } from './dto/record-loan-payment.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Loans')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or loan not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/loans')
export class LoanController {
  constructor(private readonly loanService: LoanService) {}

  @Post()
  create(@Param('familyId') familyId: string, @Body() dto: CreateLoanDto) {
    return this.loanService.create(familyId, dto);
  }

  @FamilyPrivacyResource('loan')
  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.loanService.findAllForFamily(familyId);
  }

  @FamilyPrivacyResource('loan')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.loanService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateLoanDto,
  ) {
    return this.loanService.update(id, familyId, dto);
  }

  @Post(':id/payments')
  recordPayment(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: RecordLoanPaymentDto,
  ) {
    return this.loanService.recordPayment(id, familyId, dto.amount);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.loanService.remove(id, familyId);
  }
}
