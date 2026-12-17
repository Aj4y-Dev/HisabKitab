import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  ValueTransformer,
  Index,
} from 'typeorm';
import { Family } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { GoalContribution } from 'src/goal-contribution/entities/goal-contribution.entity';

const decimalTransformer: ValueTransformer = {
  to: (value?: number) => value,
  from: (value?: string) =>
    value === null || value === undefined ? value : parseFloat(value),
};

export enum SavingsGoalStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  PAUSED = 'PAUSED',
  CANCELLED = 'CANCELLED',
}

@Entity('savings_goals')
@Index(['familyId'])
export class SavingsGoal {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @ManyToOne(() => Family, (family) => family.savingsGoals, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'family_id' })
  family!: Family;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  type!: string;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId!: string | null;

  @ManyToOne(() => FamilyMember, (member) => member.ownedGoals, {
    onDelete: 'SET NULL', // goal survives even if the owning member is removed — becomes a shared/unowned family goal
    nullable: true,
  })
  @JoinColumn({ name: 'owner_id' })
  owner!: FamilyMember | null;

  @Column({
    name: 'target_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
  })
  targetAmount!: number;

  @Column({
    name: 'current_balance',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  currentBalance!: number;

  @Column({ name: 'expected_date', type: 'date', nullable: true })
  expectedDate!: Date;

  @Column({
    type: 'varchar',
    default: SavingsGoalStatus.ACTIVE,
  })
  status!: SavingsGoalStatus;

  @OneToMany(() => GoalContribution, (c) => c.goal)
  contributions!: GoalContribution[];
}
