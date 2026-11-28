import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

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

  async findAll(
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Product>> {
    const qb = this.baseQuery(businessId, query).orderBy(
      'product.created_at',
      'DESC',
    );
    return this.paginateQuery(qb, query);
  }

  async findLowStock(
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Product>> {
    const qb = this.baseQuery(businessId, query)
      .andWhere('product.current_stock <= product.min_stock')
      .orderBy('product.created_at', 'DESC');
    return this.paginateQuery(qb, query);
  }

  private baseQuery(businessId: string, query: PaginationQueryDto) {
    const qb = this.productRepo
      .createQueryBuilder('product')
      .where('product.business_id = :businessId', { businessId });

    if (query.search) {
      qb.andWhere('(product.name ILIKE :search OR product.sku ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }
    if (query.from) {
      qb.andWhere('product.created_at >= :from', { from: query.from });
    }
    if (query.to) {
      qb.andWhere('product.created_at <= :to', { to: query.to });
    }
    return qb;
  }

  private async paginateQuery(
    qb: ReturnType<Repository<Product>['createQueryBuilder']>,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Product>> {
    const { page, limit } = query;
    qb.skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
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

  // recordStockIn/recordStockOut were removed from here (and from
  // ProductController) — they bypassed StockTransactionService's row lock
  // and wrote no ledger entry, so they could race with sales/purchases and
  // left no audit trail. All stock changes now go through
  // POST businesses/:businessId/products/:productId/stock-transactions/{stock-in,stock-out,adjustment}
  // (see StockTransactionController), which locks the product row and
  // records a StockTransaction for every change.
}
