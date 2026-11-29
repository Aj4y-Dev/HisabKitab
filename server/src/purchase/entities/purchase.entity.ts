import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  ValueTransformer,
  OneToMany,
  Index,
} from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { PurchaseItem } from 'src/purchase-item/entities/purchase-item.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum PurchaseStatus {
  ORDERED = 'ORDERED',
  RECEIVED = 'RECEIVED',
  CANCELLED = 'CANCELLED',
}

export enum PurchasePaymentStatus {
  UNPAID = 'UNPAID',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
}

@Entity('purchases')
@Index(['businessId'])
@Index(['businessId', 'createdAt'])
export class Purchase {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplierId!: string;

  @ManyToOne(() => Supplier, (supplier) => supplier.purchases, {
    onDelete: 'RESTRICT', // don't let a supplier be deleted while purchase history references it
  })
  @JoinColumn({ name: 'supplier_id' })
  supplier!: Supplier;

  @Column({ name: 'purchase_date', type: 'date' })
  purchaseDate!: Date;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  subtotal!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  tax!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  discount!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  total!: number;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    default: PurchasePaymentStatus.UNPAID,
  })
  paymentStatus!: PurchasePaymentStatus;

  // Running total of payments recorded against this purchase — needed to
  // compute PARTIAL vs PAID correctly and to reject overpayment, instead
  // of recordPayment() blindly flipping paymentStatus to PARTIAL on any
  // amount. NOTE: additive column, applied via the project's existing
  // `synchronize: true` (no migration tooling exists in this repo yet) —
  // see audit remediation report for the follow-up to convert this to a
  // proper migration.
  @Column({
    name: 'amount_paid',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  amountPaid!: number;

  @Column({
    type: 'varchar',
    default: PurchaseStatus.ORDERED,
  })
  status!: PurchaseStatus;

  @OneToMany(() => PurchaseItem, (item) => item.purchase)
  items!: PurchaseItem[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
