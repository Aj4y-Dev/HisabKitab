import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PurchaseService } from './purchase.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseStatusDto } from './dto/update-purchase.dto';
import { RecordPurchasePaymentDto } from './dto/record-purchase-payment.dto';
import { PurchaseQueryDto } from './dto/purchase-query.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';

@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/purchases')
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.purchaseService.create(businessId, dto);
  }

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: PurchaseQueryDto,
  ) {
    return this.purchaseService.findAll(businessId, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.purchaseService.findOne(id, businessId);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdatePurchaseStatusDto,
  ) {
    return this.purchaseService.updateStatus(id, businessId, dto.status);
  }

  @Post(':id/payments')
  recordPayment(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordPurchasePaymentDto,
  ) {
    return this.purchaseService.recordPayment(id, businessId, dto.amount);
  }
}
