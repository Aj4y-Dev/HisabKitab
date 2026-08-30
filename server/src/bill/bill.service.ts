import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Bill, BillFrequency, BillStatus } from './entities/bill.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { CreateBillDto } from './dto/create-bill.dto';
import { UpdateBillDto } from './dto/update-bill.dto';
import { MarkBillPaidDto } from './dto/mark-bill-paid.dto';

@Injectable()
export class BillService {
  constructor(
    @InjectRepository(Bill)
    private readonly billRepo: Repository<Bill>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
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

    await this.assertMemberBelongsToFamily(dto.paidBy, familyId);

    bill.paidBy = dto.paidBy;

    if (bill.frequency === BillFrequency.ONE_TIME) {
      bill.status = BillStatus.PAID;
      bill.nextDue = null;
    } else {
      const nextDue = this.calculateNextDue(bill.dueDate, bill.frequency);
      bill.dueDate = nextDue;
      bill.nextDue = nextDue;
      bill.status = BillStatus.PENDING;
    }

    return this.billRepo.save(bill);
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
