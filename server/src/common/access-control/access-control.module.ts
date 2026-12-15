import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Family } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { BusinessAccessService } from './business-access.service';
import { BusinessAccessGuard } from './business-access.guard';
import { StaffAccessGuard } from './staff-access.guard';
import { BusinessRoleGuard } from './business-role.guard';
import { FamilyAccessService } from './family-access.service';
import { FamilyAccessGuard } from './family-access.guard';
import { GoalAccessGuard } from './goal-access.guard';
import { FamilyPrivacyInterceptor } from './family-privacy.interceptor';

/**
 * Shared by every feature module nested under businesses/:businessId (via
 * BusinessAccessGuard) or staff/:staffId (via StaffAccessGuard — resolves
 * staffId to its business, then runs the same check through
 * BusinessAccessService). Add BusinessRoleGuard (+
 * @RequireBusinessRole(...)) on specific routes that need an OWNER/ADMIN-
 * only restriction.
 *
 * @Global() matters here, not just for convenience: a guard referenced by
 * class in @UseGuards() gets resolved by Nest in the context of the
 * CONSUMING controller's module. Without @Global(), Nest tries to
 * re-resolve these guards' own constructor deps inside e.g. SupplierModule
 * instead of reusing the instances already built here — "Nest can't
 * resolve dependencies of the BusinessAccessGuard (?, ...)... available in
 * the SupplierModule module". Marking this module global fixes that: the
 * already-built singletons are reused everywhere instead of being
 * re-instantiated per consuming module.
 *
 * IMPORTANT: every provider that's a constructor dependency of anything
 * in `exports` must ALSO be resolvable from this module's own exports —
 * including ones that come from an *imported* dynamic module.
 * TypeOrmModule.forFeature([Business, Staff]) is in `imports`, which
 * makes its repository tokens (BusinessRepository/StaffRepository)
 * available for THIS module's own providers to inject (that's how
 * BusinessAccessService/StaffAccessGuard get them) — but importing a
 * module never auto-re-exports it to whoever imports *this* module.
 * Without re-exporting TypeOrmModule here too, BusinessRepository/
 * StaffRepository simply aren't part of AccessControlModule's export
 * surface at all, @Global() or not, and any consumer trying to build
 * BusinessAccessService/StaffAccessGuard hits "can't resolve
 * dependencies... available in the XModule module" for the repository.
 * BusinessAccessService itself needed the same explicit re-export
 * treatment (see below) for the exact same reason, one layer up.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Business,
      Staff,
      Family,
      FamilyMember,
      SavingsGoal,
    ]),
  ],
  providers: [
    BusinessAccessService,
    BusinessAccessGuard,
    StaffAccessGuard,
    BusinessRoleGuard,
    FamilyAccessService,
    FamilyAccessGuard,
    GoalAccessGuard,
    // Global (APP_INTERCEPTOR, not just a provider here) so
    // @FamilyPrivacyResource(...) works on any controller without that
    // controller's own module needing to import/register anything —
    // same registration pattern as APP_GUARD/APP_PIPE in AppModule. A
    // genuine no-op on every route that isn't decorated with it.
    { provide: APP_INTERCEPTOR, useClass: FamilyPrivacyInterceptor },
  ],
  exports: [
    TypeOrmModule,
    BusinessAccessService,
    BusinessAccessGuard,
    StaffAccessGuard,
    BusinessRoleGuard,
    FamilyAccessService,
    FamilyAccessGuard,
    GoalAccessGuard,
  ],
})
export class AccessControlModule {}
