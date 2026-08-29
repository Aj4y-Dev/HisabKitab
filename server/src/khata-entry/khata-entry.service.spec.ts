import { Test, TestingModule } from '@nestjs/testing';
import { KhataEntryService } from './khata-entry.service';

describe('KhataEntryService', () => {
  let service: KhataEntryService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [KhataEntryService],
    }).compile();

    service = module.get<KhataEntryService>(KhataEntryService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
