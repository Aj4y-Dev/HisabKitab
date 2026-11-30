import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plan } from './entities/plan.entity';
import { PlanType } from 'src/subscription/enums';

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan)
    private readonly planRepo: Repository<Plan>,
  ) {}

  async findByType(type: PlanType): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { type } });
    if (!plan) {
      throw new NotFoundException(
        `Plan '${type}' not seeded — run pnpm run seed:plans`,
      );
    }
    return plan;
  }

  async findById(id: string): Promise<Plan> {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Plan '${id}' not found`);
    }
    return plan;
  }

  async findAllActive(): Promise<Plan[]> {
    return this.planRepo.find({
      where: { isActive: true },
      relations: { entitlements: true },
    });
  }
}
