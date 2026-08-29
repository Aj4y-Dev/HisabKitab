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
    private readonly supplierRepo: Repository<Supplier>,
  ) {}

  async create(businessId: string, dto: CreateSupplierDto): Promise<Supplier> {
    const supplier = this.supplierRepo.create({
      ...dto,
      businessId,
    });
    return this.supplierRepo.save(supplier);
  }

  async findAll(businessId: string): Promise<Supplier[]> {
    return this.supplierRepo.find({ where: { businessId } });
  }

  async findOne(id: string, businessId: string): Promise<Supplier> {
    const supplier = await this.supplierRepo.findOne({
      where: { id, businessId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return supplier;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateSupplierDto,
  ): Promise<Supplier> {
    const supplier = await this.findOne(id, businessId);
    Object.assign(supplier, dto);
    return this.supplierRepo.save(supplier);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const supplier = await this.findOne(id, businessId);
    await this.supplierRepo.remove(supplier);
  }

  /**
   * Records a purchase made on credit from this supplier — increases
   * what you owe them.
   */
  async recordPurchase(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.supplierRepo.increment({ id }, 'outstanding', amount);
  }

  /**
   * Records a payment made to this supplier — reduces what you owe them.
   */
  async recordPayment(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.supplierRepo.decrement({ id }, 'outstanding', amount);
  }

  private async assertBelongsToBusiness(
    id: string,
    businessId: string,
  ): Promise<void> {
    const exists = await this.supplierRepo.exists({
      where: { id, businessId },
    });
    if (!exists) {
      throw new NotFoundException('Supplier not found');
    }
  }
}
