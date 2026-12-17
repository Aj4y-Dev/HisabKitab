import { Global, Module } from '@nestjs/common';
import { PermissionService } from './permissions.service';
import { PermissionController } from './permissions.controller';
import { PermissionCatalogController } from './permission-catalog.controller';
import { MePermissionsController } from './me-permissions.controller';
import { PermissionGuard } from './permission.guard';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Permission } from './entities/permission.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { AccessControlModule } from 'src/common/access-control/access-control.module';

// @Global() so PermissionGuard (referenced by class in @UseGuards(...)
// across many feature controllers — products, invoices, customers, etc.)
// resolves without every one of those modules importing this one, same
// convention as AccessControlModule for BusinessAccessGuard.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Permission, Staff]), AccessControlModule],
  controllers: [
    PermissionController,
    PermissionCatalogController,
    MePermissionsController,
  ],
  providers: [PermissionService, PermissionGuard],
  exports: [PermissionService, PermissionGuard],
})
export class PermissionsModule {}
