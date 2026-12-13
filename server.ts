import crypto from 'crypto';
import 'dotenv/config';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { pathToFileURL } from 'node:url';
import {
  foldTurkishText,
  getTurkishGifFallbackQuery,
  normalizeKlipyApiResponse,
  sanitizeKlipyMediaUrl,
  sanitizeKlipySearchQuery,
  type KlipyGifItem,
} from './src/lib/orbitKlipy.ts';
import {
  fetchLiveFallbackSearchGifs,
  fetchLiveFallbackTrendingGifs,
} from './src/lib/orbitLiveGifProvider.ts';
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
import { buildOrbitIceServersFromEnv } from './src/lib/orbitRtcConfig.ts';
import { registerOrbitAdminRoutes } from './server/orbitAdminServer.ts';

interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

const PORT = Number(process.env.PORT) || 3000;
const ENV_FILE_PATH = path.resolve(process.cwd(), '.env');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const rateLimitStore = new Map<string, number[]>();
let orbitEnvOverrides: Record<string, string | undefined> = {};

const RUNTIME_OTP_FALLBACK = crypto.randomBytes(32).toString('hex');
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
    PORT: process.env.PORT || fileEnv.PORT,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || fileEnv.FIREBASE_PROJECT_ID,
    VITE_FIREBASE_PROJECT_ID:
      process.env.VITE_FIREBASE_PROJECT_ID || fileEnv.VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY || fileEnv.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_DOMAIN:
      process.env.VITE_FIREBASE_AUTH_DOMAIN || fileEnv.VITE_FIREBASE_AUTH_DOMAIN,
    VITE_FIREBASE_STORAGE_BUCKET:
      process.env.VITE_FIREBASE_STORAGE_BUCKET || fileEnv.VITE_FIREBASE_STORAGE_BUCKET,
    VITE_FIREBASE_MESSAGING_SENDER_ID:
      process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || fileEnv.VITE_FIREBASE_MESSAGING_SENDER_ID,
    VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID || fileEnv.VITE_FIREBASE_APP_ID,
    VITE_FIREBASE_FIRESTORE_DATABASE_ID:
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || fileEnv.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
    VITE_FIREBASE_VAPID_KEY: process.env.VITE_FIREBASE_VAPID_KEY || fileEnv.VITE_FIREBASE_VAPID_KEY,
    FIREBASE_VAPID_KEY: process.env.FIREBASE_VAPID_KEY || fileEnv.FIREBASE_VAPID_KEY,
    VITE_ORBIT_MAINTENANCE: process.env.VITE_ORBIT_MAINTENANCE || fileEnv.VITE_ORBIT_MAINTENANCE,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || fileEnv.GEMINI_API_KEY,
    OTP_HMAC_SECRET: process.env.OTP_HMAC_SECRET || fileEnv.OTP_HMAC_SECRET,
    SMTP_HOST: process.env.SMTP_HOST || fileEnv.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT || fileEnv.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE || fileEnv.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER || fileEnv.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS || fileEnv.SMTP_PASS,
    SMTP_FROM_NAME: process.env.SMTP_FROM_NAME || fileEnv.SMTP_FROM_NAME,
    SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL || fileEnv.SMTP_FROM_EMAIL,
    SMTP_FROM: process.env.SMTP_FROM || fileEnv.SMTP_FROM,
    EMAIL_FROM: process.env.EMAIL_FROM || fileEnv.EMAIL_FROM,
    GIPHY_API_KEY: process.env.GIPHY_API_KEY || fileEnv.GIPHY_API_KEY,
    KLIPY_API_KEY: process.env.KLIPY_API_KEY || fileEnv.KLIPY_API_KEY,
    VITE_KLIPY_API_KEY: process.env.VITE_KLIPY_API_KEY || fileEnv.VITE_KLIPY_API_KEY,
    KLIPY_KEY: process.env.KLIPY_KEY || fileEnv.KLIPY_KEY,
    KLIPY_APP_KEY: process.env.KLIPY_APP_KEY || fileEnv.KLIPY_APP_KEY,
    TURN_URLS: process.env.TURN_URLS || fileEnv.TURN_URLS,
    TURN_USERNAME: process.env.TURN_USERNAME || fileEnv.TURN_USERNAME,
    TURN_CREDENTIAL: process.env.TURN_CREDENTIAL || fileEnv.TURN_CREDENTIAL,
    ORBIT_PLATFORM_OWNER_EMAILS:
      process.env.ORBIT_PLATFORM_OWNER_EMAILS || fileEnv.ORBIT_PLATFORM_OWNER_EMAILS,
    ORBIT_PLATFORM_OWNER_UIDS:
      process.env.ORBIT_PLATFORM_OWNER_UIDS || fileEnv.ORBIT_PLATFORM_OWNER_UIDS,
    ...orbitEnvOverrides,
  };
}

