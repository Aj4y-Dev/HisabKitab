import { Test, TestingModule } from '@nestjs/testing';
import { GoalContributionController } from './goal-contribution.controller';
import { GoalContributionService } from './goal-contribution.service';

describe('GoalContributionController', () => {
  let controller: GoalContributionController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GoalContributionController],
      providers: [GoalContributionService],
    }).compile();

    controller = module.get<GoalContributionController>(
      GoalContributionController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
