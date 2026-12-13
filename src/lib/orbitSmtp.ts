import type { User } from 'firebase/auth';
import { resolveOrbitApiUrl } from './orbitApi';

export interface SmtpStatusResponse {
  configured: boolean;
  missingKeys: string[];
  fromName: string;
  port: number | null;
  secure: boolean;
}

export interface SmtpActionResponse {
  ok: boolean;
  code?:
    | 'smtp_not_configured'
    | 'rate_limited'
    | 'unauthorized'
    | 'validation_error'
    | 'send_failed'
    | 'invalid_code'
    | 'code_expired'
    | 'admin_auth_unavailable';
  message: string;
  messageId?: string;
  alreadyVerified?: boolean;
  retryAfterSec?: number;
}

async function postSmtpWithAuth(
  user: User,
  endpoint: string,
  body: Record<string, unknown>
): Promise<SmtpActionResponse> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(resolveOrbitApiUrl(endpoint), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => null)) as Partial<SmtpActionResponse> | null;
    if (res.ok && data?.ok) {
      return {
        ok: true,
        message: data.message || 'İşlem tamamlandı.',
        messageId: data.messageId,
        alreadyVerified: data.alreadyVerified,
        retryAfterSec: data.retryAfterSec,
      };
    }

    return {
      ok: false,
      code: data?.code || (res.status === 503 ? 'smtp_not_configured' : 'send_failed'),
      message: data?.message || 'Sunucu isteği tamamlanamadı.',
      retryAfterSec: data?.retryAfterSec,
    };
  } catch {
    return {
      ok: false,
      code: 'send_failed',
      message: 'Sunucuya şu anda ulaşılamıyor.',
    };
  }
}

export async function fetchSmtpStatus(): Promise<SmtpStatusResponse> {
  try {
    const res = await fetch(resolveOrbitApiUrl('/api/smtp/status'), { method: 'GET' });
    if (!res.ok) {
      return {
        configured: false,
        missingKeys: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
        fromName: 'Orbit',
        port: null,
        secure: false,
      };
    }
    return (await res.json()) as SmtpStatusResponse;
  } catch {
    return {
      configured: false,
      missingKeys: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
      fromName: 'Orbit',
      port: null,
      secure: false,
    };
  }
}

export async function sendVerificationCodeEmail(user: User): Promise<SmtpActionResponse> {
  return postSmtpWithAuth(user, '/api/auth/send-verification-code', {});
}

export async function verifyEmailCode(
  user: User,
  code: string
): Promise<SmtpActionResponse> {
  return postSmtpWithAuth(user, '/api/auth/verify-email-code', { code });
}

export async function sendSmtpWelcomeEmail(
  user: User,
  payload: { displayName: string; username: string }
): Promise<SmtpActionResponse> {
  return postSmtpWithAuth(user, '/api/smtp/welcome', payload);
}

export async function sendSmtpTestEmail(user: User): Promise<SmtpActionResponse> {
  return postSmtpWithAuth(user, '/api/smtp/test', {});
}

export async function sendSmtpServerInvite(
  user: User,
  payload: {
    recipientEmail: string;
    serverName: string;
    inviteCode: string;
    inviterName: string;
  }
): Promise<SmtpActionResponse> {
  return postSmtpWithAuth(user, '/api/smtp/invite', payload);
}
