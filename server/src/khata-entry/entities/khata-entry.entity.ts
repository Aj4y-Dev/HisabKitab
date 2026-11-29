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
import { Customer } from 'src/customer/entities/customer.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum KhataEntryType {
  CREDIT_SALE = 'CREDIT_SALE', // customer bought on credit — outstanding increases
  PAYMENT = 'PAYMENT', // customer paid — outstanding decreases
  REFUND = 'REFUND', // money returned to customer — outstanding decreases
  ADJUSTMENT = 'ADJUSTMENT', // manual correction — amount carries its own sign
}

@Entity('khata_entries')
@Index(['customerId', 'createdAt']) // statement queries always filter by customer + sort by date
export class KhataEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => Customer, (customer) => customer.khataEntries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'customer_id' })
  customer!: Customer;

  @Column({ type: 'varchar' })
  type!: KhataEntryType;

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

  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  referenceId!: string | null;

  @Column({ type: 'text', nullable: true })
  notes!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
