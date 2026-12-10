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
import { ProductService } from './product.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';
import { ProductQueryDto } from './dto/product-query.dto';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { Product } from './entities/product.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Products')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or product not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @UseGuards(EntitlementGuard, PermissionGuard)
  @RequiresEntitlement(ResourceType.PRODUCT)
  @RequiresPermission('products', 'create')
  @ApiResponse({
    status: 409,
    description: 'SKU already exists for this business',
  })
  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.productService.create(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('products', 'view')
  @ApiPaginatedResponse(Product)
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

  @UseGuards(PermissionGuard)
  @RequiresPermission('products', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.productService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('products', 'edit')
  @ApiResponse({
    status: 409,
    description: 'SKU already exists for this business',
  })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productService.update(id, businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('products', 'delete')
  @ApiResponse({
    status: 409,
    description:
      'Product has existing stock, invoice, or purchase history — ' +
      'deactivate it instead (set status INACTIVE via PATCH) rather than deleting',
  })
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
