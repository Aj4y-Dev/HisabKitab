import { Test, TestingModule } from '@nestjs/testing';
import { FamilyExpenseService } from './family-expense.service';

describe('FamilyExpenseService', () => {
  let service: FamilyExpenseService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FamilyExpenseService],
    }).compile();

    service = module.get<FamilyExpenseService>(FamilyExpenseService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
