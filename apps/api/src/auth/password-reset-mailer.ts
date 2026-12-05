import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

const DEFAULT_EMAIL_FROM = 'FoundersDocK <no-reply@foundersdock.app>';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

@Injectable()
export class PasswordResetMailer {
  private readonly logger = new Logger(PasswordResetMailer.name);

  isProductionEmailMissing(): boolean {
    const isProd = process.env.NODE_ENV === 'production';
    const resendKey = process.env.RESEND_API_KEY?.trim();
    return isProd && !resendKey;
  }

  assertConfiguredForReset(): void {
    if (this.isProductionEmailMissing()) {
      throw new ServiceUnavailableException(
        'Password reset email delivery is not configured yet. Please contact support or sign in to change your password.',
      );
    }
  }

  async sendPasswordReset(toEmail: string, resetUrl: string): Promise<void> {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException(
          'Password reset email delivery is not configured yet. Please contact support or sign in to change your password.',
        );
      }
      this.logger.log(`[DEV PASSWORD RESET] to=${toEmail} url=${resetUrl}`);
      return;
    }

    const from = process.env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS);

    try {
      const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          from,
          to: [toEmail],
          subject: 'Reset your FoundersDocK password',
          text: [
            'You requested a password reset for your FoundersDocK account.',
            '',
            `Reset your password using this link (expires in 30 minutes): ${resetUrl}`,
            '',
            'If you did not request this, you can safely ignore this email.',
          ].join('\n'),
          html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;color:#111318;">
  <h2 style="font-size:18px;margin-bottom:12px;">Reset your FoundersDocK password</h2>
  <p style="font-size:14px;line-height:1.5;color:#525866;">Use the link below within 30 minutes to set a new password. Existing sessions will be signed out once updated.</p>
  <p style="margin:24px 0;"><a href="${resetUrl}" style="display:inline-block;background:#111318;color:#ffffff;padding:12px 20px;border-radius:9999px;text-decoration:none;font-size:14px;font-weight:600;">Reset Password</a></p>
  <p style="font-size:12px;color:#525866;">If you did not request a password reset, you can safely ignore this email.</p>
</div>`,
        }),
      });

      if (!response.ok) {
        this.logger.warn(`Resend password reset email failed with status ${response.status}`);
        throw new ServiceUnavailableException(
          'Unable to send password reset email right now. Please try again shortly.',
        );
      }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        throw err;
      }
      this.logger.warn('Password reset email request timed out or failed.');
      throw new ServiceUnavailableException(
        'Unable to send password reset email right now. Please try again shortly.',
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
