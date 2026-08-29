import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceStatusDto } from './dto/update-invoice.dto';

@Controller('businesses/:businessId/invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @Req() req,
    @Body() dto: CreateInvoiceDto,
  ) {
    const createdBy = req.user.id; // adjust to match your JwtPayload field
    return this.invoiceService.create(businessId, createdBy, dto);
  }

  @Get()
  findAll(@Param('businessId') businessId: string) {
    return this.invoiceService.findAll(businessId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.invoiceService.findOne(id, businessId);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateInvoiceStatusDto,
  ) {
    return this.invoiceService.updateStatus(id, businessId, dto.status);
  }
}
