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

    if (dto.memberId) {
      await this.assertMemberBelongsToFamily(dto.memberId, familyId);
    }
    if (dto.sharedWith?.length) {
      for (const memberId of dto.sharedWith) {
        await this.assertMemberBelongsToFamily(memberId, familyId);
      }
    }

    Object.assign(expense, dto);
    return this.familyExpenseRepo.save(expense);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const expense = await this.findOne(id, familyId);
    await this.familyExpenseRepo.remove(expense);
  }

  /**
   * Category-wise totals for a date range — mirrors ExpenseService's
   * business-side equivalent, for a family budgeting breakdown view.
   */
  async getCategorySummary(
    familyId: string,
    from?: string,
    to?: string,
  ): Promise<{ category: string; total: number }[]> {
    const qb = this.familyExpenseRepo
      .createQueryBuilder('expense')
      .where('expense.family_id = :familyId', { familyId })
      .select('expense.category', 'category')
      .addSelect('SUM(expense.amount)', 'total')
      .groupBy('expense.category')
      .orderBy('SUM(expense.amount)', 'DESC');

    if (from) qb.andWhere('expense.date >= :from', { from });
    if (to) qb.andWhere('expense.date <= :to', { to });

    const raw = await qb.getRawMany();
    return raw.map((r) => ({
      category: r.category ?? 'Uncategorized',
      total: Number(r.total),
    }));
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
}
