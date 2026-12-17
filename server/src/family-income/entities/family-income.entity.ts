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

@Entity('family_incomes')
@Index(['familyId', 'date'])
export class FamilyIncome {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @ManyToOne(() => Family, (family) => family.incomes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family!: Family;

  @Column({ name: 'member_id', type: 'uuid' })
  memberId!: string;

  @ManyToOne(() => FamilyMember, (member) => member.incomes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'member_id' })
  member!: FamilyMember;

  @Column({ type: 'varchar', nullable: true })
  source!: string;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount!: number;

  @Column({ type: 'date' })
  date!: Date;

  @Column({ type: 'varchar', nullable: true })
  category!: string;

  @Column({ type: 'text', nullable: true })
  notes!: string;
}
