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
import { CategoryService } from './category.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { CategoryQueryDto } from './dto/category-query.dto';

@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.categoryService.create(businessId, dto);
  }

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

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.categoryService.findOne(id, businessId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoryService.update(id, businessId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.categoryService.remove(id, businessId);
  }
}
