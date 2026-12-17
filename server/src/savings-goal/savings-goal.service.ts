import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SavingsGoal, SavingsGoalStatus } from './entities/savings-goal.entity';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto';
import { UpdateSavingsGoalDto } from './dto/update-savings-goal.dto';
import { setRelation } from 'src/common/utils/relation.util';

@Injectable()
export class SavingsGoalService {
  constructor(
    @InjectRepository(SavingsGoal)
    private readonly savingsGoalRepo: Repository<SavingsGoal>,
  ) {}

  async create(
    familyId: string,
    dto: CreateSavingsGoalDto,
  ): Promise<SavingsGoal> {
    const goal = this.savingsGoalRepo.create({ ...dto, familyId });
    return this.savingsGoalRepo.save(goal);
  }

  async findAll(familyId: string): Promise<SavingsGoal[]> {
    return this.savingsGoalRepo.find({
      where: { familyId },
      relations: { owner: true },
    });
  }

  async findOne(id: string, familyId: string): Promise<SavingsGoal> {
    const goal = await this.savingsGoalRepo.findOne({
      where: { id, familyId },
      relations: { owner: true, contributions: true },
    });

    if (!goal) {
      throw new NotFoundException('Savings goal not found');
    }

    return goal;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateSavingsGoalDto,
  ): Promise<SavingsGoal> {
    const goal = await this.findOne(id, familyId);

    Object.assign(goal, dto);
    // See docs/backend-overview.md's "Changing a relation" convention
    // — `goal` was fetched above with `relations: { owner: true, ... }`,
    // so Object.assign's scalar-only `ownerId` write must be paired
    // with this or it's silently ignored by save(). A minimal `{ id }`
    // reference is enough for TypeORM to resolve the FK correctly — no
    // separate FamilyMember lookup needed, matching this method's
    // existing behavior of not otherwise validating ownerId against
    // the family.
    if (dto.ownerId) {
      setRelation(goal, 'owner', 'ownerId', { id: dto.ownerId });
    }

    return this.savingsGoalRepo.save(goal);
  }

  async updateStatus(
    id: string,
    familyId: string,
    status: SavingsGoalStatus,
  ): Promise<SavingsGoal> {
    const goal = await this.findOne(id, familyId);
    goal.status = status;
    return this.savingsGoalRepo.save(goal);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const goal = await this.findOne(id, familyId);
    await this.savingsGoalRepo.remove(goal);
  }
}
