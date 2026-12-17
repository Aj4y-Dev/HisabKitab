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
import { KhataEntry } from 'src/khata-entry/entities/khata-entry.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';

// Postgres numeric/decimal columns come back as strings from the driver.
// This keeps entity values as real numbers without losing precision on write.
const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

@Entity('customers')
@Index(['businessId'])
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, (business) => business.customers, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  phone!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'text', nullable: true })
  address!: string;

  @Column({ type: 'varchar', nullable: true })
  pan!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string;

  @Column({
    name: 'total_purchases',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  totalPurchases!: number;

  @Column({
    name: 'total_credit',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  totalCredit!: number;

  @Column({
    name: 'total_payments',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  totalPayments!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  outstanding!: number;

  @OneToMany(() => KhataEntry, (entry) => entry.customer)
  khataEntries!: KhataEntry[];

  @OneToMany(() => Invoice, (invoice) => invoice.customer)
  invoices!: Invoice[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  // Not persisted — the most recent of this customer's invoices/khata
  // entries, computed by CustomerService on every read (backend-gaps.md
  // #20). Deliberately not denormalized into a stored column.
  lastActivityAt?: string | null;
}
