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
import { CustomerService } from './customer.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { RecordTransactionDto } from './dto/record-transaction.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

// Nested under /businesses/:businessId/customers — BusinessAccessGuard
// confirms the caller owns/manages :businessId before any handler runs.
@ApiTags('Customers')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or customer not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/customers')
export class CustomerController {
  constructor(private readonly customerService: CustomerService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'create')
  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customerService.create(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'view')
  @Get()
  findAll(@Param('businessId') businessId: string) {
    return this.customerService.findAll(businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.customerService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'edit')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customerService.update(id, businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.customerService.remove(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'edit')
  @Post(':id/purchases')
  @HttpCode(HttpStatus.NO_CONTENT)
  recordPurchase(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordTransactionDto,
  ) {
    return this.customerService.recordPurchase(id, businessId, dto.amount);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'edit')
  @Post(':id/credit-purchases')
  @HttpCode(HttpStatus.NO_CONTENT)
  recordCreditPurchase(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordTransactionDto,
  ) {
    return this.customerService.recordCreditPurchase(
      id,
      businessId,
      dto.amount,
    );
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('customers', 'edit')
  @Post(':id/payments')
  @HttpCode(HttpStatus.NO_CONTENT)
  recordPayment(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordTransactionDto,
  ) {
    return this.customerService.recordPayment(id, businessId, dto.amount);
  }
}
