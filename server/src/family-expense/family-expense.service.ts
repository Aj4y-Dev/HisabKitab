import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { FamilyExpense } from './entities/family-expense.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { CreateFamilyExpenseDto } from './dto/create-family-expense.dto';
import { UpdateFamilyExpenseDto } from './dto/update-family-expense.dto';
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import { visibleExpenses } from 'src/common/access-control/family-privacy.util';
import { setRelation } from 'src/common/utils/relation.util';

@Injectable()
export class FamilyExpenseService {
  constructor(
    @InjectRepository(FamilyExpense)
    private readonly familyExpenseRepo: Repository<FamilyExpense>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  async create(
    familyId: string,
    dto: CreateFamilyExpenseDto,
  ): Promise<FamilyExpense> {
    if (dto.memberId) {
      await this.assertMemberBelongsToFamily(dto.memberId, familyId);
    }

    if (dto.sharedWith?.length) {
      for (const memberId of dto.sharedWith) {
        await this.assertMemberBelongsToFamily(memberId, familyId);
      }
    }

    const expense = this.familyExpenseRepo.create({ ...dto, familyId });
    return this.familyExpenseRepo.save(expense);
  }

  async findAllForFamily(
    familyId: string,
    from?: string,
    to?: string,
  ): Promise<FamilyExpense[]> {
    return this.familyExpenseRepo.find({
      where: {
        familyId,
        ...(from && to ? { date: Between(new Date(from), new Date(to)) } : {}),
      },
      relations: { member: true },
      order: { date: 'DESC' },
    });
  }

  async findOne(id: string, familyId: string): Promise<FamilyExpense> {
    const expense = await this.familyExpenseRepo.findOne({
      where: { id, familyId },
      relations: { member: true },
    });

    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    return expense;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateFamilyExpenseDto,
  ): Promise<FamilyExpense> {
    const expense = await this.findOne(id, familyId);

    if (dto.sharedWith?.length) {
      for (const memberId of dto.sharedWith) {
        await this.assertMemberBelongsToFamily(memberId, familyId);
      }
    }

    Object.assign(expense, dto);
    // See docs/backend-overview.md's "Changing a relation" convention
    // — `expense` was fetched above with `relations: { member: true }`,
    // so Object.assign's scalar-only `memberId` write must be paired
    // with this or it's silently ignored by save().
    if (dto.memberId) {
      const member = await this.getMemberBelongingToFamily(
        dto.memberId,
        familyId,
      );
      setRelation(expense, 'member', 'memberId', member);
    }
    return this.familyExpenseRepo.save(expense);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const expense = await this.findOne(id, familyId);
    await this.familyExpenseRepo.remove(expense);
  }

  /**
   * Category-wise totals for a date range — mirrors ExpenseService's
   * business-side equivalent, for a family budgeting breakdown view.
   *
   * backend-gaps.md #28: unlike income's PRIVATE-mode redaction,
   * expense visibility depends on `isShared`/ownership, not
   * `privacyMode` — so this can't be a single SQL SUM across every
   * row. It fetches the raw rows, runs them through the same
   * `visibleExpenses` filter the list endpoint uses, and aggregates
   * only what the viewer could already see row-by-row. A child's
   * total is always `[]` (visibleExpenses already returns none).
   */
  async getCategorySummary(
    familyId: string,
    viewer: FamilyViewer,
    from?: string,
    to?: string,
  ): Promise<{ category: string; total: number }[]> {
    const rows = await this.familyExpenseRepo.find({
      where: {
        familyId,
        ...(from && to ? { date: Between(new Date(from), new Date(to)) } : {}),
      },
    });

    const visible = visibleExpenses(rows, viewer);
    const totals = new Map<string, number>();
    for (const row of visible) {
      const category = row.category ?? 'Uncategorized';
      totals.set(category, (totals.get(category) ?? 0) + Number(row.amount));
    }

    return [...totals.entries()]
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);
  }

  private async assertMemberBelongsToFamily(
    memberId: string,
    familyId: string,
  ): Promise<void> {
    const exists = await this.familyMemberRepo.exists({
      where: { id: memberId, family_id: familyId },
    });
    if (!exists) {
      throw new BadRequestException(
        `Member ${memberId} does not belong to this family`,
      );
    }
  }

  // Entity-returning counterpart of assertMemberBelongsToFamily, used
  // only where the caller needs the actual FamilyMember to assign onto
  // a relation (see update() above) rather than a bare existence check.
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
