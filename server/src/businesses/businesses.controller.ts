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
import { BusinessService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';

@Controller('businesses')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post()
  create(@Req() req, @Body() dto: CreateBusinessDto) {
    const accountId = req.user.id; // adjust to whatever your JwtPayload/RequestUser calls it (id / sub / userId)
    return this.businessService.create(accountId, dto);
  }

  @Get()
  findAll(@Req() req) {
    const accountId = req.user.id;
    return this.businessService.findAll(accountId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req) {
    const accountId = req.user.id;
    return this.businessService.findOne(id, accountId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBusinessDto, @Req() req) {
    const accountId = req.user.id;
    return this.businessService.update(id, accountId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Req() req) {
    const accountId = req.user.id;
    return this.businessService.remove(id, accountId);
  }
}
