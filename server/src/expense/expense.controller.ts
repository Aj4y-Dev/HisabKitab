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
import { ExpenseService } from './expense.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { CategorySummaryRowDto } from './dto/category-summary.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';

@ApiTags('Expenses')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or expense not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/expenses')
export class ExpenseController {
  constructor(private readonly expenseService: ExpenseService) {}

  @Post()
  create(
    @Param('businessId') businessId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.expenseService.create(businessId, user.id, dto);
  }

  @Get()
  findAll(
    @Param('businessId') businessId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.expenseService.findAll(businessId, from, to);
  }

  @ApiResponse({ status: 200, type: CategorySummaryRowDto, isArray: true })
  @Get('summary')
  getCategorySummary(
    @Param('businessId') businessId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.expenseService.getCategorySummary(businessId, from, to);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.expenseService.findOne(id, businessId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expenseService.update(id, businessId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.expenseService.remove(id, businessId);
  }
}
