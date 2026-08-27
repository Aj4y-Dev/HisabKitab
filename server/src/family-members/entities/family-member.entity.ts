import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('family_members')
export class FamilyMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  family_id!: string;

  @Column({ type: 'uuid' })
  account_id!: string;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  relationship!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  phone!: string;

  @Column({ type: 'date', nullable: true })
  dob!: Date;

  @Column({ type: 'varchar', nullable: true })
  occupation!: string;

  @Column({
    type: 'decimal',
    nullable: true,
  })
  monthly_income!: number;

  @Column({ type: 'varchar', nullable: true })
  role!: string;

  @Column({ type: 'varchar', nullable: true })
  status!: string;

  @CreateDateColumn({ type: 'timestamp' })
  joined_at!: Date;
}
