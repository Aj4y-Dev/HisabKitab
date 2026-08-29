import { Test, TestingModule } from '@nestjs/testing';
import { SavingsGoalController } from './savings-goal.controller';
import { SavingsGoalService } from './savings-goal.service';

describe('SavingsGoalController', () => {
  let controller: SavingsGoalController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SavingsGoalController],
      providers: [SavingsGoalService],
    }).compile();

    controller = module.get<SavingsGoalController>(SavingsGoalController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
