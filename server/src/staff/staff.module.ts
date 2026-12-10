import { Module } from '@nestjs/common';
import { StaffService } from './staff.service';
import { StaffController } from './staff.controller';
import { StaffInviteController } from './staff-invite.controller';
import { Staff } from './entities/staff.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessControlModule } from 'src/common/access-control/access-control.module';
import { PermissionsModule } from 'src/permissions/permissions.module';
import { MailModule } from 'src/common/mail/mail.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Staff]),
    AccessControlModule,
    PermissionsModule,
    MailModule,
  ],
  controllers: [StaffController, StaffInviteController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
