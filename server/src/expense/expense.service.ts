import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Expense } from './entities/expense.entity';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

@Injectable()
export class ExpenseService {
  constructor(
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
  ) {}

  async create(
    businessId: string,
    createdBy: string,
    dto: CreateExpenseDto,
  ): Promise<Expense> {
    const expense = this.expenseRepo.create({
      ...dto,
      businessId,
      createdBy,
    });
    return this.expenseRepo.save(expense);
  }

  async findAll(
    businessId: string,
    from?: string,
    to?: string,
  ): Promise<Expense[]> {
    return this.expenseRepo.find({
      where: {
        businessId,
        ...(from && to ? { date: Between(new Date(from), new Date(to)) } : {}),
      },
      order: { date: 'DESC' },
    });
  }

  async findOne(id: string, businessId: string): Promise<Expense> {
    const expense = await this.expenseRepo.findOne({
      where: { id, businessId },
    });

    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    return expense;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateExpenseDto,
  ): Promise<Expense> {
    const expense = await this.findOne(id, businessId);
    Object.assign(expense, dto);
    return this.expenseRepo.save(expense);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const expense = await this.findOne(id, businessId);
    await this.expenseRepo.remove(expense);
  }

  /**
   * Category-wise totals for a date range — feeds a pie chart or expense
   * breakdown widget without hand-rolling the aggregation per caller.
   */
  async getCategorySummary(
    businessId: string,
    from?: string,
    to?: string,
  ): Promise<{ category: string; total: number }[]> {
    const qb = this.expenseRepo
      .createQueryBuilder('expense')
      .where('expense.business_id = :businessId', { businessId })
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
}
