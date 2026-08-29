import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Business } from 'src/businesses/entities/business.entity';
import { User } from 'src/auth/entities/auth.entity';
//import { Permission } from 'src/permission/entities/permission.entity'; need to add further

export enum StaffStatus {
  INVITED = 'INVITED', // record created, no linked account yet
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  REMOVED = 'REMOVED',
}

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'business_id', type: 'uuid' })
  businessId!: string;

  @ManyToOne(() => Business, (business) => business.staff, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'business_id' })
  business!: Business;

  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId!: string | null;

  @ManyToOne(() => User, (user) => user.staffMemberships, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'account_id' })
  account!: User | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  phone!: string;

  @Column({ type: 'varchar', nullable: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  role!: string;

  @Column({
    type: 'varchar',
    default: StaffStatus.INVITED,
  })
  status!: StaffStatus;

  //   @OneToMany(() => Permission, (permission) => permission.staff)
  //   permissions!: Permission[];

  @CreateDateColumn({ name: 'joined_at', type: 'timestamp' })
  joinedAt!: Date;
}
