import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
import { ApiHideProperty } from '@nestjs/swagger';

@Entity('email_otps')
export class EmalOtp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  email!: string;

  @ApiHideProperty()
  @Column()
  otp!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({
    default: false,
  })
  used!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
