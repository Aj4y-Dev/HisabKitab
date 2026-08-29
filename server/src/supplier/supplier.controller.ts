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
import { SupplierService } from './supplier.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { RecordTransactionDto } from './dto/record-transaction.dto';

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
  findAll(@Param('businessId') businessId: string) {
    return this.supplierService.findAll(businessId);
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

  @Post(':id/purchases')
  recordPurchase(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordTransactionDto,
  ) {
    return this.supplierService.recordPurchase(id, businessId, dto.amount);
  }

  @Post(':id/payments')
  recordPayment(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: RecordTransactionDto,
  ) {
    return this.supplierService.recordPayment(id, businessId, dto.amount);
  }
}
