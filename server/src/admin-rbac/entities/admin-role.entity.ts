import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
} from 'typeorm';
import { AdminRoleName } from '../enums';
import { AdminRolePermission } from './admin-role-permission.entity';

@Entity('admin_roles')
export class AdminRole {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true })
  name!: AdminRoleName;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @OneToMany(() => AdminRolePermission, (p) => p.role)
  permissions!: AdminRolePermission[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
