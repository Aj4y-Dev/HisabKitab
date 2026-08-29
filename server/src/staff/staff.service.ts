import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff, StaffStatus } from './entities/staff.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
  ) {}

  async create(businessId: string, dto: CreateStaffDto): Promise<Staff> {
    const staff = this.staffRepo.create({
      ...dto,
      businessId,
      status: dto.status ?? StaffStatus.INVITED,
    });
    return this.staffRepo.save(staff);
  }

  async findAll(businessId: string): Promise<Staff[]> {
    return this.staffRepo.find({
      where: { businessId },
      order: { joinedAt: 'DESC' },
    });
  }

  async findOne(id: string, businessId: string): Promise<Staff> {
    const staff = await this.staffRepo.findOne({
      where: { id, businessId },
    });

    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }

    return staff;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateStaffDto,
  ): Promise<Staff> {
    const staff = await this.findOne(id, businessId);
    Object.assign(staff, dto);
    return this.staffRepo.save(staff);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const staff = await this.findOne(id, businessId);
    await this.staffRepo.remove(staff);
  }

  /**
   * Links a staff record to a real User account — e.g. after they accept
   * an invite email and complete registration/login.
   */
  async linkAccount(
    id: string,
    businessId: string,
    accountId: string,
  ): Promise<Staff> {
    const staff = await this.findOne(id, businessId);

    if (staff.accountId) {
      throw new ConflictException('Staff member already linked to an account');
    }

    staff.accountId = accountId;
    staff.status = StaffStatus.ACTIVE;
    return this.staffRepo.save(staff);
  }
}
