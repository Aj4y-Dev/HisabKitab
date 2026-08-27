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
    createFamilyMemberDto: CreateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = this.familyMemberRepository.create(
      createFamilyMemberDto,
    );

    return this.familyMemberRepository.save(familyMember);
  }

  async findAll(): Promise<FamilyMember[]> {
    return this.familyMemberRepository.find();
  }

  async findOne(id: string): Promise<FamilyMember> {
    const familyMember = await this.familyMemberRepository.findOne({
      where: { id },
    });

    if (!familyMember) {
      throw new NotFoundException(`Family member ${id} not found`);
    }

    return familyMember;
  }

  async update(
    id: string,
    updateFamilyMemberDto: UpdateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = await this.findOne(id);

    Object.assign(familyMember, updateFamilyMemberDto);

    return this.familyMemberRepository.save(familyMember);
  }

  async remove(id: string): Promise<void> {
    const familyMember = await this.findOne(id);

    await this.familyMemberRepository.remove(familyMember);
  }
}
