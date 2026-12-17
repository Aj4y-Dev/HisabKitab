import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Loan, LoanStatus } from './entities/loan.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { setRelation } from 'src/common/utils/relation.util';

@Injectable()
export class LoanService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  async create(familyId: string, dto: CreateLoanDto): Promise<Loan> {
    if (dto.memberId) {
      await this.getMemberBelongingToFamily(dto.memberId, familyId);
    }

    const loan = this.loanRepo.create({
      ...dto,
      familyId,
      remaining: dto.principal, // starts fully outstanding
    });
    return this.loanRepo.save(loan);
  }

  async findAllForFamily(familyId: string): Promise<Loan[]> {
    return this.loanRepo.find({
      where: { familyId },
      relations: { member: true },
    });
  }

  async findOne(id: string, familyId: string): Promise<Loan> {
    const loan = await this.loanRepo.findOne({
      where: { id, familyId },
      relations: { member: true },
    });

    if (!loan) {
      throw new NotFoundException('Loan not found');
    }

    return loan;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateLoanDto,
  ): Promise<Loan> {
    const loan = await this.findOne(id, familyId);

    Object.assign(loan, dto);
    // See docs/backend-overview.md's "Changing a relation" convention
    // — `loan` was fetched above with `relations: { member: true }`,
    // so Object.assign's scalar-only `memberId` write must be paired
    // with this or it's silently ignored by save().
    if (dto.memberId) {
      const member = await this.getMemberBelongingToFamily(
        dto.memberId,
        familyId,
      );
      setRelation(loan, 'member', 'memberId', member);
    }

    return this.loanRepo.save(loan);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const loan = await this.findOne(id, familyId);
    await this.loanRepo.remove(loan);
  }

  /**
   * Records an EMI/payment against the loan. Locks the loan row so two
   * payments landing at the same instant can't both read a stale
   * `remaining` and overwrite each other's deduction. Auto-closes the loan
   * once remaining hits zero, and advances due_date by one month for
   * loans still active — adjust the month-advance if your EMI schedule
   * isn't always monthly.
   */
  async recordPayment(
    id: string,
    familyId: string,
    amount: number,
  ): Promise<Loan> {
    return this.dataSource.transaction(async (manager) => {
      const loan = await manager.findOne(Loan, {
        where: { id, familyId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!loan) {
        throw new NotFoundException('Loan not found');
      }

      if (loan.status === LoanStatus.CLOSED) {
        throw new BadRequestException('Loan is already closed');
      }

      const newRemaining = Number(loan.remaining) - amount;

      if (newRemaining < 0) {
        throw new BadRequestException('Payment exceeds remaining balance');
      }

      loan.remaining = newRemaining;

      if (newRemaining === 0) {
        loan.status = LoanStatus.CLOSED;
        loan.dueDate = null;
      } else if (loan.dueDate) {
        const nextDue = new Date(loan.dueDate);
        nextDue.setMonth(nextDue.getMonth() + 1);
        loan.dueDate = nextDue;
      }

      return manager.save(Loan, loan);
    });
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
