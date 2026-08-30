import { Test, TestingModule } from '@nestjs/testing';
import { FamilyExpenseController } from './family-expense.controller';
import { FamilyExpenseService } from './family-expense.service';

describe('FamilyExpenseController', () => {
  let controller: FamilyExpenseController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FamilyExpenseController],
      providers: [FamilyExpenseService],
    }).compile();

    controller = module.get<FamilyExpenseController>(FamilyExpenseController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
