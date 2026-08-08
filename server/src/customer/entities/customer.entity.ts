import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('customers')
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  businessId!: string; // TEMPORARY: holds the authenticated user's id until Business entity exists

  @Column()
  name!: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  pan?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalPurchases!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalCredit!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  outstanding!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalPayments!: number;

  @CreateDateColumn()
  createdAt!: Date;
}
