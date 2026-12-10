import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  OneToMany,
  ValueTransformer,
} from 'typeorm';

const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : parseFloat(value),
};
import { User } from 'src/auth/entities/auth.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Customer } from 'src/customer/entities/customer.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { Product } from 'src/product/entities/product.entity';
import { Category } from 'src/category/entities/category.entity';
import { Expense } from 'src/expense/entities/expense.entity';

export enum BusinessStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
}

@Entity('businesses')
export class Business {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: string;

  @ManyToOne(() => User, (user) => user.businesses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'account_id' })
  account!: User;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ name: 'pan_number', type: 'varchar', nullable: true })
  panNumber!: string;

  @Column({ name: 'vat_number', type: 'varchar', nullable: true })
  vatNumber!: string;

  @Column({ name: 'reg_number', type: 'varchar', nullable: true })
  regNumber!: string;

  @Column({ name: 'logo_url', type: 'varchar', nullable: true })
  logoUrl!: string;

  @Column({ name: 'business_type', type: 'varchar', nullable: true })
  businessType!: string;

  @Column({ type: 'varchar', nullable: true })
  industry!: string;

  @Column({ type: 'varchar', nullable: true })
  currency!: string;

  @Column({ type: 'varchar', nullable: true })
  timezone!: string;

  @Column({ type: 'varchar', nullable: true })
  language!: string;

  @Column({ name: 'fiscal_year', type: 'varchar', nullable: true })
  fiscalYear!: string;

  // backend-gaps.md #7 — applied by InvoiceService.generateInvoiceNumber()
  // in place of the hardcoded 'INV-' prefix when set.
  @Column({ name: 'invoice_number_prefix', type: 'varchar', nullable: true })
  invoiceNumberPrefix!: string | null;

  // backend-gaps.md #7 — the fallback taxRate ProductService.create()
  // uses for a new product that doesn't specify its own.
  @Column({
    name: 'default_tax_rate',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  defaultTaxRate!: number | null;

  @Column({ type: 'text', nullable: true })
  address!: string;

  @Column({ name: 'contact_number', type: 'varchar', nullable: true })
  contactNumber!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  website!: string;

  @Column({
    type: 'varchar',
    default: BusinessStatus.ACTIVE,
  })
  status!: BusinessStatus;

  // Set together by the admin suspend/reactivate actions — see the
  // matching comment on Family for why suspendedBy has no DB-level FK.
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt!: Date | null;

  @Column({ name: 'suspended_reason', type: 'text', nullable: true })
  suspendedReason!: string | null;

  @Column({ name: 'suspended_by', type: 'uuid', nullable: true })
  suspendedBy!: string | null;

  @OneToMany(() => Staff, (staff) => staff.business)
  staff!: Staff[];

  @OneToMany(() => Customer, (customer) => customer.business)
  customers!: Customer[];

  @OneToMany(() => Supplier, (supplier) => supplier.business)
  suppliers!: Supplier[];

  @OneToMany(() => Product, (product) => product.business)
  products!: Product[];

  @OneToMany(() => Category, (category) => category.business)
  categories!: Category[];

  @OneToMany(() => Expense, (expense) => expense.business)
  expenses!: Expense[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
