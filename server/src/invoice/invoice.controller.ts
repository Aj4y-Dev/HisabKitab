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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceStatusDto } from './dto/update-invoice.dto';
import { InvoiceQueryDto } from './dto/invoice-query.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { Invoice } from './entities/invoice.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Invoices')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or invoice not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @UseGuards(EntitlementGuard, PermissionGuard)
  @RequiresEntitlement(ResourceType.INVOICE_MONTHLY)
  @RequiresPermission('invoices', 'create')
  @ApiOperation({
    summary: 'Create an invoice with line items',
    description:
      'Prices, tax, and totals are computed server-side from each ' +
      "product's current sellingPrice/taxRate — never from client-supplied " +
      'unit prices — then stock is deducted per line and, for a CREDIT ' +
      "invoice, a khata CREDIT_SALE entry is written against the " +
      'customer. All of this (invoice + items + stock + khata) commits ' +
      'in a single transaction. Non-credit invoices are created already ' +
      'PAID (amountPaid = total); CREDIT invoices are created ISSUED ' +
      'with amountPaid = 0 until a linked khata payment arrives (see ' +
      'POST .../khata/payment).',
  })
  @ApiResponse({
    status: 400,
    description:
      'Credit invoice without a customer, insufficient stock, or discount exceeds subtotal+tax',
  })
  @ApiResponse({ status: 409, description: 'Invoice number collision — retry' })
  @Post()
  create(
    @Param('businessId') businessId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoiceService.create(businessId, user.id, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('invoices', 'view')
  @ApiPaginatedResponse(Invoice)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: InvoiceQueryDto,
  ) {
    return this.invoiceService.findAll(businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('invoices', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.invoiceService.findOne(id, businessId);
  }

  @ApiOperation({
    summary: 'Change an invoice status',
    description:
      'Transitions are restricted by the lifecycle table (DRAFT -> ' +
      'ISSUED/CANCELLED; ISSUED/PARTIALLY_PAID -> PAID/CANCELLED; PAID and ' +
      'CANCELLED are terminal). Transitioning to CANCELLED has side ' +
      "effects, all within one transaction: every line's stock is " +
      'restocked (a RETURN stock transaction per line), and for a credit ' +
      "invoice, a khata ADJUSTMENT reverses whatever portion of the " +
      "invoice's total is still unpaid.",
  })
  @UseGuards(PermissionGuard)
  @RequiresPermission('invoices', 'edit')
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateInvoiceStatusDto,
  ) {
    return this.invoiceService.updateStatus(id, businessId, dto.status);
  }
}
