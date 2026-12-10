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
import { Customer } from 'src/customer/entities/customer.entity';
import { User } from 'src/auth/entities/auth.entity';
import { InvoiceItem } from 'src/invoice-item/entities/invoice-item.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum PaymentMethod {
  CASH = 'CASH',
  CREDIT = 'CREDIT',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CARD = 'CARD',
  ESEWA = 'ESEWA',
  KHALTI = 'KHALTI',
}

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  ISSUED = 'ISSUED',
  PAID = 'PAID',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  CANCELLED = 'CANCELLED',
}

@Entity('invoices')
@Index(['businessId', 'invoiceNumber'], { unique: true })
@Index(['businessId', 'createdAt'])
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId!: string | null;

  @ManyToOne(() => Customer, (customer) => customer.invoices, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'customer_id' })
  customer!: Customer | null;

  @Column({ name: 'invoice_number', type: 'varchar' })
  invoiceNumber!: string;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  subtotal!: number;

  @Column({
    name: 'tax_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  taxAmount!: number;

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

  @Column({ name: 'payment_method', type: 'varchar' })
  paymentMethod!: PaymentMethod;

  @Column({
    type: 'varchar',
    default: InvoiceStatus.ISSUED,
  })
  status!: InvoiceStatus;

  @Column({
    name: 'amount_paid',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  amountPaid!: number;

  // Not persisted — total minus amountPaid, attached by InvoiceService on
  // every read so clients don't have to reconstruct it themselves.
  due?: number;

  @Column({ type: 'text', nullable: true })
  notes!: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator!: User;

  @OneToMany(() => InvoiceItem, (item) => item.invoice)
  items!: InvoiceItem[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
