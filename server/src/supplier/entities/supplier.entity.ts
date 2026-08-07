import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SupplierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('suppliers')
export class Supplier {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /**
   * TEMPORARY:
   * Currently associates the supplier with the authenticated user.
   *
   * FUTURE:
   * Replace this with tenantId/businessId when the
   * Tenant/Business module is implemented.
   */
  @Column({
    name: 'owner_id',
    type: 'uuid',
  })
  ownerId!: string;

  @Column({
    type: 'varchar',
    length: 100,
  })
  name!: string;

  @Column({
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  company?: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  address?: string;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phone?: string;

  @Column({
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  email?: string;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  pan?: string;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  outstanding!: number;

  @Column({
    type: 'enum',
    enum: SupplierStatus,
    default: SupplierStatus.ACTIVE,
  })
  status!: SupplierStatus;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
