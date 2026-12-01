import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

const hasSmtpConfig = Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);

const transporter = hasSmtpConfig
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    })
  : null;

export const sendEmail = async ({ to, subject, text, html }: SendMailOptions): Promise<void> => {
  if (!transporter) {
    console.log('\n[MAIL - MODO DESARROLLO (sin SMTP configurado)]');
    console.log(`Para: ${to}`);
    console.log(`Asunto: ${subject}`);
    console.log(`Contenido:\n${text}\n`);
    return;
  }

  await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
    html,
  });
};
