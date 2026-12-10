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
import { PurchaseService } from './purchase.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { UpdatePurchaseStatusDto } from './dto/update-purchase.dto';
import { RecordPurchasePaymentDto } from './dto/record-purchase-payment.dto';
import { PurchaseQueryDto } from './dto/purchase-query.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { Purchase } from './entities/purchase.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Purchases')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or purchase not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/purchases')
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'create')
  @ApiResponse({
    status: 400,
    description:
      'Discount exceeds subtotal+tax, or initial payment exceeds the total',
  })
  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.purchaseService.create(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'view')
  @ApiPaginatedResponse(Purchase)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: PurchaseQueryDto,
  ) {
    return this.purchaseService.findAll(businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.purchaseService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'edit')
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdatePurchaseStatusDto,
  ) {
    return this.purchaseService.updateStatus(id, businessId, dto.status);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('purchases', 'edit')
  @ApiResponse({
    status: 400,
    description: 'Already fully paid, or payment exceeds the remaining balance',
  })
  @Post(':id/payments')
  recordPayment(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordPurchasePaymentDto,
  ) {
    return this.purchaseService.recordPayment(id, businessId, dto.amount);
  }
}
