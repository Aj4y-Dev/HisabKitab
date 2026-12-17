import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  ValueTransformer,
  Index,
} from 'typeorm';
import { Family } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum FamilyExpensePaymentMethod {
  CASH = 'CASH',
  CARD = 'CARD',
  BANK_TRANSFER = 'BANK_TRANSFER',
  ESEWA = 'ESEWA',
  KHALTI = 'KHALTI',
}

@Entity('family_expenses')
@Index(['familyId', 'date'])
export class FamilyExpense {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @ManyToOne(() => Family, (family) => family.expenses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family!: Family;

  @Column({ name: 'member_id', type: 'uuid', nullable: true })
  memberId!: string | null;

  @ManyToOne(() => FamilyMember, (member) => member.expenses, {
    onDelete: 'SET NULL', // expense stays even if the member who paid is removed
    nullable: true,
  })
  @JoinColumn({ name: 'member_id' })
  member!: FamilyMember | null;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: number;

  @Column({ type: 'varchar', nullable: true })
  category!: string;

  @Column({ type: 'date' })
  date!: Date;

  @Column({ name: 'payment_method', type: 'varchar', nullable: true })
  paymentMethod!: FamilyExpensePaymentMethod;

  @Column({ name: 'is_shared', type: 'boolean', default: false })
  isShared!: boolean;

  // ASSUMPTION: array of FamilyMember IDs splitting this expense.
  // Adjust the shape here if you actually need per-member split amounts
  // (e.g. [{ memberId, amount }]) rather than a flat list of who's included.
  @Column({ name: 'shared_with', type: 'jsonb', nullable: true })
  sharedWith!: string[] | null;

  @Column({ name: 'attachment_url', type: 'varchar', nullable: true })
  attachmentUrl!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string;
}
