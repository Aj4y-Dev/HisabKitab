import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { FamilyIncome } from './entities/family-income.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { CreateFamilyIncomeDto } from './dto/create-family-income.dto';
import { UpdateFamilyIncomeDto } from './dto/update-family-income.dto';

@Injectable()
export class FamilyIncomeService {
  constructor(
    @InjectRepository(FamilyIncome)
    private readonly familyIncomeRepo: Repository<FamilyIncome>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  async create(
    familyId: string,
    dto: CreateFamilyIncomeDto,
  ): Promise<FamilyIncome> {
    // FamilyMember has a flat family_id column, not a relation object —
    // confirmed shape from the Allowance module fix.
    const memberExists = await this.familyMemberRepo.exists({
      where: { id: dto.memberId, family_id: familyId },
    });
    if (!memberExists) {
      throw new BadRequestException('Member does not belong to this family');
    }

    const income = this.familyIncomeRepo.create({ ...dto, familyId });
    return this.familyIncomeRepo.save(income);
  }

  async findAllForFamily(
    familyId: string,
    from?: string,
    to?: string,
  ): Promise<FamilyIncome[]> {
    return this.familyIncomeRepo.find({
      where: {
        familyId,
        ...(from && to ? { date: Between(new Date(from), new Date(to)) } : {}),
      },
      relations: { member: true },
      order: { date: 'DESC' },
    });
  }

  async findAllForMember(
    memberId: string,
    familyId: string,
  ): Promise<FamilyIncome[]> {
    return this.familyIncomeRepo.find({
      where: { memberId, familyId },
      order: { date: 'DESC' },
    });
  }

  async findOne(id: string, familyId: string): Promise<FamilyIncome> {
    const income = await this.familyIncomeRepo.findOne({
      where: { id, familyId },
      relations: { member: true },
    });

    if (!income) {
      throw new NotFoundException('Income record not found');
    }

    return income;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateFamilyIncomeDto,
  ): Promise<FamilyIncome> {
    const income = await this.findOne(id, familyId);
    Object.assign(income, dto);
    return this.familyIncomeRepo.save(income);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const income = await this.findOne(id, familyId);
    await this.familyIncomeRepo.remove(income);
  }

  /**
   * Per-member income totals for a date range — feeds a "who contributes
   * what" breakdown for family budgeting views.
   */
  async getMemberSummary(
    familyId: string,
    from?: string,
    to?: string,
  ): Promise<{ memberId: string; memberName: string; total: number }[]> {
    const qb = this.familyIncomeRepo
      .createQueryBuilder('income')
      .innerJoin('income.member', 'member')
      .where('income.family_id = :familyId', { familyId })
      .select('income.member_id', 'memberId')
      .addSelect('member.name', 'memberName')
      .addSelect('SUM(income.amount)', 'total')
      .groupBy('income.member_id')
      .addGroupBy('member.name')
      .orderBy('SUM(income.amount)', 'DESC');

    if (from) qb.andWhere('income.date >= :from', { from });
    if (to) qb.andWhere('income.date <= :to', { to });

    const raw = await qb.getRawMany();
    return raw.map((r) => ({
      memberId: r.memberId,
      memberName: r.memberName,
      total: Number(r.total),
    }));
  }
}
