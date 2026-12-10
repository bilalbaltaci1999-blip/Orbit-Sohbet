import crypto from 'crypto';
import 'dotenv/config';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import {
  buildEmailVerificationCodeContent,
  buildServerInviteEmailContent,
  buildSmtpTestEmailContent,
  buildWelcomeEmailContent,
  cleanEnvString,
  parseSmtpConfigFromEnv,
  stripHeaderControls,
  validateInviteCodeForEmail,
  validateSixDigitVerificationCode,
  validateSmtpRecipientEmail,
} from './src/lib/orbitSmtpTemplates.ts';

interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

const PORT = Number(process.env.PORT) || 3000;
const ENV_FILE_PATH = path.resolve(process.cwd(), '.env');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const rateLimitStore = new Map<string, number[]>();

const OTP_HMAC_SECRET = process.env.OTP_HMAC_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

interface EmailOtpRecord {
  codeHash: Buffer;
  email: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

const emailVerificationOtpStore = new Map<string, EmailOtpRecord>();

function computeEmailOtpHash(uid: string, email: string, code: string): Buffer {
  return crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`${uid}:${email.toLowerCase()}:${code}`)
    .digest();
}

function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateLimitStore.get(bucketKey) || [];
  const valid = existing.filter((ts) => now - ts < windowMs);
  if (valid.length >= maxRequests) {
    rateLimitStore.set(bucketKey, valid);
    return false;
  }
  valid.push(now);
  rateLimitStore.set(bucketKey, valid);
  return true;
}

function readLocalDotEnvFallback(): Record<string, string> {
  try {
    if (!fs.existsSync(ENV_FILE_PATH)) return {};
    const raw = fs.readFileSync(ENV_FILE_PATH, 'utf8');
    return dotenv.parse(raw);
  } catch {
    return {};
  }
}

function resolveCombinedEnv(): Record<string, string | undefined> {
  const fileEnv = readLocalDotEnvFallback();
  return {
    ...fileEnv,
    ...process.env,
    SMTP_HOST: process.env.SMTP_HOST || fileEnv.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT || fileEnv.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE || fileEnv.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER || fileEnv.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS || fileEnv.SMTP_PASS,
    SMTP_FROM_NAME: process.env.SMTP_FROM_NAME || fileEnv.SMTP_FROM_NAME,
    SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL || fileEnv.SMTP_FROM_EMAIL,
    SMTP_FROM: process.env.SMTP_FROM || fileEnv.SMTP_FROM,
    EMAIL_FROM: process.env.EMAIL_FROM || fileEnv.EMAIL_FROM,
  };
}

function resolveDefaultFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return cleanEnvString(parsed.projectId);
  } catch {
    return '';
  }
}

function getFirebaseAdminApp(): FirebaseAdminApp {
  const env = resolveCombinedEnv();
  const defaultProjectId = resolveDefaultFirebaseProjectId();
  const projectId =
    cleanEnvString(env.VITE_FIREBASE_PROJECT_ID) ||
    cleanEnvString(env.FIREBASE_PROJECT_ID) ||
    (defaultProjectId && defaultProjectId !== 'remixed-project-id' ? defaultProjectId : '');

  const existing = getApps().find((a) => a.name === `orbit-${projectId}`);
  if (existing) return existing;

  return initializeApp(
    projectId ? { projectId } : undefined,
    `orbit-${projectId || 'default'}`
  );
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({
      ok: false,
      code: 'unauthorized',
      message: 'Bu işlem için geçerli bir Firebase oturumu gereklidir.',
    });
    return;
  }

  try {
    const adminApp = getFirebaseAdminApp();
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.firebaseUser = decoded;
    next();
  } catch {
    res.status(401).json({
      ok: false,
      code: 'unauthorized',
      message: 'Oturum jetonu doğrulanamadı. Lütfen çıkış yapıp tekrar giriş yapın.',
    });
  }
}

