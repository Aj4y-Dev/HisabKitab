import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
  ValueTransformer,
} from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { Supplier } from './supplier.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum SupplierTransactionType {
  PURCHASE = 'PURCHASE', // bought on credit from this supplier — outstanding increases
  PAYMENT = 'PAYMENT', // paid the supplier — outstanding decreases
  ADJUSTMENT = 'ADJUSTMENT', // manual correction — amount carries its own sign
}

// Audit trail for Supplier.outstanding, mirroring KhataEntry for
// Customer.outstanding — without this there was no way to reconstruct how
// a supplier's balance arrived at its current value.
@Entity('supplier_transactions')
@Index(['supplierId', 'createdAt'])
export class SupplierTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplierId!: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier!: Supplier;

  @Column({ type: 'varchar' })
  type!: SupplierTransactionType;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: number;

  @Column({
    name: 'balance_after',
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  balanceAfter!: number;

  // The Purchase this transaction relates to, when there is one — PURCHASE
  // and purchase-driven PAYMENT rows set this; standalone ADJUSTMENTs
  // don't. Plain uuid column (no FK relation) since a purchase shouldn't
  // be un-deletable just because its ledger history references it.
  @Column({ name: 'purchase_id', type: 'uuid', nullable: true })
  purchaseId!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
