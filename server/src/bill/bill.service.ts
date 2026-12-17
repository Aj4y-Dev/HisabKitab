import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Bill, BillFrequency, BillStatus } from './entities/bill.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { CreateBillDto } from './dto/create-bill.dto';
import { UpdateBillDto } from './dto/update-bill.dto';
import { MarkBillPaidDto } from './dto/mark-bill-paid.dto';
import { setRelation } from 'src/common/utils/relation.util';

@Injectable()
export class BillService {
  constructor(
    @InjectRepository(Bill)
    private readonly billRepo: Repository<Bill>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    @InjectRepository(FamilyExpense)
    private readonly familyExpenseRepo: Repository<FamilyExpense>,
  ) {}

  async create(familyId: string, dto: CreateBillDto): Promise<Bill> {
    const bill = this.billRepo.create({ ...dto, familyId });
    return this.billRepo.save(bill);
  }

  async findAllForFamily(familyId: string): Promise<Bill[]> {
    return this.billRepo.find({
      where: { familyId },
      relations: { payer: true },
      order: { dueDate: 'ASC' },
    });
  }

  async findOne(id: string, familyId: string): Promise<Bill> {
    const bill = await this.billRepo.findOne({
      where: { id, familyId },
      relations: { payer: true },
    });

    if (!bill) {
      throw new NotFoundException('Bill not found');
    }

    return bill;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateBillDto,
  ): Promise<Bill> {
    const bill = await this.findOne(id, familyId);
    Object.assign(bill, dto);
    return this.billRepo.save(bill);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const bill = await this.findOne(id, familyId);
    await this.billRepo.remove(bill);
  }

  /**
   * Marks a bill paid and, for recurring bills, rolls the cycle forward:
   * next_due is computed from the current due_date + frequency, and status
   * resets to PENDING against that new date so the same bill keeps cycling
   * rather than needing a fresh row created every period. ONE_TIME bills
   * stay PAID with no next_due.
   *
   * backend-gaps.md #32: also records the payment as a FamilyExpense —
   * `amount`/`date`/`method` default to the bill's own amount/today/null
   * when the mark-paid dialog doesn't override them. `category` is the
   * bill's `name` (Bill has no separate category column of its own).
   * `isShared: true` because a household bill is family-wide spending by
   * nature (see family-privacy.util.ts's own comment on `visibleBills`),
   * not personal to whoever happened to click "mark paid."
   */
  async markAsPaid(
    id: string,
    familyId: string,
    dto: MarkBillPaidDto,
  ): Promise<Bill> {
    const bill = await this.findOne(id, familyId);

    if (bill.status === BillStatus.CANCELLED) {
      throw new BadRequestException('Cancelled bills cannot be marked paid');
    }

    const payer = await this.getMemberBelongingToFamily(dto.paidBy, familyId);

    const paidAmount = dto.amount ?? bill.amount;
    const paidDate = dto.date ? new Date(dto.date) : new Date();

    // See docs/backend-overview.md's "Changing a relation" convention
    // — `bill` was fetched above with `relations: { payer: true }` for
    // display purposes, so a scalar-only `paidBy` write would be
    // silently ignored by save() in favor of the (here, still-null)
    // stale `payer` relation.
    setRelation(bill, 'payer', 'paidBy', payer);

    if (bill.frequency === BillFrequency.ONE_TIME) {
      bill.status = BillStatus.PAID;
      bill.nextDue = null;
    } else {
      const nextDue = this.calculateNextDue(bill.dueDate, bill.frequency);
      bill.dueDate = nextDue;
      bill.nextDue = nextDue;
      bill.status = BillStatus.PENDING;
    }

    const saved = await this.billRepo.save(bill);

    await this.familyExpenseRepo.save(
      this.familyExpenseRepo.create({
        familyId,
        memberId: dto.paidBy,
        amount: paidAmount,
        category: bill.name,
        date: paidDate,
        paymentMethod: dto.method,
        isShared: true,
      }),
    );

    return saved;
  }

  /**
   * Sweeps bills past their due date into OVERDUE status. Intended to run
   * on a schedule (e.g. NestJS @Cron, daily) rather than being called
   * per-request — wire it into a scheduled task once you're ready, this
   * method is just the logic on its own.
   */
  async markOverdueBills(): Promise<number> {
    const result = await this.billRepo
      .createQueryBuilder()
      .update(Bill)
      .set({ status: BillStatus.OVERDUE })
      .where('status = :pending', { pending: BillStatus.PENDING })
      .andWhere('due_date < CURRENT_DATE')
      .execute();

    return result.affected ?? 0;
  }

  private calculateNextDue(from: Date, frequency: BillFrequency): Date {
    const next = new Date(from);
    switch (frequency) {
      case BillFrequency.WEEKLY:
        next.setDate(next.getDate() + 7);
        break;
      case BillFrequency.MONTHLY:
        next.setMonth(next.getMonth() + 1);
        break;
      case BillFrequency.QUARTERLY:
        next.setMonth(next.getMonth() + 3);
        break;
      case BillFrequency.YEARLY:
        next.setFullYear(next.getFullYear() + 1);
        break;
    }
    return next;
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
