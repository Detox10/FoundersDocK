import { Injectable, Logger } from '@nestjs/common';

export const DEFAULT_EMAIL_FROM = 'FoundersDocK <no-reply@foundersdock.app>';
export const RESEND_ENDPOINT = 'https://api.resend.com/emails';
export const RESEND_TIMEOUT_MS = 10_000;

export function escapeEmailHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveWebOriginUrl(path: string): string {
  const rawOrigin = process.env.WEB_ORIGIN?.split(',')[0]?.trim().replace(/\/+$/, '');
  const base = rawOrigin && /^https?:\/\//i.test(rawOrigin) ? rawOrigin : 'http://localhost:3000';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export interface ResendEmailPayload {
  toEmail: string;
  subject: string;
  text: string;
  html: string;
}

export interface NotificationEmailInput {
  toEmail: string;
  subject: string;
  heading: string;
  bodyLines: string[];
  ctaLabel?: string;
  ctaPath?: string;
}

/**
 * Shared Resend HTTP email transport for transactional notifications & digests.
 * Never throws or crashes when RESEND_API_KEY is unset; logs in non-production and safely skips in production.
 */
export async function sendResendEmailHttp(payload: ResendEmailPayload): Promise<{
  ok: boolean;
  status?: number;
}> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return { ok: false };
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
        to: [payload.toEmail],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendNotification(input: NotificationEmailInput): Promise<{ delivered: boolean }> {
    const ctaUrl = input.ctaPath ? resolveWebOriginUrl(input.ctaPath) : undefined;
    const resendKey = process.env.RESEND_API_KEY?.trim();

    if (!resendKey) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.log(
          `[DEV EMAIL] to=${input.toEmail} subject="${input.subject}"${ctaUrl ? ` url=${ctaUrl}` : ''}`,
        );
      }
      return { delivered: false };
    }

    const safeHeading = escapeEmailHtml(input.heading);
    const safeParagraphs = input.bodyLines
      .map((line) => `<p style="font-size:14px;line-height:1.55;color:#525866;margin:0 0 12px;">${escapeEmailHtml(line)}</p>`)
      .join('');
    const safeCtaHtml =
      input.ctaLabel && ctaUrl
        ? `<p style="margin:22px 0;"><a href="${escapeEmailHtml(ctaUrl)}" style="display:inline-block;background:#111318;color:#C8F352;padding:11px 20px;border-radius:9999px;text-decoration:none;font-size:14px;font-weight:600;">${escapeEmailHtml(input.ctaLabel)}</a></p>`
        : '';

    const textParts = [
      input.heading,
      '',
      ...input.bodyLines,
      ...(ctaUrl ? ['', `${input.ctaLabel ?? 'Open in FoundersDocK'}: ${ctaUrl}`] : []),
    ];

    const html = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:540px;margin:0 auto;color:#111318;background:#ffffff;border:1px solid #e5e7eb;border-radius:20px;padding:24px;">
  <h2 style="font-size:18px;margin:0 0 12px;color:#111318;">${safeHeading}</h2>
  ${safeParagraphs}
  ${safeCtaHtml}
  <p style="font-size:12px;color:#525866;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:12px;">You can manage email digest notifications anytime in Profile → Security.</p>
</div>`;

    const result = await sendResendEmailHttp({
      toEmail: input.toEmail,
      subject: input.subject,
      text: textParts.join('\n'),
      html,
    });

    if (!result.ok) {
      this.logger.warn(
        `Notification email delivery skipped or failed${result.status ? ` (status ${result.status})` : ''}.`,
      );
      return { delivered: false };
    }

    return { delivered: true };
  }
}
