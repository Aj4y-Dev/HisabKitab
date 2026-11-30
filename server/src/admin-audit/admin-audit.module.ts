import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAuditLog } from './entities/admin-audit-log.entity';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuditHealthService } from './admin-audit-health.service';
import { AdminAuditInterceptor } from './interceptors/admin-audit.interceptor';
import { AdminAuditExceptionFilter } from './filters/admin-audit-exception.filter';
import { AdminAuditController } from './admin-audit.controller';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AdminAuditLog])],
  controllers: [AdminAuditController],
  providers: [
    AdminAuditService,
    AdminAuditHealthService,
    AdminAuditInterceptor,
    AdminAuditExceptionFilter,
    // Global, not per-controller — both check @AdminRoute() metadata (or
    // the /api/admin/v1 path as a fallback) and no-op for every tenant
    // request, so a new admin controller gets full audit coverage just
    // by carrying @AdminRoute(). Interceptor = success path; filter =
    // every failure, including ones Guards throw before any interceptor
    // runs (see AdminAuditExceptionFilter's own comment for why both are
    // needed).
    { provide: APP_INTERCEPTOR, useClass: AdminAuditInterceptor },
    { provide: APP_FILTER, useClass: AdminAuditExceptionFilter },
  ],
  exports: [
    AdminAuditService,
    AdminAuditHealthService,
    AdminAuditInterceptor,
    TypeOrmModule,
  ],
})
export class AdminAuditModule {}
