import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity('email_otps')
export class EmalOtp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  email!: string;

  @Column()
  otp!: string;

  @Column()
  expiresAt!: Date;

  @Column({
    default: false,
  })
  used!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