function createSmtpTransporter() {
  const env = resolveCombinedEnv();
  const { snapshot, status } = parseSmtpConfigFromEnv(env);
  if (!status.configured) {
    return { configured: false as const, status, snapshot, transporter: null };
  }

  const transporter = nodemailer.createTransport({
    host: snapshot.host,
    port: snapshot.port,
    secure: snapshot.secure,
    auth: {
      user: snapshot.user,
      pass: snapshot.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return { configured: true as const, status, snapshot, transporter };
}

function translateSmtpTransportError(err: unknown, fallback: string): string {
  const obj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {};
  const code = typeof obj.code === 'string' ? obj.code : '';
  const responseCode = typeof obj.responseCode === 'number' ? obj.responseCode : 0;

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return 'SMTP kimlik doğrulaması reddedildi (535/EAUTH). SMTP_USER ve uygulama şifresini (SMTP_PASS) kontrol edin.';
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'ENOTFOUND') {
    return `SMTP sunucusuna ulaşılamadı (${code}). SMTP_HOST, SMTP_PORT ve SMTP_SECURE değerlerini kontrol edin.`;
  }
  if (code === 'ESOCKET') {
    return 'SMTP TLS/SSL bağlantısı kurulamadı. Port 465 için SMTP_SECURE=true, port 587 için SMTP_SECURE=false kullanın.';
  }
  if (code === 'EENVELOPE' || responseCode === 550 || responseCode === 553) {
    return 'Gönderici veya alıcı e-posta adresi SMTP sunucusu tarafından reddedildi. SMTP_FROM_EMAIL ayarını kontrol edin.';
  }
  return fallback;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.get('/api/smtp/status', (_req, res) => {
    const { status } = parseSmtpConfigFromEnv(resolveCombinedEnv());
    res.json(status);
  });

  app.post(
    '/api/auth/send-verification-code',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.email) {
        res.status(400).json({
          ok: false,
          code: 'validation_error',
          message: 'Hesapta doğrulanacak bir e-posta adresi bulunamadı.',
        });
        return;
      }

      if (user.email_verified === true) {
        emailVerificationOtpStore.delete(user.uid);
        res.json({
          ok: true,
          alreadyVerified: true,
          message: 'E-posta adresiniz zaten doğrulanmış.',
        });
        return;
      }

      const now = Date.now();
      const existing = emailVerificationOtpStore.get(user.uid);
      if (existing && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000)
        );
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          retryAfterSec,
          message: `Yeni doğrulama kodu istemek için ${retryAfterSec} saniye bekleyin.`,
        });
        return;
      }

      if (!checkRateLimit(`otp-send:${user.uid}`, 5, 15 * 60 * 1000)) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          retryAfterSec: 120,
          message: 'Kısa sürede çok fazla kod isteği gönderildi. Lütfen birkaç dakika bekleyin.',
        });
        return;
      }

      const smtp = createSmtpTransporter();
      if (!smtp.configured || !smtp.transporter) {
        res.status(503).json({
          ok: false,
          code: 'smtp_not_configured',
          message:
            'SMTP servisi aktif olmadığı için 6 haneli kod gönderilemedi. Doğrulama bağlantısını kullanabilirsiniz.',
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const content = buildEmailVerificationCodeContent({
        code,
        recipientEmail: user.email,
        displayName: user.name || 'Orbit Üyesi',
      });

      try {
        const info = await smtp.transporter.sendMail({
          from: `"${stripHeaderControls(smtp.snapshot.fromName, 40)}" <${smtp.snapshot.fromEmail}>`,
          to: user.email,
          subject: content.subject,
          text: content.text,
          html: content.html,
        });

        emailVerificationOtpStore.set(user.uid, {
          codeHash: computeEmailOtpHash(user.uid, user.email, code),
          email: user.email.toLowerCase(),
          expiresAt: now + OTP_TTL_MS,
          attempts: 0,
          lastSentAt: now,
        });

        res.json({
          ok: true,
          message: `6 haneli doğrulama kodu ${user.email} adresine gönderildi.`,
          messageId: info.messageId,
          retryAfterSec: 60,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          code: 'send_failed',
          message: translateSmtpTransportError(
            err,
            'Doğrulama kodu e-postası gönderilirken SMTP hatası oluştu.'
          ),
        });
      }
    }
  );

  app.post(
    '/api/auth/verify-email-code',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.email) {
        res.status(400).json({
          ok: false,
          code: 'validation_error',
          message: 'Hesapta doğrulanacak bir e-posta adresi bulunamadı.',
        });
        return;
      }

      if (user.email_verified === true) {
        emailVerificationOtpStore.delete(user.uid);
        res.json({
          ok: true,
          alreadyVerified: true,
          message: 'E-posta adresiniz zaten doğrulanmış.',
        });
        return;
      }

      const body = (req.body || {}) as { code?: unknown };
      const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
      const codeError = validateSixDigitVerificationCode(rawCode);
      if (codeError) {
        res.status(400).json({
          ok: false,
          code: 'validation_error',
          message: codeError,
        });
        return;
      }

      const record = emailVerificationOtpStore.get(user.uid);
      if (!record || record.email !== user.email.toLowerCase()) {
        res.status(400).json({
          ok: false,
          code: 'code_expired',
          message: 'Aktif doğrulama kodu bulunamadı. Lütfen yeni kod gönderin.',
        });
        return;
      }

      if (Date.now() > record.expiresAt) {
        emailVerificationOtpStore.delete(user.uid);
        res.status(400).json({
          ok: false,
          code: 'code_expired',
          message: 'Doğrulama kodunun süresi doldu. Lütfen yeni bir 6 haneli kod isteyin.',
        });
        return;
      }

      const candidateHash = computeEmailOtpHash(user.uid, user.email, rawCode);
      const isMatch =
        candidateHash.length === record.codeHash.length &&
        crypto.timingSafeEqual(candidateHash, record.codeHash);

      if (!isMatch) {
        record.attempts += 1;
        if (record.attempts >= OTP_MAX_ATTEMPTS) {
          emailVerificationOtpStore.delete(user.uid);
          res.status(429).json({
            ok: false,
            code: 'rate_limited',
            message:
              'Çok fazla hatalı deneme yapıldı. Güvenlik nedeniyle kod iptal edildi, yeni kod isteyin.',
          });
          return;
        }
        const remaining = OTP_MAX_ATTEMPTS - record.attempts;
        res.status(400).json({
          ok: false,
          code: 'invalid_code',
          message: `Girilen kod hatalı. Kalan deneme hakkı: ${remaining}.`,
        });
        return;
      }

      // Single-use invalidation before Admin Auth update
      emailVerificationOtpStore.delete(user.uid);

      try {
        const adminApp = getFirebaseAdminApp();
        await getAuth(adminApp).updateUser(user.uid, { emailVerified: true });
        res.json({
          ok: true,
          message: 'E-posta adresiniz başarıyla doğrulandı.',
        });
      } catch (err) {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        const errMsg = err instanceof Error ? err.message : '';
        const isPermissionIssue =
          errCode.includes('internal-error') ||
          errCode.includes('insufficient-permission') ||
          errMsg.toLowerCase().includes('permission') ||
          errMsg.toLowerCase().includes('credential');

        if (isPermissionIssue) {
          res.status(503).json({
            ok: false,
            code: 'admin_auth_unavailable',
            message:
              'Kod doğru ancak sunucu Firebase Auth doğrulama yetkisine sahip değil. Proje sahibi Firebase IAM rolünü tanımlayana kadar aşağıdaki Firebase doğrulama bağlantısını kullanabilirsiniz.',
          });
          return;
        }

        res.status(502).json({
          ok: false,
          code: 'send_failed',
          message: 'Doğrulama kaydedilirken geçici bir hata oluştu. Lütfen tekrar deneyin.',
        });
      }
    }
  );

  app.post(
    '/api/smtp/welcome',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.email || user.email_verified !== true) {
        res.status(403).json({
          ok: false,
          code: 'unauthorized',
          message: 'Hoş geldin e-postası için doğrulanmış bir hesap e-postası gerekir.',
        });
        return;
      }

      if (!checkRateLimit(`welcome:${user.uid}`, 3, 60 * 60 * 1000)) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          message: 'Hoş geldin e-postası kısa süre önce zaten gönderildi.',
        });
        return;
      }

      const smtp = createSmtpTransporter();
      if (!smtp.configured || !smtp.transporter) {
        res.status(503).json({
          ok: false,
          code: 'smtp_not_configured',
          message: 'SMTP anahtarları henüz yapılandırılmadığı için hoş geldin e-postası atlandı.',
        });
        return;
      }

      const body = (req.body || {}) as { displayName?: unknown; username?: unknown };
      const displayName =
        typeof body.displayName === 'string' ? body.displayName : user.name || 'Orbit Üyesi';
      const username = typeof body.username === 'string' ? body.username : 'uye';
      const content = buildWelcomeEmailContent({ displayName, username });

      try {
        const info = await smtp.transporter.sendMail({
          from: `"${stripHeaderControls(smtp.snapshot.fromName, 40)}" <${smtp.snapshot.fromEmail}>`,
          to: user.email,
          subject: content.subject,
          text: content.text,
          html: content.html,
        });
        res.json({
          ok: true,
          message: 'Hoş geldin e-postası gönderildi.',
          messageId: info.messageId,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          code: 'send_failed',
          message: translateSmtpTransportError(
            err,
            'SMTP sunucusu e-postayı gönderemedi. Sunucu anahtarlarını kontrol edin.'
          ),
        });
      }
    }
  );

  app.post(
    '/api/smtp/test',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.email || user.email_verified !== true) {
        res.status(403).json({
          ok: false,
          code: 'unauthorized',
          message: 'Test e-postası göndermek için doğrulanmış e-posta adresiniz olmalıdır.',
        });
        return;
      }

      if (!checkRateLimit(`test:${user.uid}`, 5, 15 * 60 * 1000)) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          message: 'Çok sık SMTP test isteği gönderildi. Birkaç dakika bekleyin.',
        });
        return;
      }

      const smtp = createSmtpTransporter();
      if (!smtp.configured || !smtp.transporter) {
        res.status(503).json({
          ok: false,
          code: 'smtp_not_configured',
          message:
            'SMTP henüz aktif değil. Sunucu ortam değişkenlerine SMTP_HOST, SMTP_USER ve SMTP_PASS eklediğinizde otomatik devreye girer.',
        });
        return;
      }

      const content = buildSmtpTestEmailContent({ recipientEmail: user.email });
      try {
        await smtp.transporter.verify();
        const info = await smtp.transporter.sendMail({
          from: `"${stripHeaderControls(smtp.snapshot.fromName, 40)}" <${smtp.snapshot.fromEmail}>`,
          to: user.email,
          subject: content.subject,
          text: content.text,
          html: content.html,
        });
        res.json({
          ok: true,
          message: `Test e-postası ${user.email} adresine başarıyla gönderildi.`,
          messageId: info.messageId,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          code: 'send_failed',
          message: translateSmtpTransportError(
            err,
            'SMTP bağlantısı kurulamadı. Host, port, kullanıcı veya uygulama şifresini doğrulayın.'
          ),
        });
      }
    }
  );

  app.post(
    '/api/smtp/invite',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.email || user.email_verified !== true) {
        res.status(403).json({
          ok: false,
          code: 'unauthorized',
          message: 'Davet e-postası göndermek için e-posta adresiniz doğrulanmış olmalıdır.',
        });
        return;
      }

      if (!checkRateLimit(`invite:${user.uid}`, 5, 15 * 60 * 1000)) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          message: 'Kısa sürede çok fazla davet e-postası gönderildi. Lütfen biraz bekleyin.',
        });
        return;
      }

      const body = (req.body || {}) as {
        recipientEmail?: unknown;
        serverName?: unknown;
        inviteCode?: unknown;
        inviterName?: unknown;
      };

      const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : '';
      const serverName = typeof body.serverName === 'string' ? body.serverName.trim() : '';
      const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
      const inviterName =
        typeof body.inviterName === 'string' && body.inviterName.trim()
          ? body.inviterName.trim()
          : user.name || 'Orbit Üyesi';

      const emailErr = validateSmtpRecipientEmail(recipientEmail);
      if (emailErr) {
        res.status(400).json({ ok: false, code: 'validation_error', message: emailErr });
        return;
      }
      if (serverName.length < 2 || serverName.length > 64) {
        res.status(400).json({
          ok: false,
          code: 'validation_error',
          message: 'Sunucu adı 2 ile 64 karakter arasında olmalıdır.',
        });
        return;
      }
      const codeErr = validateInviteCodeForEmail(inviteCode);
      if (codeErr) {
        res.status(400).json({ ok: false, code: 'validation_error', message: codeErr });
        return;
      }

      const smtp = createSmtpTransporter();
      if (!smtp.configured || !smtp.transporter) {
        res.status(503).json({
          ok: false,
          code: 'smtp_not_configured',
          message:
            'SMTP servisi henüz aktif değil. Anahtarlar sunucuya eklendiğinde e-posta ile davet otomatik çalışacaktır.',
        });
        return;
      }

      const content = buildServerInviteEmailContent({
        serverName,
        inviteCode,
        inviterName,
      });

      try {
        const info = await smtp.transporter.sendMail({
          from: `"${stripHeaderControls(smtp.snapshot.fromName, 40)}" <${smtp.snapshot.fromEmail}>`,
          to: recipientEmail,
          subject: content.subject,
          text: content.text,
          html: content.html,
        });
        res.json({
          ok: true,
          message: `Sunucu daveti ${recipientEmail} adresine e-posta ile gönderildi.`,
          messageId: info.messageId,
        });
      } catch (err) {
        res.status(502).json({
          ok: false,
          code: 'send_failed',
          message: translateSmtpTransportError(
            err,
            'Davet e-postası gönderilirken SMTP sunucusundan hata döndü.'
          ),
        });
      }
    }
  );

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, message: 'API uç noktası bulunamadı.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const normalized = req.path.replace(/\/+$/, '') || '/';
      if (/\.[a-z0-9]{2,12}$/i.test(normalized) && normalized !== '/index.html') {
        res.status(404).end();
        return;
      }
      const isKnownRoute = normalized === '/' || normalized === '/index.html' || normalized === '/design-system';
      if (!isKnownRoute) {
        res.status(404).sendFile(path.join(distDir, 'index.html'));
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Orbit server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
