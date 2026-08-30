import { Test, TestingModule } from '@nestjs/testing';
import { FamilyIncomeService } from './family-income.service';

describe('FamilyIncomeService', () => {
  let service: FamilyIncomeService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FamilyIncomeService],
    }).compile();

    service = module.get<FamilyIncomeService>(FamilyIncomeService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
