import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InviteService } from './invite.service';
import { InviteController } from './invite.controller';
import { Staff } from 'src/staff/entities/staff.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { User } from 'src/auth/entities/auth.entity';
import { StaffModule } from 'src/staff/staff.module';
import { FamilyMembersModule } from 'src/family-members/family-members.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Staff, FamilyMember, User]),
    StaffModule,
    FamilyMembersModule,
  ],
  controllers: [InviteController],
  providers: [InviteService],
})
export class InviteModule {}
