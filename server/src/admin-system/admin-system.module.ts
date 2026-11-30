import { Module } from '@nestjs/common';
import { JobsModule } from 'src/jobs/jobs.module';
import { AdminSystemController } from './admin-system.controller';
import { AdminSystemService } from './admin-system.service';

@Module({
  imports: [JobsModule],
  controllers: [AdminSystemController],
  providers: [AdminSystemService],
})
export class AdminSystemModule {}
