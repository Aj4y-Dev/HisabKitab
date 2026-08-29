import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Staff } from 'src/staff/entities/staff.entity';

@Entity('permissions')
@Unique(['staffId', 'resource', 'action']) // prevents duplicate rows for the same staff+resource+action
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'staff_id', type: 'uuid' })
  staffId!: string;

  @ManyToOne(() => Staff, (staff) => staff.permissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'staff_id' })
  staff!: Staff;

  @Column({ type: 'varchar' })
  resource!: string;

  @Column({ type: 'varchar' })
  action!: string;

  @Column({ type: 'boolean', default: false })
  granted!: boolean;
}
