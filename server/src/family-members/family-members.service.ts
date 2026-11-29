import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { FamilyMember } from './entities/family-member.entity';
import { CreateFamilyMemberDto } from './dto/create-family-member.dto';
import { UpdateFamilyMemberDto } from './dto/update-family-member.dto';

@Injectable()
export class FamilyMembersService {
  constructor(
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepository: Repository<FamilyMember>,
  ) {}

  async create(
    familyId: string,
    createFamilyMemberDto: CreateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = this.familyMemberRepository.create({
      ...createFamilyMemberDto,
      family_id: familyId,
    });

    return this.familyMemberRepository.save(familyMember);
  }

  async findAll(familyId: string): Promise<FamilyMember[]> {
    return this.familyMemberRepository.find({
      where: { family_id: familyId },
    });
  }

  async findOne(id: string, familyId: string): Promise<FamilyMember> {
    const familyMember = await this.familyMemberRepository.findOne({
      where: { id, family_id: familyId },
    });

    if (!familyMember) {
      throw new NotFoundException(`Family member ${id} not found`);
    }

    return familyMember;
  }

  async update(
    id: string,
    familyId: string,
    updateFamilyMemberDto: UpdateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = await this.findOne(id, familyId);

    Object.assign(familyMember, updateFamilyMemberDto);

    return this.familyMemberRepository.save(familyMember);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const familyMember = await this.findOne(id, familyId);

    await this.familyMemberRepository.remove(familyMember);
  }
}
