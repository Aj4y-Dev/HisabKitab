import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from 'src/admin-auth/guards/admin-jwt.guard';
import { AdminPermissionGuard } from 'src/admin-auth/guards/admin-permission.guard';
import { AdminPermission } from 'src/admin-auth/decorators/admin-permission.decorator';
import { AdminAuditTarget } from 'src/admin-audit/decorators/admin-audit-target.decorator';
import { Plan } from 'src/plans/entities/plan.entity';
import { AdminPlansService } from './admin-plans.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

// Permission resource is 'plans' — list/read seeded for BILLING;
// update/create/deactivate are NOT granted to any role in
// scripts/seed-admin-rbac.ts beyond SUPER_ADMIN's '*':'*' wildcard —
// changing the plan catalog itself is deliberately more restricted
// than day-to-day billing actions on individual subscriptions.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@AdminAuditTarget({ entity: Plan })
@ApiTags('Admin Plans')
@Controller('api/admin/v1/plans')
export class AdminPlansController {
  constructor(private readonly adminPlansService: AdminPlansService) {}

  @ApiBearerAuth()
  @AdminPermission('plans:list')
  @ApiOperation({ summary: 'List every plan with its entitlements' })
  @Get()
  findAll() {
    return this.adminPlansService.findAll();
  }

  @ApiBearerAuth()
  @AdminPermission('plans:read')
  @ApiOperation({ summary: 'Plan detail — entitlements and features' })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminPlansService.findOne(id);
  }

  @ApiBearerAuth()
  @AdminPermission('plans:create')
  @ApiOperation({ summary: 'Create a new plan' })
  @ApiResponse({
    status: 409,
    description: 'A plan of this type already exists',
  })
  @Post()
  create(@Body() dto: CreatePlanDto) {
    return this.adminPlansService.create(dto);
  }

  @ApiBearerAuth()
  @AdminPermission('plans:update')
  @ApiOperation({ summary: 'Update prices and/or entitlements/features' })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.adminPlansService.update(id, dto);
  }

  @ApiBearerAuth()
  @AdminPermission('plans:deactivate')
  @ApiOperation({
    summary: 'Deactivate a plan — refused if any subscription still uses it',
  })
  @ApiResponse({
    status: 400,
    description: 'Plan is still in use by at least one subscription',
  })
  @Post(':id/deactivate')
  deactivate(@Param('id') id: string) {
    return this.adminPlansService.deactivate(id);
  }
}
