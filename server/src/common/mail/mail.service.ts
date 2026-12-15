import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    this.transporter.verify((err) => {
      if (err) {
        console.error('SMTP Connection Failed');
        console.error(err);
      } else {
        console.log('SMTP Connected Successfully');
      }
    });
  }

  async sendOtp(email: string, code: string) {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'Verify Your HisabKitab Account',
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
          <h2 style="color: #2563eb;">Email Verification</h2>

          <p>Hello,</p>

          <p>
            Thank you for registering with <strong>HisabKitab</strong>.
            Please use the verification code below to verify your email address.
          </p>

          <div
            style="
              background: #f4f4f5;
              border: 1px solid #e5e7eb;
              border-radius: 8px;
              padding: 20px;
              text-align: center;
              margin: 24px 0;
            "
          >
            <h1
              style="
                margin: 0;
                font-size: 36px;
                letter-spacing: 8px;
                color: #111827;
              "
            >
              ${code}
            </h1>
          </div>

          <p>
            This verification code will expire in
            <strong>2.30 minutes</strong>.
          </p>

          <p>
            If you did not create an account, you can safely ignore this email.
          </p>

          <hr style="margin: 32px 0; border: none; border-top: 1px solid #e5e7eb;" />

          <p style="font-size: 12px; color: #6b7280;">
            This is an automated email from HisabKitab. Please do not reply to this message.
          </p>
        </div>
      `,
      });

      console.log('OTP email sent successfully');
      console.log('Message ID:', info.messageId);
    } catch (error) {
      console.error('Failed to send OTP email');
      console.error(error);
    }
  }

  async sendForgetPassUrl(email: string, url: string) {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'Reset Your HisabKitab Password',
        html: `
        <h2>Password Reset</h2>

        <p>We received a request to reset your password.</p>

        <p>
          Click the button below to reset it:
        </p>

        <a
          href="${url}"
          style="
            display:inline-block;
            padding:12px 24px;
            background:#2563eb;
            color:#ffffff;
            text-decoration:none;
            border-radius:6px;
          "
        >
          Reset Password
        </a>

        <p>This link expires in <strong>15 minutes</strong>.</p>

        <p>If you didn't request this, you can safely ignore this email.</p>
      `,
      });

      console.log('Password reset email sent');
      console.log(info.messageId);
    } catch (error) {
      console.error('Failed to send reset email');
      console.error(error);
    }
  }

  async sendAdminInvite(email: string, acceptUrl: string, roleName: string) {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: "You've been invited to HisabKitab Admin",
        html: `
        <h2>Admin invitation</h2>

        <p>
          You've been invited to join the HisabKitab admin panel as
          <strong>${roleName}</strong>.
        </p>

        <p>
          Click the button below to set your password and finish
          setting up your account:
        </p>

        <a
          href="${acceptUrl}"
          style="
            display:inline-block;
            padding:12px 24px;
            background:#2563eb;
            color:#ffffff;
            text-decoration:none;
            border-radius:6px;
          "
        >
          Accept Invite
        </a>

        <p>This link expires in <strong>24 hours</strong>.</p>

        <p>If you weren't expecting this invitation, you can safely ignore this email.</p>
      `,
      });

      console.log('Admin invite email sent');
      console.log(info.messageId);
    } catch (error) {
      console.error('Failed to send admin invite email');
      console.error(error);
    }
  }

  async sendStaffInvite(
    email: string,
    acceptUrl: string,
    businessName: string,
    role: string,
  ) {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: `You've been invited to join ${businessName} on HisabKitab`,
        html: `
        <h2>Staff invitation</h2>

        <p>
          You've been invited to join <strong>${businessName}</strong> on
          HisabKitab as <strong>${role}</strong>.
        </p>

        <p>
          Click the button below to log in or register, then accept the
          invitation:
        </p>

        <a
          href="${acceptUrl}"
          style="
            display:inline-block;
            padding:12px 24px;
            background:#2563eb;
            color:#ffffff;
            text-decoration:none;
            border-radius:6px;
          "
        >
          Accept Invite
        </a>

        <p>This link expires in <strong>7 days</strong>.</p>

        <p>If you weren't expecting this invitation, you can safely ignore this email.</p>
      `,
      });

      console.log('Staff invite email sent');
      console.log(info.messageId);
    } catch (error) {
      console.error('Failed to send staff invite email');
      console.error(error);
    }
  }

  async sendFamilyMemberInvite(
    email: string,
    acceptUrl: string,
    familyName: string,
    role: string,
  ) {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: `You've been invited to join ${familyName} on HisabKitab`,
        html: `
        <h2>Family invitation</h2>

        <p>
          You've been invited to join <strong>${familyName}</strong> on
          HisabKitab as <strong>${role}</strong>.
        </p>

        <p>
          Click the button below to log in or register, then accept the
          invitation:
        </p>

        <a
          href="${acceptUrl}"
          style="
            display:inline-block;
            padding:12px 24px;
            background:#2563eb;
            color:#ffffff;
            text-decoration:none;
            border-radius:6px;
          "
        >
          Accept Invite
        </a>

        <p>This link expires in <strong>7 days</strong>.</p>

        <p>If you weren't expecting this invitation, you can safely ignore this email.</p>
      `,
      });

      console.log('Family member invite email sent');
      console.log(info.messageId);
    } catch (error) {
      console.error('Failed to send family member invite email');
      console.error(error);
    }
  }

  // Deliberately never includes WHY the account was deleted or any
  // admin note — see AdminAccountsService.softDelete and the Phase 7
  // purge job's own comment on this.
  async sendAccountPurgeWarning(email: string, purgeDate: Date) {
    try {
      const formattedDate = purgeDate.toISOString().slice(0, 10);
      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'Your HisabKitab account will be permanently deleted soon',
        html: `
        <h2>Account deletion reminder</h2>

        <p>
          Your HisabKitab account is scheduled to be permanently deleted on
          <strong>${formattedDate}</strong>. This also removes any businesses
          or families you own.
        </p>

        <p>
          If this is unexpected, contact support before that date to restore
          your account.
        </p>
      `,
      });

      console.log('Account purge warning email sent');
      console.log(info.messageId);
    } catch (error) {
      console.error('Failed to send account purge warning email');
      console.error(error);
    }
  }
}
