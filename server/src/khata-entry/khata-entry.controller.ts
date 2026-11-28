import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { KhataService } from './khata-entry.service';
import { RecordEntryDto } from './dto/record-entry.dto';
import { RecordAdjustmentDto } from './dto/record-adjustment.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/customers/:customerId/khata')
export class KhataController {
  constructor(private readonly khataService: KhataService) {}

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.khataService.findAllForCustomer(customerId, businessId, query);
  }

  @Post('credit-sale')
  recordCreditSale(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Body() dto: RecordEntryDto,
  ) {
    return this.khataService.recordCreditSale(
      customerId,
      businessId,
      dto.amount,
      dto.referenceId,
      dto.notes,
    );
  }

  @Post('payment')
  recordPayment(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Body() dto: RecordEntryDto,
  ) {
    return this.khataService.recordPayment(
      customerId,
      businessId,
      dto.amount,
      dto.referenceId,
      dto.notes,
    );
  }

  @Post('refund')
  recordRefund(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Body() dto: RecordEntryDto,
  ) {
    return this.khataService.recordRefund(
      customerId,
      businessId,
      dto.amount,
      dto.referenceId,
      dto.notes,
    );
  }

  @Post('adjustment')
  recordAdjustment(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Body() dto: RecordAdjustmentDto,
  ) {
    return this.khataService.recordAdjustment(
      customerId,
      businessId,
      dto.amount,
      dto.notes,
    );
  }
}
