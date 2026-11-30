import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionMeController } from './subscription-me.controller';
import { Subscription } from './entities/subscription.entity';
import { SubscriptionEvent } from './entities/subscription-event.entity';
import { User } from 'src/auth/entities/auth.entity';
import { PlatformAdminGuard } from 'src/auth/guards/platform-admin.guard';
import { PlansModule } from 'src/plans/plans.module';
import { NotificationsModule } from 'src/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Subscription, SubscriptionEvent, User]),
    PlansModule,
    NotificationsModule,
  ],
  controllers: [SubscriptionController, SubscriptionMeController],
  providers: [SubscriptionService, PlatformAdminGuard],
  exports: [SubscriptionService], // needed so AuthModule can call createInitialSubscription
})
export class SubscriptionModule {}
