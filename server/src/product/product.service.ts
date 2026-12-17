import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { setRelation } from 'src/common/utils/relation.util';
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
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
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

    // backend-gaps.md #7: a product that doesn't specify its own taxRate
    // falls back to the business's configured default, not straight to 0.
    let taxRate = dto.taxRate;
    if (taxRate === undefined) {
      const business = await this.businessRepo.findOne({
        where: { id: businessId },
      });
      taxRate = business?.defaultTaxRate ?? undefined;
    }

    const product = this.productRepo.create({
      ...dto,
      taxRate,
      businessId,
    });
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
    await this.attachHasHistory(data);
    return paginate(data, total, page, limit);
  }

  async findOne(id: string, businessId: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id, businessId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.attachHasHistory([product]);
    return product;
  }

  async findBySku(sku: string, businessId: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { sku, businessId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.attachHasHistory([product]);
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
    // See docs/backend-overview.md's "Changing a relation" convention.
    // findOne() above doesn't currently load the `category` relation,
    // so this is defensive rather than fixing a live bug today — but
    // `categoryId` is a real FK (Product.category), and Object.assign
    // alone would go stale silently the moment anything ever adds
    // `relations: { category: true }` to this entity's lookup.
    if (dto.categoryId !== undefined) {
      setRelation(
        product,
        'category',
        'categoryId',
        dto.categoryId ? { id: dto.categoryId } : null,
      );
    }
    return this.productRepo.save(product);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const product = await this.productRepo.findOne({
      where: { id, businessId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const idsWithHistory = await this.idsWithHistory([id]);
    if (idsWithHistory.has(id)) {
      throw new ConflictException(
        'Product has existing stock, invoice, or purchase history — deactivate it instead of deleting',
      );
    }

    await this.productRepo.remove(product);
  }

  /** Product ids (of the given candidates) referenced by any stock
   * transaction, invoice item, or purchase item — a single round trip
   * regardless of how many candidates are checked. */
  private async idsWithHistory(productIds: string[]): Promise<Set<string>> {
    if (productIds.length === 0) {
      return new Set();
    }
    const rows: { product_id: string }[] = await this.productRepo.manager.query(
      `SELECT product_id FROM stock_transactions WHERE product_id = ANY($1)
       UNION
       SELECT product_id FROM invoice_items WHERE product_id = ANY($1)
       UNION
       SELECT product_id FROM purchase_items WHERE product_id = ANY($1)`,
      [productIds],
    );
    return new Set(rows.map((r) => r.product_id));
  }

  private async attachHasHistory(products: Product[]): Promise<Product[]> {
    const idsWithHistory = await this.idsWithHistory(products.map((p) => p.id));
    for (const product of products) {
      product.hasHistory = idsWithHistory.has(product.id);
    }
    return products;
  }

  // recordStockIn/recordStockOut were removed from here (and from
  // ProductController) — they bypassed StockTransactionService's row lock
  // and wrote no ledger entry, so they could race with sales/purchases and
  // left no audit trail. All stock changes now go through
  // POST businesses/:businessId/products/:productId/stock-transactions/{stock-in,stock-out,adjustment}
  // (see StockTransactionController), which locks the product row and
  // records a StockTransaction for every change.
}
