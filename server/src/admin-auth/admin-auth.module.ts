import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigType } from '@nestjs/config';
import adminJwtConfig from 'src/config/admin-jwt.config';
import { PlatformAdmin } from './entities/platform-admin.entity';
import { AdminSession } from './entities/admin-session.entity';
import { AdminAuthService } from './admin-auth.service';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAccessTokenStrategy } from './strategies/admin-access-token.strategy';
import { AdminRefreshTokenStrategy } from './strategies/admin-refresh-token.strategy';
import { AdminMfaPendingTokenStrategy } from './strategies/admin-mfa-pending-token.strategy';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlatformAdmin, AdminSession]),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [adminJwtConfig.KEY],
      useFactory: (config: ConfigType<typeof adminJwtConfig>) => ({
        secret: config.accessSecret,
        signOptions: {
          expiresIn: config.accessExpiresIn,
          algorithm: 'HS256',
        },
      }),
    }),
  ],
  controllers: [AdminAuthController],
  providers: [
    AdminAuthService,
    AdminAccessTokenStrategy,
    AdminRefreshTokenStrategy,
    AdminMfaPendingTokenStrategy,
  ],
  // Exported so a later phase (e.g. impersonation, or admin seed/legacy
  // migration CLI wiring) can reuse AdminAuthService without duplicating
  // its TypeOrmModule.forFeature imports.
  exports: [AdminAuthService, TypeOrmModule],
})
export class AdminAuthModule {}
