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
import { ProductService } from './product.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';

@Controller('businesses/:businessId/products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.productService.create(businessId, dto);
  }

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query('lowStock') lowStock?: string,
  ) {
    if (lowStock === 'true') {
      return this.productService.findLowStock(businessId);
    }
    return this.productService.findAll(businessId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.productService.findOne(id, businessId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productService.update(id, businessId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.productService.remove(id, businessId);
  }

  @Post(':id/stock-in')
  recordStockIn(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.productService.recordStockIn(id, businessId, dto.quantity);
  }

  @Post(':id/stock-out')
  recordStockOut(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.productService.recordStockOut(id, businessId, dto.quantity);
  }
}
