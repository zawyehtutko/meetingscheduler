/**
 * Email utilities for external scheduling coordination
 * Supports Resend, SendGrid, and SMTP (Nodemailer)
 */

import { logger } from './logger';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';

export interface EmailOptions {
  to: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  from?: string;
}

export interface ParsedReply {
  isAcceptance?: boolean;
  selectedSlotIndex?: number; // 0, 1, or 2
  message?: string;
}

/**
 * Check if Resend is properly configured
 */
function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY;
  return !!(key && key.startsWith('re_') && key.length > 10);
}

/**
 * Check if SendGrid is properly configured (not a placeholder key)
 */
function isSendGridConfigured(): boolean {
  const key = process.env.SENDGRID_API_KEY;
  return !!(key && key.startsWith('SG.') && key.length > 20 && !key.includes('your_key'));
}

/**
 * Check if SMTP is properly configured
 */
function isSmtpConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

/**
 * Send email via the best available provider
 * Priority: SMTP (Gmail) > Resend > SendGrid
 * SMTP is preferred because Resend free tier only sends to account owner email
 */
export async function sendEmail(options: EmailOptions): Promise<{ messageId: string }> {
  // Build ordered list of available providers
  const providers: { name: string; send: () => Promise<{ messageId: string }> }[] = [];

  if (isSmtpConfigured()) {
    providers.push({ name: 'SMTP', send: () => sendViaSMTP(options) });
  }
  if (isResendConfigured()) {
    providers.push({ name: 'Resend', send: () => sendViaResend(options) });
  }
  if (isSendGridConfigured()) {
    providers.push({ name: 'SendGrid', send: () => sendViaSendGrid(options) });
  }

  if (providers.length === 0) {
    logger.error('No email provider configured! Set RESEND_API_KEY, SENDGRID_API_KEY, or SMTP credentials in .env.local', {
      to: options.to,
      subject: options.subject,
    });
    throw new Error(
      'No email provider configured. Please set up Resend, SendGrid, or SMTP credentials in your .env.local file.'
    );
  }

  // Try each provider in order, falling back on failure
  let lastError: Error | undefined;
  for (const provider of providers) {
    try {
      logger.info(`Sending email via ${provider.name}`, { to: options.to, subject: options.subject });
      return await provider.send();
    } catch (error) {
      lastError = error as Error;
      logger.warn(`${provider.name} failed, trying next provider`, {
        to: options.to,
        error: lastError.message,
        remainingProviders: providers.slice(providers.indexOf(provider) + 1).map(p => p.name),
      });
    }
  }

  // All providers failed
  logger.error('All email providers failed', {
    to: options.to,
    subject: options.subject,
    lastError: lastError?.message,
  });
  throw lastError || new Error('All email providers failed');
}

/**
 * Send email via Resend
 */
