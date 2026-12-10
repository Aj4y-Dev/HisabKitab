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
import { CategoryService } from './category.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { CategoryQueryDto } from './dto/category-query.dto';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { Category } from './entities/category.entity';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

@ApiTags('Categories')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or category not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @UseGuards(PermissionGuard)
  @RequiresPermission('categories', 'create')
  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.categoryService.create(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('categories', 'view')
  @ApiPaginatedResponse(Category)
  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: CategoryQueryDto,
  ) {
    if (query.tree === 'true') {
      // Tree view is inherently small/bounded (top-level + direct
      // children) — not paginated.
      return this.categoryService.findTree(businessId);
    }
    return this.categoryService.findAll(businessId, query);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('categories', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.categoryService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('categories', 'edit')
  @ApiResponse({
    status: 400,
    description: 'Invalid parent (self/cycle/not found)',
  })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoryService.update(id, businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('categories', 'delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.categoryService.remove(id, businessId);
  }
}
