import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { Subscription } from './entities/subscription.entity';
import { User } from 'src/auth/entities/auth.entity';
import { PlatformAdminGuard } from 'src/auth/guards/platform-admin.guard';

@Module({
  imports: [TypeOrmModule.forFeature([Subscription, User])],
  controllers: [SubscriptionController],
  providers: [SubscriptionService, PlatformAdminGuard],
  exports: [SubscriptionService], // needed so AuthModule can call createInitialSubscription
})
export class SubscriptionModule {}
