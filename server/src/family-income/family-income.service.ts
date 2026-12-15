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
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import { PrivacyMode } from 'src/families/entities/family.entity';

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
   *
   * backend-gaps.md #28: a child never sees income at all. An adult
   * sees every member's row but another member's `total` is redacted
   * the same way `visibleIncomes` redacts an individual row's `amount`
   * under PRIVATE — this is an aggregate, not a single record, but the
   * same "whose money is this" sensitivity applies, so it follows the
   * same rule rather than inventing a different one for the summary.
   */
  async getMemberSummary(
    familyId: string,
    viewer: FamilyViewer,
    privacyMode: PrivacyMode,
    from?: string,
    to?: string,
  ): Promise<
    {
      memberId: string;
      memberName: string;
      total: number | null;
      totalHidden: boolean;
    }[]
  > {
    if (viewer.role === 'child') {
      return [];
    }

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

    const raw = await qb.getRawMany<{
      memberId: string;
      memberName: string;
      total: string;
    }>();
    return raw.map((r) => {
      const isOwn = viewer.role === 'admin' || r.memberId === viewer.memberId;
      const hidden = !isOwn && privacyMode === PrivacyMode.PRIVATE;
      return {
        memberId: r.memberId,
        memberName: r.memberName,
        total: hidden ? null : Number(r.total),
        totalHidden: hidden,
      };
    });
  }
}