async function sendViaResend(options: EmailOptions): Promise<{ messageId: string }> {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromAddress = options.from || process.env.RESEND_FROM_EMAIL || 'Meeting Scheduler <onboarding@resend.dev>';

  try {
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: options.to,
      subject: options.subject,
      html: options.htmlBody,
      text: options.textBody || options.htmlBody.replace(/<[^>]*>/g, ''),
    });

    if (error) {
      logger.error('Resend email send failed', {
        to: options.to,
        error: error.message,
      });
      throw new Error(`Resend error: ${error.message}`);
    }

    const messageId = data?.id || `resend-${Date.now()}`;
    logger.info('Email sent via Resend', {
      to: options.to,
      messageId,
    });

    return { messageId };
  } catch (error) {
    logger.error('Resend email send failed', {
      to: options.to,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Send email via SendGrid
 */
async function sendViaSendGrid(options: EmailOptions): Promise<{ messageId: string }> {
  const sgMail = await import('@sendgrid/mail').then((m) => m.default);
  sgMail.setApiKey(process.env.SENDGRID_API_KEY!);

  const msg = {
    to: options.to,
    from: options.from || process.env.SENDGRID_FROM_EMAIL!,
    subject: options.subject,
    html: options.htmlBody,
    text: options.textBody || options.htmlBody.replace(/<[^>]*>/g, ''),
  };

  try {
    const response = await sgMail.send(msg);
    const messageId = response[0].headers['x-message-id'] || '';
    logger.info('Email sent via SendGrid', { to: options.to, messageId });
    return { messageId };
  } catch (error) {
    logger.error('SendGrid email send failed', {
      to: options.to,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Send email via SMTP using Nodemailer
 */
async function sendViaSMTP(options: EmailOptions): Promise<{ messageId: string }> {
  const host = process.env.SMTP_HOST!;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER!;
  const pass = process.env.SMTP_PASS!;
  const fromAddress = options.from || process.env.SMTP_FROM || user;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // true for 465, false for 587
    auth: {
      user,
      pass,
    },
  });

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to: options.to,
      subject: options.subject,
      html: options.htmlBody,
      text: options.textBody || options.htmlBody.replace(/<[^>]*>/g, ''),
    });

    const messageId = info.messageId || `smtp-${Date.now()}`;
    logger.info('Email sent via SMTP', {
      to: options.to,
      messageId,
      response: info.response,
    });

    return { messageId };
  } catch (error) {
    logger.error('SMTP email send failed', {
      to: options.to,
      host,
      port,
      user,
      error: (error as Error).message,
    });
    throw error;
  }
}

/**
 * Create HTML email template for scheduling proposal
 */
export function createProposalEmailTemplate(
  recipientName: string,
  senderName: string,
  meetingTitle: string,
  slots: Array<{ startTime: Date; endTime: Date }>,
  meetingLink?: string
): string {
  const slotsList = slots
    .map((slot, idx) => {
      const date = slot.startTime.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const time = slot.startTime.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `<li><strong>Option ${idx + 1}:</strong> ${date} at ${time}</li>`;
    })
    .join('');

  return `
    <html>
      <body style="font-family: Arial, sans-serif; color: #333;">
        <p>Hi ${recipientName},</p>
        
        <p>${senderName} would like to schedule a meeting: <strong>${meetingTitle}</strong></p>
        
        <p>Here are the proposed times:</p>
        <ul>
          ${slotsList}
        </ul>
        
        <p>Please reply with the number (1, 2, or 3) of your preferred time slot.</p>
        
        ${meetingLink ? `<p><a href="${meetingLink}">Join meeting</a></p>` : ''}
        
        <p>Best regards,<br>${senderName}</p>
      </body>
    </html>
  `;
}

/**
 * Create HTML email template for confirmation
 */
export function createConfirmationEmailTemplate(
  recipientName: string,
  senderName: string,
  meetingTitle: string,
  slot: { startTime: Date; endTime: Date },
  meetingLink?: string
): string {
  const date = slot.startTime.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const time = slot.startTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return `
    <html>
      <body style="font-family: Arial, sans-serif; color: #333;">
        <p>Hi ${recipientName},</p>
        
        <p>Your meeting has been confirmed!</p>
        
        <div style="background: #f5f5f5; padding: 20px; border-radius: 5px;">
          <p><strong>Meeting:</strong> ${meetingTitle}</p>
          <p><strong>Date & Time:</strong> ${date} at ${time}</p>
          ${meetingLink ? `<p><strong>Link:</strong> <a href="${meetingLink}">${meetingLink}</a></p>` : ''}
        </div>
        
        <p>Best regards,<br>${senderName}</p>
      </body>
    </html>
  `;
}

/**
 * Parse email reply to extract slot selection or acceptance
 */
export function parseEmailReply(content: string): ParsedReply {
  const result: ParsedReply = {
    message: content,
  };

  // Look for slot selection (1, 2, or 3)
  const slotMatch = content.match(/option\s+(\d)/i) || content.match(/(?:choose|prefer|choose)?\s*(\d)/);
  if (slotMatch && ['1', '2', '3'].includes(slotMatch[1])) {
    result.selectedSlotIndex = parseInt(slotMatch[1], 10) - 1;
    result.isAcceptance = true;
  }

  // Look for explicit acceptance
  if (/(?:yes|agree|confirm|ok|works for me|perfect)/i.test(content)) {
    result.isAcceptance = true;
  }

  // Look for explicit decline
  if (/(?:no|can't|cannot|not available|doesn't work|declined)/i.test(content)) {
    result.isAcceptance = false;
  }

  return result;
}
