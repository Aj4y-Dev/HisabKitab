import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Business,
  BusinessStatus,
} from 'src/businesses/entities/business.entity';
import { Family, FamilyStatus } from 'src/families/entities/family.entity';

@Injectable()
export class AdminWorkspacesService {
  constructor(
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
  ) {}

  async suspendBusiness(
    id: string,
    adminId: string,
    reason: string | null,
  ): Promise<Business> {
    const business = await this.businessRepo.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    business.status = BusinessStatus.SUSPENDED;
    business.suspendedAt = new Date();
    business.suspendedReason = reason;
    business.suspendedBy = adminId;
    return this.businessRepo.save(business);
  }

  async reactivateBusiness(id: string): Promise<Business> {
    const business = await this.businessRepo.findOne({ where: { id } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    business.status = BusinessStatus.ACTIVE;
    business.suspendedAt = null;
    business.suspendedReason = null;
    business.suspendedBy = null;
    return this.businessRepo.save(business);
  }

  async suspendFamily(
    id: string,
    adminId: string,
    reason: string | null,
  ): Promise<Family> {
    const family = await this.familyRepo.findOne({ where: { id } });
    if (!family) {
      throw new NotFoundException('Family not found');
    }
    family.status = FamilyStatus.SUSPENDED;
    family.suspendedAt = new Date();
    family.suspendedReason = reason;
    family.suspendedBy = adminId;
    return this.familyRepo.save(family);
  }

  async reactivateFamily(id: string): Promise<Family> {
    const family = await this.familyRepo.findOne({ where: { id } });
    if (!family) {
      throw new NotFoundException('Family not found');
    }
    family.status = FamilyStatus.ACTIVE;
    family.suspendedAt = null;
    family.suspendedReason = null;
    family.suspendedBy = null;
    return this.familyRepo.save(family);
  }
}
