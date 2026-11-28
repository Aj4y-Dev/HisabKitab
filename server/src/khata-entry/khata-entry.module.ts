import { Module } from '@nestjs/common';
import { KhataService } from './khata-entry.service';
import { KhataController } from './khata-entry.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KhataEntry } from './entities/khata-entry.entity';
import { AccessControlModule } from 'src/common/access-control/access-control.module';

@Module({
  imports: [TypeOrmModule.forFeature([KhataEntry]), AccessControlModule],
  controllers: [KhataController],
  providers: [KhataService],
  exports: [KhataService],
})
export class KhataEntryModule {}
