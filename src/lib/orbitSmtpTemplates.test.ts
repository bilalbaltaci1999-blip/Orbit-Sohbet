import { describe, expect, it } from 'vitest';
import {
  buildEmailVerificationCodeContent,
  buildPasswordResetNoticeContent,
  buildWelcomeEmailContent,
  validateSixDigitVerificationCode,
} from './orbitSmtpTemplates';

describe('orbitSmtpTemplates OTP & branded emails', () => {
  it('validates 6-digit verification codes strictly', () => {
    expect(validateSixDigitVerificationCode('123456')).toBeNull();
    expect(validateSixDigitVerificationCode(' 009481 ')).toBeNull();
    expect(validateSixDigitVerificationCode('12345')).toBeTruthy();
    expect(validateSixDigitVerificationCode('12ab56')).toBeTruthy();
    expect(validateSixDigitVerificationCode('')).toBeTruthy();
  });

  it('renders escaped 6-digit OTP email with Orbit Fox branding', () => {
    const email = buildEmailVerificationCodeContent({
      code: '482910',
      recipientEmail: 'uye@example.com',
      displayName: '<script>alert(1)</script> Tilki',
    });
    expect(email.subject).toBe('Orbit Doğrulama Kodun: 482910');
    expect(email.text).toContain('482910');
    expect(email.text).toContain('10 dakika');
    expect(email.html).toContain('482910');
    expect(email.html).toContain('Orbit');
    expect(email.html).not.toContain('<script>');
  });

  it('renders branded welcome and security notification templates', () => {
    const welcome = buildWelcomeEmailContent({ displayName: 'Deniz', username: 'deniz' });
    expect(welcome.subject).toContain('Orbit');
    expect(welcome.html).toContain('@deniz');

    const security = buildPasswordResetNoticeContent({ displayName: 'Deniz' });
    expect(security.subject).toContain('Orbit');
    expect(security.html).toContain('Deniz');
  });
});
