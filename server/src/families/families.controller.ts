import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FamilyService } from './families.service';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';

@Controller('families')
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}

  @Post()
  create(@Req() req, @Body() dto: CreateFamilyDto) {
    const accountId = req.user.id;
    return this.familyService.create(accountId, dto);
  }

  @Get()
  findAll(@Req() req) {
    const accountId = req.user.id;
    return this.familyService.findAll(accountId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req) {
    const accountId = req.user.id;
    return this.familyService.findOne(id, accountId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFamilyDto, @Req() req) {
    const accountId = req.user.id;
    return this.familyService.update(id, accountId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Req() req) {
    const accountId = req.user.id;
    return this.familyService.remove(id, accountId);
  }
}
