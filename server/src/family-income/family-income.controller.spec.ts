import { Test, TestingModule } from '@nestjs/testing';
import { FamilyIncomeController } from './family-income.controller';
import { FamilyIncomeService } from './family-income.service';

describe('FamilyIncomeController', () => {
  let controller: FamilyIncomeController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FamilyIncomeController],
      providers: [FamilyIncomeService],
    }).compile();

    controller = module.get<FamilyIncomeController>(FamilyIncomeController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
