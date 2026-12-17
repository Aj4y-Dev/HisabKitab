import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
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
import { Payment } from 'src/payments/entities/payment.entity';
import { AdminPaymentsService } from './admin-payments.service';
import { AdminPaymentQueryDto } from './dto/admin-payment-query.dto';
import { MarkRefundedDto } from './dto/mark-refunded.dto';

// Permission resource is 'payments' — already seeded for BILLING
// (payments:list/read/refund) in scripts/seed-admin-rbac.ts;
// SUPER_ADMIN's '*':'*' wildcard covers it too.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@AdminAuditTarget({ entity: Payment })
@ApiTags('Admin Payments')
@Controller('api/admin/v1/payments')
export class AdminPaymentsController {
  constructor(private readonly adminPaymentsService: AdminPaymentsService) {}

  @ApiBearerAuth()
  @AdminPermission('payments:list')
  @ApiOperation({ summary: 'List payments (filtered, paginated)' })
  @Get()
  findAll(@Query() query: AdminPaymentQueryDto) {
    return this.adminPaymentsService.findAll(query);
  }

  @ApiBearerAuth()
  @AdminPermission('payments:read')
  @ApiOperation({ summary: 'Payment detail' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminPaymentsService.findOne(id);
  }

  @ApiBearerAuth()
  @AdminPermission('payments:refund')
  @ApiOperation({ summary: 'Mark a COMPLETED payment as refunded' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  @ApiResponse({
    status: 400,
    description: 'Only a COMPLETED payment can be refunded',
  })
  @Post(':id/mark-refunded')
  markRefunded(@Param('id') id: string, @Body() dto: MarkRefundedDto) {
    return this.adminPaymentsService.markRefunded(
      id,
      dto.reason,
      dto.keepAccess ?? false,
    );
  }
}
