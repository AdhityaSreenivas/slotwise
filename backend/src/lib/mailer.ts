import { createTransport, type Transporter } from 'nodemailer';
import { config } from '../config.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export const mailEnabled = config.smtpUrl !== '';
let transport: Transporter | undefined;

export async function sendMail(mail: Mail): Promise<void> {
  transport ??= createTransport(config.smtpUrl);
  await transport.sendMail({ from: config.emailFrom, ...mail });
}
