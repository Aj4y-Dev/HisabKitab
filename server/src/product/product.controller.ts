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
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { ProductQueryDto } from './dto/product-query.dto';

@UseGuards(BusinessAccessGuard)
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
    @Query() query: ProductQueryDto,
  ) {
    if (query.lowStock === 'true') {
      return this.productService.findLowStock(businessId, query);
    }
    return this.productService.findAll(businessId, query);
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

  // Removed: POST :id/stock-in and POST :id/stock-out. Use
  // POST businesses/:businessId/products/:productId/stock-transactions/stock-in
  // and .../stock-out instead (StockTransactionController) — same request
  // body shape ({ quantity, reason }), but now row-locked and ledgered.
}
