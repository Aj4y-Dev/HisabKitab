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
import { SupplierService } from './supplier.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { RecordSupplierAdjustmentDto } from './dto/record-adjustment.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

// POST :id/purchases and POST :id/payments were removed from here — they
// were raw ledger-mutation endpoints decoupled from any real Purchase
// record (no purchaseId/reference required), letting any caller corrupt
// a supplier's balance independent of actual purchase history.
// PurchaseService now calls SupplierService.recordPurchase/recordPayment
// directly (internal, transaction-joined) instead of over HTTP.
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/suppliers')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateSupplierDto,
  ) {
    return this.supplierService.create(businessId, dto);
  }

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.supplierService.findAll(businessId, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.supplierService.findOne(id, businessId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.supplierService.update(id, businessId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.supplierService.remove(id, businessId);
  }

  // Manual balance correction — requires a reason and OWNER/ADMIN role.
  // Not a substitute for the normal purchase/payment flow (which
  // PurchaseService drives internally); this is for genuine corrections.
  @UseGuards(BusinessRoleGuard)
  @RequireBusinessRole('OWNER', 'ADMIN')
  @Post(':id/adjustment')
  recordAdjustment(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordSupplierAdjustmentDto,
  ) {
    return this.supplierService.recordAdjustment(
      id,
      businessId,
      dto.amount,
      dto.reason,
    );
  }
}
