import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Family, FamilyStatus, PrivacyMode } from './entities/family.entity';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { throwWorkspaceSuspended } from 'src/common/access-control/workspace-suspended.util';

@Injectable()
export class FamilyService {
  constructor(
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
  ) {}

  async create(accountId: string, dto: CreateFamilyDto): Promise<Family> {
    const family = this.familyRepo.create({
      ...dto,
      accountId,
    });
    return this.familyRepo.save(family);
  }

  async findAll(accountId: string): Promise<Family[]> {
    return this.familyRepo.find({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string, accountId: string): Promise<Family> {
    const family = await this.familyRepo.findOne({
      where: { id, accountId },
    });

    if (!family) {
      throw new NotFoundException('Family not found');
    }

    // Phase 2 account status guard — see the matching check in
    // BusinessAccessService. This is the one place every direct
    // family CRUD operation (update/remove/updatePrivacyMode all call
    // findOne first) already loads the Family row. Phase 2.5 adds
    // FamilyAccessService/FamilyAccessGuard so sub-resources (budgets,
    // bills, loans, savings goals, allowances, family income/expense,
    // members) get the same check — see that service for the
    // equivalent.
    if (family.status === FamilyStatus.SUSPENDED) {
      throwWorkspaceSuspended('family');
    }

    return family;
  }

  async update(
    id: string,
    accountId: string,
    dto: UpdateFamilyDto,
  ): Promise<Family> {
    const family = await this.findOne(id, accountId);
    Object.assign(family, dto);
    return this.familyRepo.save(family);
  }

  async remove(id: string, accountId: string): Promise<void> {
    const family = await this.findOne(id, accountId);
    await this.familyRepo.remove(family);
  }

  async updatePrivacyMode(
    id: string,
    accountId: string,
    privacyMode: PrivacyMode,
  ): Promise<Family> {
    const family = await this.findOne(id, accountId);
    family.privacyMode = privacyMode;
    return this.familyRepo.save(family);
  }
}