function resolveKlipyApiKey(env: Record<string, string | undefined>): string {
  return (
    cleanEnvString(env.KLIPY_API_KEY) ||
    cleanEnvString(env.VITE_KLIPY_API_KEY) ||
    cleanEnvString(env.KLIPY_KEY) ||
    cleanEnvString(env.KLIPY_APP_KEY)
  );
}

function getOtpHmacSecret(): string {
  return cleanEnvString(resolveCombinedEnv().OTP_HMAC_SECRET) || RUNTIME_OTP_FALLBACK;
}

function computeEmailOtpHash(uid: string, email: string, code: string): Buffer {
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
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

function resolveDefaultFirebaseConfig(): {
  projectId: string;
  messagingSenderId: string;
  firestoreDatabaseId: string;
} {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as {
      projectId?: string;
      messagingSenderId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: cleanEnvString(parsed.projectId),
      messagingSenderId: cleanEnvString(parsed.messagingSenderId),
      firestoreDatabaseId: cleanEnvString(parsed.firestoreDatabaseId),
    };
  } catch {
    return { projectId: '', messagingSenderId: '', firestoreDatabaseId: '' };
  }
}

function resolveDefaultFirebaseProjectId(): string {
  return resolveDefaultFirebaseConfig().projectId;
}

function getFirebaseAdminDb(adminApp: FirebaseAdminApp) {
  const env = resolveCombinedEnv();
  const cfg = resolveDefaultFirebaseConfig();
  const dbId =
    cleanEnvString(env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) || cfg.firestoreDatabaseId;
  return dbId && dbId !== '(default)' ? getFirestore(adminApp, dbId) : getFirestore(adminApp);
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

const KLIPY_API_ORIGIN = 'https://api.klipy.com';
const KLIPY_TRENDING_TTL_MS = 60 * 1000;
const KLIPY_SEARCH_TTL_MS = 30 * 1000;
const KLIPY_CACHE_MAX_ENTRIES = 120;

interface KlipyCachedResult {
  expiresAt: number;
  items: KlipyGifItem[];
  page: number;
  hasNext: boolean;
}

const klipyResponseCache = new Map<string, KlipyCachedResult>();

function setKlipyCache(key: string, value: Omit<KlipyCachedResult, 'expiresAt'>, ttlMs: number): void {
  if (klipyResponseCache.size >= KLIPY_CACHE_MAX_ENTRIES) {
    const oldestKey = klipyResponseCache.keys().next().value;
    if (oldestKey) klipyResponseCache.delete(oldestKey);
  }
  klipyResponseCache.set(key, {
    ...value,
    expiresAt: Date.now() + ttlMs,
  });
}

function getKlipyCache(key: string): KlipyCachedResult | null {
  const entry = klipyResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    klipyResponseCache.delete(key);
    return null;
  }
  return entry;
}

function computeKlipyCustomerId(uid: string): string {
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
    .update(`klipy:${uid}`)
    .digest('hex')
    .slice(0, 24);
}

type KlipyUpstreamResult =
  | { ok: true; items: KlipyGifItem[]; page: number; hasNext: boolean }
  | {
      ok: false;
      status: number;
      code: 'rate_limited' | 'upstream_error';
      message: string;
    };

