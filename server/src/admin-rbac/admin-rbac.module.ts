import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminRole } from './entities/admin-role.entity';
import { AdminRolePermission } from './entities/admin-role-permission.entity';
import { AdminRbacService } from './admin-rbac.service';

// @Global() because AdminPermissionGuard (declared in admin-auth, applied
// on every feature admin controller) needs AdminRbacService — same
// reasoning as the tenant AccessControlModule: a provider injected into a
// guard used across many modules needs to be resolvable from all of them,
// not just the module that happens to declare it.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AdminRole, AdminRolePermission])],
  providers: [AdminRbacService],
  exports: [AdminRbacService, TypeOrmModule],
})
export class AdminRbacModule {}
