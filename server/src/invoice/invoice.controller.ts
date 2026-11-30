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
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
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

  @UseGuards(EntitlementGuard)
  @RequiresEntitlement(ResourceType.INVOICE_MONTHLY)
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

  @ApiPaginatedResponse(Invoice)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: InvoiceQueryDto,
  ) {
    return this.invoiceService.findAll(businessId, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.invoiceService.findOne(id, businessId);
  }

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
