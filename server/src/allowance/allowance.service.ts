import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Allowance } from './entities/allowance.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { CreateAllowanceDto } from './dto/create-allowance.dto';
import { UpdateAllowanceDto } from './dto/update-allowance.dto';

@Injectable()
export class AllowanceService {
  constructor(
    @InjectRepository(Allowance)
    private readonly allowanceRepo: Repository<Allowance>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  async create(familyId: string, dto: CreateAllowanceDto): Promise<Allowance> {
    await this.assertMemberBelongsToFamily(dto.childId, familyId);
    await this.assertMemberBelongsToFamily(dto.parentId, familyId);

    if (dto.childId === dto.parentId) {
      throw new BadRequestException(
        'Child and parent must be different members',
      );
    }

    const allowance = this.allowanceRepo.create({ ...dto, familyId });
    return this.allowanceRepo.save(allowance);
  }

  async findAllForFamily(familyId: string): Promise<Allowance[]> {
    return this.allowanceRepo.find({
      where: { familyId },
      relations: { child: true, parent: true },
    });
  }

  async findAllForChild(
    childId: string,
    familyId: string,
  ): Promise<Allowance[]> {
    return this.allowanceRepo.find({
      where: { childId, familyId },
      relations: { parent: true },
    });
  }

  async findOne(id: string, familyId: string): Promise<Allowance> {
    const allowance = await this.allowanceRepo.findOne({
      where: { id, familyId },
      relations: { child: true, parent: true },
    });

    if (!allowance) {
      throw new NotFoundException('Allowance not found');
    }

    return allowance;
  }

  async update(
    id: string,
    familyId: string,
    dto: UpdateAllowanceDto,
  ): Promise<Allowance> {
    const allowance = await this.findOne(id, familyId);
    Object.assign(allowance, dto);
    return this.allowanceRepo.save(allowance);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const allowance = await this.findOne(id, familyId);
    await this.allowanceRepo.remove(allowance);
  }

  /**
   * FamilyMember stores this as a flat `family_id` uuid column with no
   * relation object to Family — so the query is a direct property match,
   * not a nested relation filter like the rest of the codebase uses.
   */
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
