import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { SubscriptionEvent } from 'src/subscription/entities/subscription-event.entity';
import { Payment } from 'src/payments/entities/payment.entity';
import { PlansModule } from 'src/plans/plans.module';
import { AdminSubscriptionsController } from './admin-subscriptions.controller';
import { AdminSubscriptionsService } from './admin-subscriptions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Subscription, SubscriptionEvent, Payment]),
    PlansModule,
  ],
  controllers: [AdminSubscriptionsController],
  providers: [AdminSubscriptionsService],
})
export class AdminSubscriptionsModule {}
