import { Test, TestingModule } from '@nestjs/testing';
import { GoalContributionService } from './goal-contribution.service';

describe('GoalContributionService', () => {
  let service: GoalContributionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GoalContributionService],
    }).compile();

    service = module.get<GoalContributionService>(GoalContributionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
