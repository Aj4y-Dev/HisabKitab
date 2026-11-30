import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformAdmin } from 'src/admin-auth/entities/platform-admin.entity';
import { AdminSession } from 'src/admin-auth/entities/admin-session.entity';
import { AdminRole } from 'src/admin-rbac/entities/admin-role.entity';
import { AdminAuthModule } from 'src/admin-auth/admin-auth.module';
import { MailModule } from 'src/common/mail/mail.module';
import { AdminManagementController } from './admin-management.controller';
import { AdminManagementService } from './admin-management.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlatformAdmin, AdminSession, AdminRole]),
    AdminAuthModule,
    MailModule,
  ],
  controllers: [AdminManagementController],
  providers: [AdminManagementService],
})
export class AdminManagementModule {}
