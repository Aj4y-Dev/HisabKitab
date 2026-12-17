import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthService } from './auth.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/auth.entity';
import { EmalOtp } from './entities/email-otp.entity';
import { AccountSession } from './entities/account-session.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AuthController } from './auth.controller';
import { AccessTokenStrategy } from './strategies/access-token.strategy';
import { RefreshTokenStrategy } from './strategies/refresh-token.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AccountStatusService } from './account-status.service';
import { AccountStatusGuard } from './account-status.guard';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MailModule } from 'src/common/mail/mail.module';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { SubscriptionModule } from 'src/subscription/subscription.module';
import { ConfigModule, ConfigType } from '@nestjs/config';
import jwtConfig from 'src/config/jwt.config';
import { TenantSecurityEventsService } from './tenant-security-events.service';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      EmalOtp,
      AccountSession,
      Business,
      Family,
      Staff,
      FamilyMember,
    ]),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [jwtConfig.KEY],

      useFactory: (config: ConfigType<typeof jwtConfig>) => ({
        secret: config.accessSecret,
        signOptions: {
          expiresIn: config.accessExpiresIn,
          algorithm: 'HS256',
        },
      }),
    }),
    MailModule,
    NotificationsModule,
    SubscriptionModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TenantSecurityEventsService,
    AccountStatusService,
    AccessTokenStrategy,
    RefreshTokenStrategy,
    // Global auth gate — every route requires a valid access token unless
    // marked @Public(). See JwtAuthGuard for the allow-list mechanism.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Runs AFTER JwtAuthGuard (registration order matters for multiple
    // APP_GUARDs) — reads request.user (just populated by the strategy
    // above) and blocks a revoked session or suspended account within
    // ~30s instead of waiting for the access token to naturally expire.
    { provide: APP_GUARD, useClass: AccountStatusGuard },
  ],
  // AuthService exported so AdminAccountsService (Phase 5) can reuse
  // forgetPassword/resendCode for the admin-triggered
  // send-password-reset/resend-verification actions, rather than
  // duplicating that logic.
  exports: [TypeOrmModule, AuthService],
})
export class AuthModule {}
