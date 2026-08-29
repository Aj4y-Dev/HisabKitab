import { Test, TestingModule } from '@nestjs/testing';
import { KhataEntryController } from './khata-entry.controller';
import { KhataEntryService } from './khata-entry.service';

describe('KhataEntryController', () => {
  let controller: KhataEntryController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KhataEntryController],
      providers: [KhataEntryService],
    }).compile();

    controller = module.get<KhataEntryController>(KhataEntryController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
