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
import { AllowanceService } from './allowance.service';
import { CreateAllowanceDto } from './dto/create-allowance.dto';
import { UpdateAllowanceDto } from './dto/update-allowance.dto';

@Controller('families/:familyId/allowances')
export class AllowanceController {
  constructor(private readonly allowanceService: AllowanceService) {}

  @Post()
  create(@Param('familyId') familyId: string, @Body() dto: CreateAllowanceDto) {
    return this.allowanceService.create(familyId, dto);
  }

  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.allowanceService.findAllForFamily(familyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.allowanceService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateAllowanceDto,
  ) {
    return this.allowanceService.update(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.allowanceService.remove(id, familyId);
  }
}
