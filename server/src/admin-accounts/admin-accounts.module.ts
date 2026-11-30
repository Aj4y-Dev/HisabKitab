import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from 'src/auth/entities/auth.entity';
import { AccountSession } from 'src/auth/entities/account-session.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { SubscriptionEvent } from 'src/subscription/entities/subscription-event.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminAccountsService } from './admin-accounts.service';
import { AuthModule } from 'src/auth/auth.module';
import { NotificationsModule } from 'src/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      AccountSession,
      Business,
      Family,
      Subscription,
      SubscriptionEvent,
      AuditLog,
      Staff,
      Product,
      FamilyMember,
    ]),
    AuthModule,
    NotificationsModule,
  ],
  controllers: [AdminAccountsController],
  providers: [AdminAccountsService],
  exports: [AdminAccountsService],
})
export class AdminAccountsModule {}
