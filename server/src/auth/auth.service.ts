import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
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
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RegistrationStatus } from './enums';
import { ChoosePlanDto } from './dto/choose-plan.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from './types/jwt-payload.type';
import { RegistrationTokenPayload } from './types/registration-token.type';
import jwtConfiguration from 'src/config/jwt.config';
import { ForgetPasswordDto } from './dto/forget-password.dto';
import { generateForgetToken } from 'src/common/utils/generate-forgetToken';
import { UpdatePasswordDto } from './dto/update-password.dto';
import * as crypto from 'crypto';
import { ResendOtpDto } from './dto/resed-otp.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject(jwtConfiguration.KEY)
    private readonly jwtConfig: ConfigType<typeof jwtConfiguration>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(EmalOtp)
    private readonly emailOtpRepository: Repository<EmalOtp>,

    private readonly jwtService: JwtService,

    private readonly mailService: MailService,
  ) {}

  // Private Helper Methods

  private async generateAccessToken(userId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        iss: 'hisabkitab-api',
        aud: 'hisabkitab-client',
      },
      {
        secret: this.jwtConfig.accessSecret,
        expiresIn: this.jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  private async generateRefreshToken(userId: string): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: userId,
        iss: 'hisabkitab-api',
        aud: 'hisabkitab-client',
      },
      {
        secret: this.jwtConfig.refreshSecret,
        expiresIn: this.jwtConfig.refreshExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  private async updateRefreshToken(
    userId: string,
    refreshToken: string,
  ): Promise<void> {
    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);

    await this.userRepository.update(userId, {
      hashedRefreshToken,
    });
  }

  // Signed, short-lived stand-in for a raw userId across the multi-step
  // registration flow (register -> verify-otp -> choose-plan ->
  // set-password). Proves the caller is the one who just registered this
  // email instead of trusting whatever id they put in the request body —
  // without this, anyone who learned/guessed a pending userId could drive
  // someone else's registration to completion with a password of their
  // choosing. 30 minutes is enough to comfortably finish all three steps;
  // a stale/abandoned attempt just has to start over via /auth/register.
  private async generateRegistrationToken(userId: string): Promise<string> {
    const payload: RegistrationTokenPayload = {
      sub: userId,
      purpose: 'registration',
    };
    return this.jwtService.signAsync(payload, {
      secret: this.jwtConfig.accessSecret,
      expiresIn: '30m',
      algorithm: 'HS256',
    });
  }

  private async verifyRegistrationToken(token: string): Promise<string> {
    let payload: RegistrationTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RegistrationTokenPayload>(
        token,
        { secret: this.jwtConfig.accessSecret, algorithms: ['HS256'] },
      );
    } catch {
      throw new UnauthorizedException(
        'Registration session is invalid or has expired — please start over.',
      );
    }

    if (payload.purpose !== 'registration') {
      throw new UnauthorizedException('Invalid registration session.');
    }

    return payload.sub;
  }

  private async resumeRegistration(
    user: User,
    phone: string,
    fullName: string,
  ) {
    // keep details in sync in case they changed them on retry
    user.phone = phone;
    user.fullName = fullName;
    await this.userRepository.save(user);

    switch (user.registrationStatus) {
      case RegistrationStatus.PENDING_PLAN:
        return {
          message: 'Continue registration',
          registrationToken: await this.generateRegistrationToken(user.id),
          nextStep: 'choose-plan',
        };
      case RegistrationStatus.PENDING_PASSWORD:
        return {
          message: 'Continue registration',
          registrationToken: await this.generateRegistrationToken(user.id),
          nextStep: 'set-password',
        };
      default: // not yet verified — treat as pre-OTP stage
        return this.issueOtpAndRespond(user);
    }
  }

  private async issueOtpAndRespond(user: User) {
    const existing = await this.emailOtpRepository.findOne({
      where: { email: user.email, used: false },
      order: { createdAt: 'DESC' },
    });

    if (existing && existing.expiresAt > new Date()) {
      return {
        message: 'OTP already sent, check your email',
        registrationToken: await this.generateRegistrationToken(user.id),
        nextStep: 'verify-otp',
      };
    }

    if (existing) {
      await this.emailOtpRepository.remove(existing);
    }

    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 2.5 * 60 * 1000);

    const emailOtp = this.emailOtpRepository.create({
      email: user.email,
      otp,
      expiresAt,
    });
    await this.emailOtpRepository.save(emailOtp);
    await this.mailService.sendOtp(user.email, otp);

    return {
      message: 'OTP sent successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'verify-otp',
    };
  }

  //other services

  async register(registerDto: RegisterDto) {
    const { phone, email, fullName } = registerDto;

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      if (existingUser.registrationStatus === RegistrationStatus.COMPLETED) {
        throw new ConflictException('Email already exists');
      }
      // abandoned mid-flow — resume instead of blocking
      return this.resumeRegistration(existingUser, phone, fullName);
    }

    const user = this.userRepository.create({ phone, email, fullName });
    await this.userRepository.save(user);
    return this.issueOtpAndRespond(user);
  }

  async login(loginDto: LoginDto) {
    const { identifier, password } = loginDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (
      user.registrationStatus !== RegistrationStatus.COMPLETED ||
      !user.passwordHash
    ) {
      // Deliberately the same generic message as a wrong password below —
      // revealing that this email is mid-registration (plus its userId and
      // next step) let an attacker learn enough to drive someone else's
      // registration to completion via set-password. The real owner
      // resumes via POST /auth/register with the same email, which already
      // picks the flow back up and issues a fresh registrationToken.
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);

    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
    };

    const accessToken = await this.generateAccessToken(user.id);

    const refreshToken = await this.generateRefreshToken(user.id);

    await this.updateRefreshToken(user.id, refreshToken);

    return {
      message: 'Login successfully',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto) {
    const { registrationToken, otp } = verifyOtpDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    const emailOtp = await this.emailOtpRepository.findOne({
      where: {
        email: user.email,
        otp,
        used: false,
      },
    });

    if (!emailOtp) {
      throw new BadRequestException('Invalid Otp');
    }

    if (emailOtp.expiresAt < new Date()) {
      throw new BadRequestException('OTP has expired');
    }

    emailOtp.used = true;

    await this.emailOtpRepository.save(emailOtp);

    user.isVerified = true;

    user.registrationStatus = RegistrationStatus.PENDING_PLAN;

    await this.userRepository.save(user);

    return {
      message: 'OTP verified successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'choose-plan',
    };
  }

  async chooseplan(choosePlanDto: ChoosePlanDto) {
    const { registrationToken, tenantType } = choosePlanDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (!user.isVerified) {
      throw new BadRequestException('Verify your email first');
    }

    if (user.registrationStatus !== RegistrationStatus.PENDING_PLAN) {
      throw new BadRequestException('User is not eligible to choose a plan.');
    }

    user.intendedTenantType = tenantType;

    user.registrationStatus = RegistrationStatus.PENDING_PASSWORD;

    await this.userRepository.save(user);

    return {
      message: 'Plan selected successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'set-password',
    };
  }

  async setPassword(setPasswordDto: SetPasswordDto) {
    const { registrationToken, password } = setPasswordDto;
    const userId = await this.verifyRegistrationToken(registrationToken);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.registrationStatus !== RegistrationStatus.PENDING_PASSWORD) {
      throw new BadRequestException(
        'Please complete previous registration steps.',
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    user.passwordHash = passwordHash;

    user.isActive = true;

    user.registrationStatus = RegistrationStatus.COMPLETED;

    await this.userRepository.save(user);

    const accessToken = await this.generateAccessToken(user.id);

    const refreshToken = await this.generateRefreshToken(user.id);

    await this.updateRefreshToken(user.id, refreshToken);

    return {
      message: 'Password set successfully',
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  async refreshTokens(user: { id: string; refreshToken: string }) {
    const existingUser = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.hashedRefreshToken')
      .where('user.id = :id', { id: user.id })
      .getOne();

    if (!existingUser) {
      throw new UnauthorizedException('Need to Login first');
    }

    const matches = await bcrypt.compare(
      user.refreshToken,
      existingUser.hashedRefreshToken!,
    );

    if (!matches) {
      throw new UnauthorizedException();
    }

    const accessToken = await this.generateAccessToken(existingUser.id);

    const refreshToken = await this.generateRefreshToken(existingUser.id);

    await this.updateRefreshToken(existingUser.id, refreshToken);

    return {
      message: 'refresh access token successfully',
      accessToken,
      refreshToken,
    };
  }

  async forgetPassword(forgetPasswordDto: ForgetPasswordDto) {
    const { identifier } = forgetPasswordDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.passwordResetToken', 'user.passwordResetExpires'])
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      return {
        message:
          'If an account with that email or phone exists, a password reset link has been sent.',
      };
    }

    // Generate reset token
    const resetToken = generateForgetToken();

    // Hash the token before storing
    const hashedToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    user.passwordResetToken = hashedToken;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);

    await this.userRepository.save(user);

    // Build the frontend reset URL
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

    // Send email
    await this.mailService.sendForgetPassUrl(user.email, resetUrl);

    return {
      message: 'Password reset link sent successfully.',
    };
  }

  async updatePassword(updatePasswordDto: UpdatePasswordDto) {
    const { token, newPassword } = updatePasswordDto;

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect([
        'user.passwordHash',
        'user.passwordResetToken',
        'user.passwordResetExpires',
      ])
      .where('user.passwordResetToken = :hashedToken', { hashedToken })
      .andWhere('user.passwordResetExpires > :now', {
        now: new Date(),
      })
      .getOne();

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Hash the new password
    user.passwordHash = await bcrypt.hash(newPassword, 10);

    // Invalidate the reset token
    user.passwordResetToken = null;
    user.passwordResetExpires = null;

    // Optional: log out all devices
    user.hashedRefreshToken = null;

    await this.userRepository.save(user);

    return {
      message: 'Password updated successfully.',
    };
  }

  async logout(userId: string) {
    await this.userRepository.update(
      { id: userId },
      { hashedRefreshToken: null },
    );

    return { message: 'Logged out successfully.' };
  }

  async resendCode(resendOtpDto: ResendOtpDto) {
    const { identifier } = resendOtpDto;

    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :identifier', { identifier })
      .orWhere('user.phone = :identifier', { identifier })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.isVerified) {
      throw new BadRequestException('Account is already verified.');
    }

    const emailOtp = await this.emailOtpRepository.findOne({
      where: {
        email: user.email,
        used: false,
      },
      order: {
        createdAt: 'DESC',
      },
    });

    if (emailOtp && emailOtp.expiresAt > new Date()) {
      throw new BadRequestException(
        'Current OTP is still valid. Please wait before requesting another.',
      );
    }

    // Mark old OTP as used
    if (emailOtp) {
      await this.emailOtpRepository.remove(emailOtp);
    }

    // Generate OTP
    const otp = generateOtp();

    // OTP expires in 2.5 minutes
    const expiresAt = new Date(Date.now() + 2.5 * 60 * 1000);

    // Save OTP
    const newOtp = this.emailOtpRepository.create({
      email: user.email,
      otp,
      expiresAt,
    });

    await this.emailOtpRepository.save(newOtp);

    // Send Email
    await this.mailService.sendOtp(user.email, otp);

    return {
      message: 'OTP sent successfully',
      registrationToken: await this.generateRegistrationToken(user.id),
      nextStep: 'verify-otp',
    };
  }
}
