import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Budget } from './entities/budget.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import { visibleBudgets } from 'src/common/access-control/family-privacy.util';
import { setRelation } from 'src/common/utils/relation.util';

@Injectable()
export class BudgetService {
  constructor(
    @InjectRepository(Budget)
    private readonly budgetRepo: Repository<Budget>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    @InjectRepository(FamilyExpense)
    private readonly familyExpenseRepo: Repository<FamilyExpense>,
  ) {}

  async create(familyId: string, dto: CreateBudgetDto): Promise<Budget> {
    if (dto.memberId) {
      await this.getMemberBelongingToFamily(dto.memberId, familyId);
    }

    if (dto.endDate && dto.endDate < dto.startDate) {
      throw new BadRequestException('End date cannot be before start date');
    }

    const budget = this.budgetRepo.create({ ...dto, familyId });
    return this.budgetRepo.save(budget);
  }

  async findAllForFamily(familyId: string): Promise<Budget[]> {
    return this.budgetRepo.find({
      where: { familyId },
      relations: { member: true },
    });
  }

  async findOne(id: string, familyId: string): Promise<Budget> {
    const budget = await this.budgetRepo.findOne({
      where: { id, familyId },
      relations: { member: true },
    });

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }

    return budget;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateBudgetDto,
  ): Promise<Budget> {
    const budget = await this.findOne(id, familyId);

    Object.assign(budget, dto);
    // See docs/backend-overview.md's "Changing a relation" convention
    // — `budget` was fetched above with `relations: { member: true }`,
    // so Object.assign's scalar-only `memberId` write must be paired
    // with this or it's silently ignored by save().
    if (dto.memberId) {
      const member = await this.getMemberBelongingToFamily(
        dto.memberId,
        familyId,
      );
      setRelation(budget, 'member', 'memberId', member);
    }

    return this.budgetRepo.save(budget);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const budget = await this.findOne(id, familyId);
    await this.budgetRepo.remove(budget);
  }

  /**
   * Computes actual spend against this budget's limit by summing matching
   * FamilyExpense rows (same family, same category if set, same member if
   * set) within the budget's date window. This is computed on read rather
   * than stored/cached — fine at current scale, but if this becomes a
   * frequently-polled dashboard widget, consider a materialized/cached
   * value instead of aggregating on every request.
   */
  async getProgress(
    id: string,
    familyId: string,
    viewer: FamilyViewer,
  ): Promise<{
    limitAmount: number;
    spent: number;
    remaining: number;
    percentUsed: number;
  }> {
    const budget = await this.findOne(id, familyId);

    // backend-gaps.md #28: this response has no `id`/`memberId` fields
    // of its own for FamilyPrivacyInterceptor to filter on — it's a
    // computed progress snapshot, not a Budget row — so the visibility
    // check happens here directly. `spent` below still sums the TRUE
    // total against the budget's scope once visibility passes, same
    // "a shared budget's progress must stay accurate no matter who's
    // looking" rule the family dashboard's own budgetHealth follows.
    if (visibleBudgets([budget], viewer).length === 0) {
      throw new NotFoundException('Budget not found');
    }

    const qb = this.familyExpenseRepo
      .createQueryBuilder('expense')
      .where('expense.family_id = :familyId', { familyId })
      .andWhere('expense.date >= :startDate', { startDate: budget.startDate });

    if (budget.category) {
      qb.andWhere('expense.category = :category', {
        category: budget.category,
      });
    }
    if (budget.memberId) {
      qb.andWhere('expense.member_id = :memberId', {
        memberId: budget.memberId,
      });
    }
    if (budget.endDate) {
      qb.andWhere('expense.date <= :endDate', { endDate: budget.endDate });
    }

    const { total } = await qb
      .select('COALESCE(SUM(expense.amount), 0)', 'total')
      .getRawOne();

    const spent = Number(total);
    const limitAmount = Number(budget.limitAmount);

    return {
      limitAmount,
      spent,
      remaining: limitAmount - spent,
      percentUsed:
        limitAmount > 0 ? Math.round((spent / limitAmount) * 100) : 0,
    };
  }

  private async getMemberBelongingToFamily(
    memberId: string,
    familyId: string,
  ): Promise<FamilyMember> {
    const member = await this.familyMemberRepo.findOne({
      where: { id: memberId, family_id: familyId },
    });
    if (!member) {
      throw new BadRequestException(
        `Member ${memberId} does not belong to this family`,
      );
    }
    return member;
  }
}
