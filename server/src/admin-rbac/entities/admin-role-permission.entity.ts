import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AdminRole } from './admin-role.entity';

// One row = one resource:action grant for a role. "*" for either column
// means "all" — e.g. (resource: '*', action: '*') for SUPER_ADMIN.
@Entity('admin_role_permissions')
@Index(['roleId', 'resource', 'action'], { unique: true })
export class AdminRolePermission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: string;

  @ManyToOne(() => AdminRole, (role) => role.permissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'role_id' })
  role!: AdminRole;

  @Column({ type: 'varchar' })
  resource!: string;

  @Column({ type: 'varchar' })
  action!: string;
}