async function fetchFromGiphyUpstream(
  endpoint: 'trending' | 'search',
  apiKey: string,
  params: { query?: string; page: number; perPage: number }
): Promise<KlipyUpstreamResult> {
  const url = new URL(`https://api.giphy.com/v1/gifs/${endpoint}`);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('limit', String(params.perPage));
  url.searchParams.set('offset', String((params.page - 1) * params.perPage));
  url.searchParams.set('rating', 'pg-13');
  if (params.query) url.searchParams.set('q', params.query);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (response.status === 429) {
      return { ok: false, status: 429, code: 'rate_limited', message: 'GIPHY istek sınırına ulaşıldı. Biraz sonra tekrar deneyin.' };
    }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: 502, code: 'upstream_error', message: 'GIPHY API anahtarı kabul edilmedi. Vercel ortam değişkenini kontrol edin.' };
    }
    if (!response.ok) {
      return { ok: false, status: 502, code: 'upstream_error', message: 'GIPHY servisi şu anda yanıt vermiyor.' };
    }
    const json = await response.json() as {
      data?: Array<{
        id?: string;
        slug?: string;
        title?: string;
        images?: {
          original?: { url?: string; width?: string; height?: string };
          fixed_width?: { url?: string; width?: string; height?: string };
          fixed_width_small?: { url?: string };
          downsized?: { url?: string };
        };
      }>;
      pagination?: { total_count?: number; count?: number; offset?: number };
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const items: KlipyGifItem[] = rows.flatMap((row) => {
      const gifUrl = sanitizeKlipyMediaUrl(row.images?.original?.url || row.images?.fixed_width?.url);
      const previewUrl = sanitizeKlipyMediaUrl(row.images?.fixed_width_small?.url || row.images?.downsized?.url || gifUrl);
      if (!gifUrl || !previewUrl) return [];
      return [{
        id: `giphy-${String(row.id || gifUrl).slice(0, 100)}`,
        slug: String(row.slug || row.id || 'gif').slice(0, 120),
        title: sanitizeKlipySearchQuery(row.title || 'GIF') || 'GIF',
        previewUrl,
        gifUrl,
        source: 'giphy' as const,
        width: Number(row.images?.original?.width) || undefined,
        height: Number(row.images?.original?.height) || undefined,
      }];
    });
    const offset = json.pagination?.offset ?? (params.page - 1) * params.perPage;
    const total = json.pagination?.total_count ?? 0;
    return { ok: true, items, page: params.page, hasNext: offset + items.length < total };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      code: 'upstream_error',
      message: error instanceof Error && error.name === 'AbortError' ? 'GIPHY zaman aşımına uğradı.' : 'GIPHY bağlantısı kurulamadı.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromKlipyUpstream(
  endpointPath: 'gifs/trending' | 'gifs/search',
  apiKey: string,
  params: Record<string, string>,
  fallbackPage: number
): Promise<KlipyUpstreamResult> {
  const url = new URL(`/api/v1/${encodeURIComponent(apiKey)}/${endpointPath}`, KLIPY_API_ORIGIN);
  for (const [key, val] of Object.entries(params)) {
    url.searchParams.set(key, val);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

  try {
    const upstreamRes = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (upstreamRes.status === 429) {
      return {
        ok: false,
        status: 429,
        code: 'rate_limited',
        message: 'Klipy GIF servisi kısa süreli istek sınırına ulaştı. Biraz sonra tekrar deneyin.',
      };
    }

    if (upstreamRes.status === 401 || upstreamRes.status === 403) {
      return {
        ok: false,
        status: 502,
        code: 'upstream_error',
        message: 'Klipy GIF API anahtarı sunucu tarafından kabul edilmedi. Lütfen yapılandırmayı kontrol edin.',
      };
    }

    if (!upstreamRes.ok) {
      return {
        ok: false,
        status: 502,
        code: 'upstream_error',
        message: 'Klipy GIF servisinden şu anda yanıt alınamadı. Lütfen tekrar deneyin.',
      };
    }

    const json = (await upstreamRes.json().catch(() => null)) as unknown;
    const normalized = normalizeKlipyApiResponse(json, fallbackPage);
    return {
      ok: true,
      items: normalized.items,
      page: normalized.page,
      hasNext: normalized.hasNext,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 502,
      code: 'upstream_error',
      message: isAbort
        ? 'Klipy GIF servisi zaman aşımına uğradı. Tekrar deneyebilirsiniz.'
        : 'Klipy GIF servisine bağlanırken bir ağ hatası oluştu.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function createOrbitApp(options: {
  enableViteMiddleware?: boolean;
  serveStatic?: boolean;
  silentStartupLog?: boolean;
  envOverrides?: Record<string, string | undefined>;
} = {}) {
  orbitEnvOverrides = options.envOverrides ? { ...options.envOverrides } : {};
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
          message: 'E-posta servisi şu anda aktif değil.',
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

  app.get('/api/gifs/status', (_req: Request, res: Response) => {
    const env = resolveCombinedEnv();
    const apiKey = resolveKlipyApiKey(env);
    const giphyApiKey = cleanEnvString(env.GIPHY_API_KEY) || cleanEnvString(env.VITE_GIPHY_API_KEY);
    res.json({
      ok: true,
      klipyConfigured: Boolean(apiKey),
      giphyConfigured: Boolean(giphyApiKey),
      activeProvider: apiKey ? 'klipy' : giphyApiKey ? 'giphy' : 'orbit',
    });
  });

  app.get(
    '/api/gifs/trending',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.uid) {
        res.status(401).json({
          ok: false,
          configured: false,
          code: 'unauthorized',
          message: 'Oturum doğrulanamadı.',
          items: [],
          page: 1,
          hasNext: false,
        });
        return;
      }

      if (!checkRateLimit(`gifs-trending:${user.uid}`, 60, 60 * 1000)) {
        res.status(429).json({
          ok: false,
          configured: true,
          code: 'rate_limited',
          message: 'Çok sık GIF isteği gönderildi. Birkaç saniye bekleyip tekrar deneyin.',
          items: [],
          page: 1,
          hasNext: false,
        });
        return;
      }

      const rawPage = Number(req.query.page);
      const rawPerPage = Number(req.query.per_page);
      const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(20, Math.round(rawPage))) : 1;
      const perPage = Number.isFinite(rawPerPage)
        ? Math.max(8, Math.min(30, Math.round(rawPerPage)))
        : 24;
      const forceRefresh = req.query.refresh === '1';

      const env = resolveCombinedEnv();
      const apiKey = resolveKlipyApiKey(env);
      const giphyApiKey = cleanEnvString(env.GIPHY_API_KEY) || cleanEnvString(env.VITE_GIPHY_API_KEY);
      const cacheKey = `trending:${apiKey ? 'klipy' : giphyApiKey ? 'giphy' : 'live'}:${page}:${perPage}`;

      // Return a warm cache before contacting GIPHY; otherwise every trending
      // request would bypass the cache and consume provider quota.
      if (!forceRefresh) {
        const cached = getKlipyCache(cacheKey);
        if (cached) {
          res.json({
            ok: true,
            configured: true,
            items: cached.items,
            page: cached.page,
            hasNext: cached.hasNext,
          });
          return;
        }
      }

      if (giphyApiKey && !apiKey) {
        const giphy = await fetchFromGiphyUpstream('trending', giphyApiKey, { page, perPage });
        if (giphy.ok) {
          setKlipyCache(cacheKey, { items: giphy.items, page: giphy.page, hasNext: giphy.hasNext }, KLIPY_TRENDING_TTL_MS);
          res.json({ ok: true, configured: true, items: giphy.items, page: giphy.page, hasNext: giphy.hasNext });
          return;
        }
      }

      if (!forceRefresh) {
        const cached = getKlipyCache(cacheKey);
        if (cached) {
          res.json({
            ok: true,
            configured: true,
            items: cached.items,
            page: cached.page,
            hasNext: cached.hasNext,
          });
          return;
        }
      }

      if (apiKey) {
        const upstream = await fetchFromKlipyUpstream(
          'gifs/trending',
          apiKey,
          {
            page: String(page),
            per_page: String(perPage),
            locale: 'tr_TR',
            content_filter: 'medium',
            customer_id: computeKlipyCustomerId(user.uid),
          },
          page
        );

        if (upstream.ok && upstream.items.length > 0) {
          setKlipyCache(
            cacheKey,
            { items: upstream.items, page: upstream.page, hasNext: upstream.hasNext },
            KLIPY_TRENDING_TTL_MS
          );
          res.json({
            ok: true,
            configured: true,
            items: upstream.items,
            page: upstream.page,
            hasNext: upstream.hasNext,
          });
          return;
        }
      }

      const liveFallback = await fetchLiveFallbackTrendingGifs({ page, perPage }).catch(() => ({
        items: [] as KlipyGifItem[],
        page,
        hasNext: false,
      }));

      if (liveFallback.items.length === 0) {
        res.status(502).json({
          ok: false,
          configured: true,
          code: 'upstream_error',
          message: 'Canlı GIF akışı şu anda yüklenemedi. Lütfen tekrar deneyin.',
          items: [],
          page,
          hasNext: false,
        });
        return;
      }

      setKlipyCache(
        cacheKey,
        { items: liveFallback.items, page: liveFallback.page, hasNext: liveFallback.hasNext },
        KLIPY_TRENDING_TTL_MS
      );

      res.json({
        ok: true,
        configured: true,
        items: liveFallback.items,
        page: liveFallback.page,
        hasNext: liveFallback.hasNext,
      });
    }
  );

  app.get(
    '/api/gifs/search',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.firebaseUser;
      if (!user?.uid) {
        res.status(401).json({
          ok: false,
          configured: false,
          code: 'unauthorized',
          message: 'Oturum doğrulanamadı.',
          items: [],
          page: 1,
          hasNext: false,
        });
        return;
      }

      if (!checkRateLimit(`gifs-search:${user.uid}`, 60, 60 * 1000)) {
        res.status(429).json({
          ok: false,
          configured: true,
          code: 'rate_limited',
          message: 'Çok sık GIF araması yapıldı. Kısa bir süre sonra tekrar deneyin.',
          items: [],
          page: 1,
          hasNext: false,
        });
        return;
      }

      const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
      const cleanQuery = sanitizeKlipySearchQuery(rawQ);
      if (!cleanQuery) {
        res.status(400).json({
          ok: false,
          configured: true,
          code: 'validation_error',
          message: 'GIF aramak için en az bir kelime yazmalısın.',
          items: [],
          page: 1,
          hasNext: false,
        });
        return;
      }

      const rawPage = Number(req.query.page);
      const rawPerPage = Number(req.query.per_page);
      const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(20, Math.round(rawPage))) : 1;
      const perPage = Number.isFinite(rawPerPage)
        ? Math.max(8, Math.min(30, Math.round(rawPerPage)))
        : 24;

      const env = resolveCombinedEnv();
      const apiKey = resolveKlipyApiKey(env);
      const giphyApiKey = cleanEnvString(env.GIPHY_API_KEY) || cleanEnvString(env.VITE_GIPHY_API_KEY);
      const cacheKey = `search:${apiKey ? 'klipy' : giphyApiKey ? 'giphy' : 'live'}:${foldTurkishText(cleanQuery)}:${page}:${perPage}`;
      const cached = getKlipyCache(cacheKey);
      if (cached) {
        res.json({
          ok: true,
          configured: true,
          items: cached.items,
          page: cached.page,
          hasNext: cached.hasNext,
        });
        return;
      }

      if (giphyApiKey && !apiKey) {
        const giphy = await fetchFromGiphyUpstream('search', giphyApiKey, { query: cleanQuery, page, perPage });
        if (giphy.ok) {
          setKlipyCache(cacheKey, { items: giphy.items, page: giphy.page, hasNext: giphy.hasNext }, KLIPY_SEARCH_TTL_MS);
          res.json({ ok: true, configured: true, items: giphy.items, page: giphy.page, hasNext: giphy.hasNext });
          return;
        }
      }

      if (apiKey) {
        const customerId = computeKlipyCustomerId(user.uid);
        let upstream = await fetchFromKlipyUpstream(
          'gifs/search',
          apiKey,
          {
            q: cleanQuery,
            page: String(page),
            per_page: String(perPage),
            locale: 'tr_TR',
            content_filter: 'medium',
            customer_id: customerId,
          },
          page
        );

        // If Klipy yields zero items for a Turkish colloquial term, retry once with mapped universal search term
        if (upstream.ok && upstream.items.length === 0) {
          const fallbackTerm = getTurkishGifFallbackQuery(cleanQuery);
          if (fallbackTerm && foldTurkishText(fallbackTerm) !== foldTurkishText(cleanQuery)) {
            const fallbackUpstream = await fetchFromKlipyUpstream(
              'gifs/search',
              apiKey,
              {
                q: fallbackTerm,
                page: String(page),
                per_page: String(perPage),
                locale: 'tr_TR',
                content_filter: 'medium',
                customer_id: customerId,
              },
              page
            );
            if (fallbackUpstream.ok && fallbackUpstream.items.length > 0) {
              upstream = fallbackUpstream;
            }
          }
        }

        if (upstream.ok && upstream.items.length > 0) {
          setKlipyCache(
            cacheKey,
            { items: upstream.items, page: upstream.page, hasNext: upstream.hasNext },
            KLIPY_SEARCH_TTL_MS
          );
          res.json({
            ok: true,
            configured: true,
            items: upstream.items,
            page: upstream.page,
            hasNext: upstream.hasNext,
          });
          return;
        }
      }

      const liveSearch = await fetchLiveFallbackSearchGifs({
        query: cleanQuery,
        page,
        perPage,
      }).catch(() => ({
        items: [] as KlipyGifItem[],
        page,
        hasNext: false,
      }));

      if (liveSearch.items.length > 0) {
        setKlipyCache(
          cacheKey,
          { items: liveSearch.items, page: liveSearch.page, hasNext: liveSearch.hasNext },
          KLIPY_SEARCH_TTL_MS
        );
      }

      res.json({
        ok: true,
        configured: true,
        items: liveSearch.items,
        page: liveSearch.page,
        hasNext: liveSearch.hasNext,
      });
    }
  );

  app.get('/api/push/config', (_req: Request, res: Response) => {
    const env = resolveCombinedEnv();
    const cfg = resolveDefaultFirebaseConfig();
    const vapidPublicKey =
      cleanEnvString(env.VITE_FIREBASE_VAPID_KEY) || cleanEnvString(env.FIREBASE_VAPID_KEY);
    const messagingSenderId =
      cleanEnvString(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || cfg.messagingSenderId;
    const projectId =
      cleanEnvString(env.VITE_FIREBASE_PROJECT_ID) ||
      cleanEnvString(env.FIREBASE_PROJECT_ID) ||
      cfg.projectId;
    res.json({
      ok: true,
      projectId,
      messagingSenderId,
      vapidPublicKey,
      vapidKeyConfigured: Boolean(vapidPublicKey),
      serviceWorkerPath: '/firebase-messaging-sw.js',
    });
  });

  app.post(
    '/api/notifications/push',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const senderUid = req.firebaseUser?.uid || '';
      if (!checkRateLimit(`push:${senderUid}`, 60, 60_000)) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          message: 'Çok sık push isteği gönderildi.',
        });
        return;
      }

      const body = req.body as {
        recipientUids?: unknown;
        type?: unknown;
        title?: unknown;
        body?: unknown;
        targetUrl?: unknown;
        dedupeKey?: unknown;
        serverId?: unknown;
        channelId?: unknown;
        dmThreadId?: unknown;
        messageId?: unknown;
      };

      const rawRecipients = Array.isArray(body.recipientUids) ? body.recipientUids : [];
      const recipientUids = Array.from(
        new Set(
          rawRecipients
            .filter((u): u is string => typeof u === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(u))
            .filter((u) => u !== senderUid)
        )
      ).slice(0, 50);

      const title = typeof body.title === 'string' ? stripHeaderControls(body.title).trim().slice(0, 120) : '';
      const messageBody =
        typeof body.body === 'string' ? stripHeaderControls(body.body).trim().slice(0, 240) : '';
      const notifType = typeof body.type === 'string' ? body.type.slice(0, 32) : 'channel_message';
      const targetUrl =
        typeof body.targetUrl === 'string' && body.targetUrl.startsWith('/')
          ? body.targetUrl.slice(0, 240)
          : '/';
      const dedupeKey =
        typeof body.dedupeKey === 'string' ? body.dedupeKey.slice(0, 128) : `orb-${Date.now()}`;

      if (recipientUids.length === 0 || !title || !messageBody) {
        res.status(400).json({
          ok: false,
          code: 'invalid_payload',
          message: 'Geçerli alıcı veya bildirim içeriği belirtilmedi.',
        });
        return;
      }

      try {
        const adminApp = getFirebaseAdminApp();
        const adminDb = getFirebaseAdminDb(adminApp);
        const tokenDocs: Array<{
          token: string;
          ref: ReturnType<typeof adminDb.doc>;
        }> = [];

        const snapshots = await Promise.all(
          recipientUids.map((uid) =>
            adminDb.collection('users').doc(uid).collection('pushTokens').limit(10).get()
          )
        );
        for (const snap of snapshots) {
          for (const d of snap.docs) {
            const data = d.data() as { token?: string; permission?: string };
            if (data.token && data.permission === 'granted') {
              tokenDocs.push({ token: data.token, ref: d.ref });
            }
          }
        }

        if (tokenDocs.length === 0) {
          res.json({ ok: true, delivered: 0, reason: 'no_registered_tokens' });
          return;
        }

        const messaging = getMessaging(adminApp);
        const result = await messaging.sendEachForMulticast({
          tokens: tokenDocs.map((t) => t.token),
          notification: {
            title,
            body: messageBody,
          },
          data: {
            type: notifType,
            title,
            body: messageBody,
            targetUrl,
            dedupeKey,
            senderUid,
            ...(typeof body.serverId === 'string' ? { serverId: body.serverId.slice(0, 128) } : {}),
            ...(typeof body.channelId === 'string' ? { channelId: body.channelId.slice(0, 128) } : {}),
            ...(typeof body.dmThreadId === 'string' ? { dmThreadId: body.dmThreadId.slice(0, 128) } : {}),
            ...(typeof body.messageId === 'string' ? { messageId: body.messageId.slice(0, 128) } : {}),
          },
          webpush: {
            headers: {
              Urgency: notifType === 'voice_call' ? 'high' : 'normal',
            },
            notification: {
              title,
              body: messageBody,
              icon: '/pwa-192x192.png',
              badge: '/favicon-32x32.png',
              tag: dedupeKey,
            },
            fcmOptions: {
              link: targetUrl,
            },
          },
          android: {
            priority: 'high',
            notification: {
              channelId: notifType === 'voice_call' ? 'orbit_calls' : 'orbit_messages',
              tag: dedupeKey,
            },
          },
        });

        const staleDeletes: Promise<unknown>[] = [];
        result.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const code = resp.error?.code || '';
            if (
              code === 'messaging/registration-token-not-registered' ||
              code === 'messaging/invalid-registration-token'
            ) {
              staleDeletes.push(tokenDocs[idx].ref.delete().catch(() => undefined));
            }
          }
        });
        if (staleDeletes.length > 0) {
          await Promise.all(staleDeletes);
        }

        res.json({
          ok: true,
          delivered: result.successCount,
          failed: result.failureCount,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isIamIssue =
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('UNAUTHENTICATED') ||
          msg.includes('default credentials') ||
          msg.includes('Could not load the default credentials');
        res.status(isIamIssue ? 200 : 500).json({
          ok: isIamIssue,
          delivered: 0,
          code: isIamIssue ? 'admin_push_unavailable' : 'push_dispatch_failed',
          message: isIamIssue
            ? 'Sunucu tarafı FCM Admin kimlik bilgisi henüz yapılandırılmamış; gerçek zamanlı Firestore ve tarayıcı bildirimleri aktif.'
            : 'Push bildirimi gönderilemedi.',
        });
      }
    }
  );

  app.get('/api/rtc/ice-servers', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const requesterUid = req.firebaseUser?.uid || req.ip || 'anonymous';
    if (!checkRateLimit(`rtc_ice:${requesterUid}`, 60, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        message: 'Çok sık ICE sunucusu isteği gönderildi. Lütfen kısa süre bekleyin.',
      });
      return;
    }
    const env = resolveCombinedEnv();
    const ice = buildOrbitIceServersFromEnv(env);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      iceServers: ice.iceServers,
      hasTurn: ice.hasTurn,
    });
  });

  registerOrbitAdminRoutes({
    app,
    requireFirebaseAuth,
    checkRateLimit,
    resolveCombinedEnv,
    getFirebaseAdminApp,
    getFirebaseAdminDb,
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, message: 'API uç noktası bulunamadı.' });
  });

  app.use((req, res, next) => {
    if (req.path === '/firebase-messaging-sw.js') {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });

  if (options.enableViteMiddleware ?? process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (options.serveStatic ?? true) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
          if (filePath.endsWith('firebase-messaging-sw.js')) {
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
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

  return { app };
}

async function startServer() {
  const { app } = await createOrbitApp();
  app.listen(PORT, '0.0.0.0', () => {
    // Keep startup logs concise; tests and serverless adapters can suppress the banner.
    if (process.env.ORBIT_SILENT_STARTUP_LOG !== '1') {
      console.log(`Orbit server listening on http://0.0.0.0:${PORT}`);
    }
  });
}

const isDirectExecution = Boolean(
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
);
if (isDirectExecution) {
  void startServer();
}
