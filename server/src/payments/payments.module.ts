import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { User } from 'src/auth/entities/auth.entity';
import { PaymentsService } from './payments.service';
import { CheckoutController } from './checkout.controller';
import { CallbackController } from './callback.controller';
import { EsewaGatewayService } from './gateways/esewa-gateway.service';
import { KhaltiGatewayService } from './gateways/khalti-gateway.service';
import { PlansModule } from 'src/plans/plans.module';
import { SubscriptionModule } from 'src/subscription/subscription.module';
import { NotificationsModule } from 'src/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, User]),
    PlansModule,
    SubscriptionModule,
    NotificationsModule,
  ],
  controllers: [CheckoutController, CallbackController],
  providers: [PaymentsService, EsewaGatewayService, KhaltiGatewayService],
  exports: [PaymentsService, TypeOrmModule],
})
export class PaymentsModule {}
