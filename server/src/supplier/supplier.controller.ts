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
import { SupplierService } from './supplier.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { RecordSupplierAdjustmentDto } from './dto/record-adjustment.dto';
import { SupplierLedgerEntryDto } from './dto/supplier-ledger-entry.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { Supplier } from './entities/supplier.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

// POST :id/purchases and POST :id/payments were removed from here — they
// were raw ledger-mutation endpoints decoupled from any real Purchase
// record (no purchaseId/reference required), letting any caller corrupt
// a supplier's balance independent of actual purchase history.
// PurchaseService now calls SupplierService.recordPurchase/recordPayment
// directly (internal, transaction-joined) instead of over HTTP.
@ApiTags('Suppliers')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or supplier not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/suppliers')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'create')
  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateSupplierDto,
  ) {
    return this.supplierService.create(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'view')
  @ApiPaginatedResponse(Supplier)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.supplierService.findAll(businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.supplierService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'view')
  @ApiPaginatedResponse(SupplierLedgerEntryDto)
  @Get(':id/ledger')
  findLedger(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.supplierService.findLedger(id, businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'edit')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.supplierService.update(id, businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('suppliers', 'delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.supplierService.remove(id, businessId);
  }

  // Manual balance correction — requires a reason and OWNER/ADMIN role.
  // Not a substitute for the normal purchase/payment flow (which
  // PurchaseService drives internally); this is for genuine corrections.
  @ApiResponse({
    status: 403,
    description: 'Requires the OWNER or ADMIN business role',
  })
  @ApiResponse({ status: 400, description: 'Adjustment amount cannot be zero' })
  @UseGuards(BusinessRoleGuard, PermissionGuard)
  @RequireBusinessRole('OWNER', 'ADMIN')
  @RequiresPermission('suppliers', 'edit')
  @Post(':id/adjustment')
  @HttpCode(HttpStatus.NO_CONTENT)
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
