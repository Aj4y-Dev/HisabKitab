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

    this.transporter.verify((err, success) => {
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
      console.log('Sending OTP to:', email);

      const info = await this.transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'HisabKitab Verification Code',
        html: `
        <h2>Email Verification</h2>
        <h1>${code}</h1>
      `,
      });

      console.log('Email sent successfully!');
      console.log(info);
    } catch (err) {
      console.error('Failed to send email');
      console.error(err);
    }
  }
}
