import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { AdminWorkspacesController } from './admin-workspaces.controller';
import { AdminWorkspacesService } from './admin-workspaces.service';

@Module({
  imports: [TypeOrmModule.forFeature([Business, Family])],
  controllers: [AdminWorkspacesController],
  providers: [AdminWorkspacesService],
})
export class AdminWorkspacesModule {}
