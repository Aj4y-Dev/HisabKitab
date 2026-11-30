import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { User } from 'src/auth/entities/auth.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AdminWorkspacesController } from './admin-workspaces.controller';
import { AdminWorkspacesService } from './admin-workspaces.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Business,
      Family,
      User,
      Subscription,
      Staff,
      Product,
      Invoice,
      FamilyMember,
    ]),
  ],
  controllers: [AdminWorkspacesController],
  providers: [AdminWorkspacesService],
})
export class AdminWorkspacesModule {}
