import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email';
import { logger } from '@/lib/logger';

/**
 * POST /api/email/test-reply
 * Test endpoint to verify email sending works
 * Body: { "to": "recipient@example.com", "subject": "Test", "message": "Hello" }
 */
export async function POST(request: NextRequest) {
  try {
    const { to, subject, message } = await request.json();

    if (!to) {
      return NextResponse.json(
        { error: 'Missing "to" email address in request body' },
        { status: 400 }
      );
    }

    const result = await sendEmail({
      to,
      subject: subject || 'Test Email from Meeting Scheduler',
      htmlBody: `
        <html>
          <body style="font-family: Arial, sans-serif; color: #333; max-width: 500px; margin: 0 auto;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 12px 12px 0 0;">
              <h2 style="color: white; margin: 0;">Test Email</h2>
            </div>
            <div style="padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
              <p>${message || 'This is a test email from your AI Meeting Scheduler.'}</p>
              <p>If you received this, your email configuration is working correctly!</p>
              <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
                Sent at: ${new Date().toISOString()}
              </p>
            </div>
          </body>
        </html>
      `,
      textBody: message || 'Test email from Meeting Scheduler. Email configuration is working!',
    });

    logger.info('Test email sent successfully', { to, messageId: result.messageId });

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
      message: `Email sent to ${to} successfully!`,
    });
  } catch (error) {
    logger.error('Test email failed', { error: (error as Error).message });

    return NextResponse.json(
      {
        success: false,
        error: (error as Error).message,
        hint: 'Check your email provider configuration in .env.local (RESEND_API_KEY, SENDGRID_API_KEY, or SMTP_* settings)',
      },
      { status: 500 }
    );
  }
}
