import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Business, BusinessStatus } from './entities/business.entity';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { throwWorkspaceSuspended } from 'src/common/access-control/workspace-suspended.util';

@Injectable()
export class BusinessService {
  constructor(
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
  ) {}

  async create(accountId: string, dto: CreateBusinessDto): Promise<Business> {
    const business = this.businessRepo.create({
      ...dto,
      accountId,
    });
    return this.businessRepo.save(business);
  }

  async findAll(accountId: string): Promise<Business[]> {
    return this.businessRepo.find({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string, accountId: string): Promise<Business> {
    const business = await this.businessRepo.findOne({
      where: { id, accountId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Phase 2 account status guard. This was initially only added to
    // BusinessAccessService (which guards businesses/:businessId/...
    // sub-resources) — this top-level businesses/:id CRUD controller
    // turned out to have its own separate findOne() that bypassed it
    // entirely, confirmed by a live suspend-then-GET smoke test
    // returning 200 with the full business body. Fixed here too.
    if (business.status === BusinessStatus.SUSPENDED) {
      throwWorkspaceSuspended('business');
    }

    return business;
  }

  async update(
    id: string,
    accountId: string,
    dto: UpdateBusinessDto,
  ): Promise<Business> {
    const business = await this.findOne(id, accountId);
    Object.assign(business, dto);
    return this.businessRepo.save(business);
  }

  async remove(id: string, accountId: string): Promise<void> {
    const business = await this.findOne(id, accountId);
    await this.businessRepo.remove(business);
  }

  async updateStatus(
    id: string,
    accountId: string,
    status: BusinessStatus,
  ): Promise<Business> {
    const business = await this.findOne(id, accountId);
    business.status = status;
    return this.businessRepo.save(business);
  }
}
