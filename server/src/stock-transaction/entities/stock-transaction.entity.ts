import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Product } from 'src/product/entities/product.entity';
import { User } from 'src/auth/entities/auth.entity';

export enum StockTransactionType {
  STOCK_IN = 'STOCK_IN', // received from supplier — increases stock
  STOCK_OUT = 'STOCK_OUT', // manual removal (damage, loss) — decreases stock
  SALE = 'SALE', // sold via invoice — decreases stock
  RETURN = 'RETURN', // customer returned goods — increases stock
  ADJUSTMENT = 'ADJUSTMENT', // manual recount correction — quantity carries its own sign
}

@Entity('stock_transactions')
@Index(['productId', 'createdAt']) // stock history queries filter by product, sort by date
@Index(['businessId', 'createdAt'])
export class StockTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product, (product) => product.stockTransactions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product!: Product;

  @Column({ type: 'varchar' })
  type!: StockTransactionType;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({ name: 'prev_stock', type: 'int' })
  prevStock!: number;

  @Column({ name: 'new_stock', type: 'int' })
  newStock!: number;

  @Column({ type: 'text', nullable: true })
  reason!: string;

  @Column({ name: 'performed_by', type: 'uuid', nullable: true })
  performedBy!: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'performed_by' })
  performer!: User | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
