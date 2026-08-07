import { Injectable, NotFoundException } from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { Supplier } from './entities/supplier.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

@Injectable()
export class SupplierService {
  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
  ) {}

  /**
   * TEMPORARY:
   * ownerId currently represents the authenticated user's ID.
   *
   * FUTURE:
   * Replace ownerId with tenantId/businessId.
   */
  async create(ownerId: string, dto: CreateSupplierDto) {
    const supplier = this.supplierRepository.create({
      ...dto,
      ownerId,
    });

    return this.supplierRepository.save(supplier);
  }

  async findAll(ownerId: string) {
    return this.supplierRepository.find({
      where: {
        ownerId,
      },
      order: {
        name: 'ASC',
      },
    });
  }

  async findOne(ownerId: string, id: string) {
    const supplier = await this.supplierRepository.findOne({
      where: {
        id,
        ownerId,
      },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return supplier;
  }

  async update(ownerId: string, id: string, dto: UpdateSupplierDto) {
    const supplier = await this.findOne(ownerId, id);

    Object.assign(supplier, dto);

    return this.supplierRepository.save(supplier);
  }

  async remove(ownerId: string, id: string) {
    const supplier = await this.findOne(ownerId, id);

    await this.supplierRepository.remove(supplier);

    return {
      message: 'Supplier deleted successfully',
    };
  }
}
