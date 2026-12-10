import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
  ValueTransformer,
  OneToMany,
} from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Category } from 'src/category/entities/category.entity';
import { StockTransaction } from 'src/stock-transaction/entities/stock-transaction.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum ProductStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  DISCONTINUED = 'DISCONTINUED',
}

@Entity('products')
@Index(['businessId', 'sku'], { unique: true, where: '"sku" IS NOT NULL' })
// The unique index above is partial (sku IS NOT NULL) so it can't serve
// plain businessId-only lookups (findAll/findLowStock) for products
// without a sku — this plain index covers that.
@Index(['businessId'])
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, (business) => business.products, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  categoryId!: string | null;

  @ManyToOne(() => Category, (category) => category.products, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'category_id' })
  category!: Category | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  sku!: string;

  @Column({ type: 'varchar', nullable: true })
  barcode!: string;

  @Column({ type: 'varchar', nullable: true })
  brand!: string;

  @Column({ type: 'varchar', nullable: true })
  unit!: string;

  /**
   * Cost price. Visible to any caller with access to this business
   * (returned on normal product read/list endpoints) — NOT hidden from
   * this schema, since hiding it here would misdocument actual behavior.
   * The margin-sensitive *aggregate* cost report
   * (GET .../reports/product-costs) is the one place this data is
   * actually role-gated (OWNER/ADMIN only, see PurchaseItemController).
   */
  @Column({
    name: 'purchase_price',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  purchasePrice!: number;

  @Column({
    name: 'selling_price',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  sellingPrice!: number;

  @Column({
    name: 'tax_rate',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  taxRate!: number;

  @Column({ type: 'text', nullable: true })
  description!: string;

  @Column({ type: 'jsonb', nullable: true })
  images!: string[];

  @Column({ name: 'current_stock', type: 'int', default: 0 })
  currentStock!: number;

  @Column({ name: 'min_stock', type: 'int', default: 0 })
  minStock!: number;

  @Column({
    type: 'varchar',
    default: ProductStatus.ACTIVE,
  })
  status!: ProductStatus;

  @OneToMany(() => StockTransaction, (txn) => txn.product)
  stockTransactions!: StockTransaction[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // Not persisted — whether any stock transaction, invoice item, or
  // purchase item references this product. Attached by ProductService on
  // every read so the UI can show "Delete" only when it's actually safe
  // (see ProductService.remove(), which enforces the same check as a 409).
  hasHistory?: boolean;
}
