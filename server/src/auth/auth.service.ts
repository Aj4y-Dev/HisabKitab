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
import { MailService } from 'src/common/mail/mail.service';
import { generateOtp } from 'src/common/utils/generate-otp';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(EmalOtp)
    private readonly emailOtpRepository: Repository<EmalOtp>,

    private readonly mailService: MailService,
  ) {}

  async register(registerDto: RegisterDto) {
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

    await this.userRepository.save(user);

    // Generate OTP
    const otp = generateOtp();

    // OTP expires in 2.5 minutes
    const expiresAt = new Date(Date.now() + 2.5 * 60 * 1000);

    // Save OTP
    const emailOtp = this.emailOtpRepository.create({
      email,
      otp,
      expiresAt,
    });

    await this.emailOtpRepository.save(emailOtp);

    // Send Email
    await this.mailService.sendOtp(email, otp);

    return {
      message: 'OTP sent successfully',
      userId: user.id,
    };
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
