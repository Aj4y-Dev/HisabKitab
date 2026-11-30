import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';

@ApiTags('Businesses')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({ status: 404, description: 'Business not found' })
@Controller('businesses')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @UseGuards(EntitlementGuard)
  @RequiresEntitlement(ResourceType.BUSINESS)
  @ApiResponse({
    status: 403,
    description: "Plan limit reached for 'business' (code PLAN_LIMIT_REACHED)",
  })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBusinessDto) {
    return this.businessService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.businessService.findAll(user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.businessService.findOne(id, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBusinessDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.businessService.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.businessService.remove(id, user.id);
  }
}
