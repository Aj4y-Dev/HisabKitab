import { Module } from '@nestjs/common';
import { KhataService } from './khata-entry.service';
import { KhataController } from './khata-entry.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KhataEntry } from './entities/khata-entry.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KhataEntry])],
  controllers: [KhataController],
  providers: [KhataService],
  exports: [KhataService],
})
export class KhataEntryModule {}
