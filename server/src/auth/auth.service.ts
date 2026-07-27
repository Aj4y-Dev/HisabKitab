import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/auth.entity';
import { Repository } from 'typeorm';
import { EmalOtp } from './entities/email-otp.entity';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(EmalOtp)
    private readonly emailOtpRepository: Repository<EmalOtp>,
  ) {}

  async register(registerDto: RegisterDto): Promise<User> {
    const { phone, email, fullName } = registerDto;

    if (!phone || !email || !fullName) {
      throw new BadRequestException('All fields required');
    }

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const user = this.userRepository.create({ phone, email, fullName });
    return this.userRepository.save(user);
  }

  async login(loginDto: LoginDto) {
    const { identifier, password } = loginDto;

    if (!identifier || !password) {
      throw new BadRequestException('All fields required');
    }

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash!);

    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return user;
  }
}
