import { Module } from '@nestjs/common';
import { FamilyMembersService } from './family-members.service';
import { FamilyMembersController } from './family-members.controller';
import { FamilyMember } from './entities/family-member.entity';
import { Family } from 'src/families/entities/family.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from 'src/common/mail/mail.module';

@Module({
  imports: [TypeOrmModule.forFeature([FamilyMember, Family]), MailModule],
  controllers: [FamilyMembersController],
  providers: [FamilyMembersService],
  exports: [FamilyMembersService],
})
export class FamilyMembersModule {}
