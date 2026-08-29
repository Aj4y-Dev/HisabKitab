import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
  ) {}

  async create(businessId: string, dto: CreateProductDto): Promise<Product> {
    if (dto.sku) {
      const clash = await this.productRepo.exists({
        where: { businessId, sku: dto.sku },
      });
      if (clash) {
        throw new ConflictException('SKU already exists for this business');
      }
    }

    const product = this.productRepo.create({ ...dto, businessId });
    return this.productRepo.save(product);
  }

  async findAll(businessId: string): Promise<Product[]> {
    return this.productRepo.find({
      where: { businessId },
      order: { createdAt: 'DESC' },
    });
  }

  async findLowStock(businessId: string): Promise<Product[]> {
    return this.productRepo
      .createQueryBuilder('product')
      .where('product.business_id = :businessId', { businessId })
      .andWhere('product.current_stock <= product.min_stock')
      .getMany();
  }

  async findOne(id: string, businessId: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id, businessId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async findBySku(sku: string, businessId: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { sku, businessId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.findOne(id, businessId);

    if (dto.sku && dto.sku !== product.sku) {
      const clash = await this.productRepo.exists({
        where: { businessId, sku: dto.sku },
      });
      if (clash) {
        throw new ConflictException('SKU already exists for this business');
      }
    }

    Object.assign(product, dto);
    return this.productRepo.save(product);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const product = await this.findOne(id, businessId);
    await this.productRepo.remove(product);
  }

  /**
   * Increases stock — e.g. receiving inventory from a supplier.
   * Atomic UPDATE, avoids the read-modify-write race two simultaneous
   * restocks (or a restock + a sale) would otherwise hit.
   */
  async recordStockIn(
    id: string,
    businessId: string,
    quantity: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.productRepo.increment({ id }, 'currentStock', quantity);
  }

  /**
   * Decreases stock — e.g. a sale going through. Checks current stock
   * first to reject overselling; note this check-then-write still has a
   * narrow race window under heavy concurrent load. For strict correctness
   * under load, wrap this in a transaction with a row lock
   * (`.setLock('pessimistic_write')`) instead — flag if you want that version.
   */
  async recordStockOut(
    id: string,
    businessId: string,
    quantity: number,
  ): Promise<void> {
    const product = await this.findOne(id, businessId);

    if (product.currentStock < quantity) {
      throw new BadRequestException('Insufficient stock');
    }

    await this.productRepo.decrement({ id }, 'currentStock', quantity);
  }

  private async assertBelongsToBusiness(
    id: string,
    businessId: string,
  ): Promise<void> {
    const exists = await this.productRepo.exists({ where: { id, businessId } });
    if (!exists) {
      throw new NotFoundException('Product not found');
    }
  }
}
