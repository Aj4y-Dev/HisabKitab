import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { KhataService } from './khata-entry.service';
import { RecordEntryDto } from './dto/record-entry.dto';
import { RecordAdjustmentDto } from './dto/record-adjustment.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { KhataEntry } from './entities/khata-entry.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Khata Entries')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or customer not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/customers/:customerId/khata')
export class KhataController {
  constructor(private readonly khataService: KhataService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('khata', 'view')
  @ApiPaginatedResponse(KhataEntry)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.khataService.findAllForCustomer(customerId, businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('khata', 'create')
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

  @ApiResponse({
    status: 400,
    description:
      'referenceId resolves to an invoice that is cancelled/draft/already ' +
      'paid in full, or the amount exceeds what is still due on it',
  })
  @UseGuards(PermissionGuard)
  @RequiresPermission('khata', 'create')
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

  @UseGuards(PermissionGuard)
  @RequiresPermission('khata', 'create')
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

  @UseGuards(PermissionGuard)
  @RequiresPermission('khata', 'create')
  @ApiResponse({ status: 400, description: 'Adjustment amount cannot be zero' })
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
