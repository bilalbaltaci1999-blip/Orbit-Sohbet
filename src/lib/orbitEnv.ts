export type OrbitEnvScope = 'server' | 'client' | 'build';

export type OrbitEnvService =
  | 'core'
  | 'firebase'
  | 'gemini'
  | 'smtp_otp'
  | 'klipy'
  | 'push'
  | 'deployment';

export type OrbitEnvRequirement = 'required' | 'conditional' | 'optional' | 'alias';

export interface OrbitEnvDefinition {
  name: string;
  scope: OrbitEnvScope;
  service: OrbitEnvService;
  requirement: OrbitEnvRequirement;
  secret: boolean;
  description: string;
  formatHint: string;
  affectedFeatures: string[];
  deprecatedAliasOf?: string;
}

export const ORBIT_ENV_CATALOG: readonly OrbitEnvDefinition[] = [
  // Core & Build
  {
    name: 'PORT',
    scope: 'server',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description: 'Express sunucusunun dinleyeceği TCP port numarası (varsayılan: 3000).',
    formatHint: '1–65535 arası tam sayı',
    affectedFeatures: ['Express API sunucusu', 'AI Studio geliştirme önizlemesi'],
  },
  {
    name: 'NODE_ENV',
    scope: 'server',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description: 'Çalışma modu (development, production veya test). Production modunda dist/ statik dosyaları sunulur.',
    formatHint: 'development | production | test',
    affectedFeatures: ['Vite middleware vs statik dağıtım', 'Üretim güvenlik denetimleri'],
  },
  {
    name: 'DISABLE_HMR',
    scope: 'build',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description: 'true olduğunda Vite HMR ve dosya izlemeyi kapatır (AI Studio önizleme ortamı için).',
    formatHint: 'true | false',
    affectedFeatures: ['Vite geliştirme sunucusu'],
  },
  {
    name: 'VITE_ORBIT_MAINTENANCE',
    scope: 'client',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description: 'true yapıldığında Orbit arayüzünü planlı bakım ekranına geçirir.',
    formatHint: 'true | false',
    affectedFeatures: ['Planlı bakım ekranı'],
  },

  // Deployment & AI Studio Independence
  {
    name: 'VITE_API_BASE_URL',
    scope: 'client',
    service: 'deployment',
    requirement: 'optional',
    secret: false,
    description:
      'Farklı AI Studio hesaplarından veya harici istemcilerden tek merkezî Vercel backend API adresine bağlanmak için kök URL.',
    formatHint: 'https://ornek-backend.vercel.app (sonda / olmadan)',
    affectedFeatures: ['AI Studio hesap bağımsızlığı', 'Harici frontend -> Vercel API yönlendirmesi'],
  },
  {
    name: 'CORS_ALLOWED_ORIGINS',
    scope: 'server',
    service: 'deployment',
    requirement: 'optional',
    secret: false,
    description:
      'Merkezî Vercel backend’ine erişmesine izin verilen frontend origin adreslerinin virgülle ayrılmış listesi. Wildcard (*) kabul edilmez.',
    formatHint: 'https://app1.run.app,https://orbit.vercel.app',
    affectedFeatures: ['Farklı AI Studio hesaplarından güvenli API erişimi', 'CORS koruması'],
  },

  // Firebase
  {
    name: 'VITE_FIREBASE_API_KEY',
    scope: 'client',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description:
      'Firebase Web SDK genel API anahtarı. Tanımlı değilse firebase-applet-config.json içindeki varsayılan kullanılır.',
    formatHint: 'Firebase Web API anahtarı (AIza...)',
    affectedFeatures: ['Firebase Auth', 'Cloud Firestore', 'Web Push'],
  },
  {
    name: 'VITE_FIREBASE_AUTH_DOMAIN',
    scope: 'client',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description: 'Firebase kimlik doğrulama alan adı (ör. proje-id.firebaseapp.com).',
    formatHint: 'alan-adi.firebaseapp.com',
    affectedFeatures: ['Google OAuth girişi', 'E-posta oturumu'],
  },
  {
    name: 'VITE_FIREBASE_PROJECT_ID',
    scope: 'client',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description:
      'Firebase proje kimliği. Tanımlı değilse firebase-applet-config.json proje kimliği kullanılır.',
    formatHint: 'Küçük harf, rakam ve tire içeren Firebase Project ID',
    affectedFeatures: ['Firebase Auth', 'Cloud Firestore', 'Backend ID Token doğrulaması'],
  },
  {
    name: 'VITE_FIREBASE_STORAGE_BUCKET',
    scope: 'client',
    service: 'firebase',
    requirement: 'optional',
    secret: false,
    description: 'Firebase depolama kovası adresi (opsiyonel geçersiz kılma).',
    formatHint: 'proje-id.firebasestorage.app',
    affectedFeatures: ['Firebase yapılandırması'],
  },
  {
    name: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
    scope: 'client',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description: 'Firebase Cloud Messaging gönderici kimliği (sayısal).',
    formatHint: 'Sayısal gönderici ID',
    affectedFeatures: ['Firebase Cloud Messaging', 'Web Push'],
  },
  {
    name: 'VITE_FIREBASE_APP_ID',
    scope: 'client',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description: 'Firebase Web uygulaması kimliği.',
    formatHint: '1:<num>:web:<hex>',
    affectedFeatures: ['Firebase Web SDK başlatma'],
  },
  {
    name: 'VITE_FIREBASE_FIRESTORE_DATABASE_ID',
    scope: 'client',
    service: 'firebase',
    requirement: 'optional',
    secret: false,
    description: 'Kullanılacak özel Cloud Firestore veritabanı kimliği (varsayılan: firebase-applet-config.json veya (default)).',
    formatHint: 'Veritabanı ID veya (default)',
    affectedFeatures: ['Cloud Firestore bağlantısı'],
  },
  {
    name: 'FIREBASE_PROJECT_ID',
    scope: 'server',
    service: 'firebase',
    requirement: 'conditional',
    secret: false,
    description:
      'Backend Firebase Admin SDK proje kimliği (VITE_FIREBASE_PROJECT_ID veya firebase-applet-config.json yoksa kullanılır).',
    formatHint: 'Firebase Project ID',
    affectedFeatures: ['Backend ID Token doğrulaması', 'FCM Push gönderimi'],
  },

  // Push / FCM
  {
    name: 'VITE_FIREBASE_VAPID_KEY',
    scope: 'client',
    service: 'push',
    requirement: 'optional',
    secret: false,
    description: 'Tarayıcı Web Push (FCM) genel VAPID anahtarı.',
    formatHint: 'URL-safe Base64 genel anahtar',
    affectedFeatures: ['Kapalı sekme Web Push bildirimleri'],
  },

  // Google Gemini Server-Side
  {
    name: 'GEMINI_API_KEY',
    scope: 'server',
    service: 'gemini',
    requirement: 'conditional',
    secret: true,
    description:
      'Google Gemini API gizli anahtarı. Yalnızca Express/Vercel backend üzerinde kullanılır; asla frontend veya GitHub’a eklenmez.',
    formatHint: 'Geçerli Google AI Gemini API anahtarı (min 20 karakter)',
    affectedFeatures: ['/api/gemini/assist sunucu uç noktası'],
  },

  // OTP & HMAC Security
  {
    name: 'OTP_HMAC_SECRET',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'conditional',
    secret: true,
    description:
      '6 haneli e-posta OTP hash’leri ve Klipy müşteri kimliği HMAC türetimi için sunucu gizli anahtarı. Production/Vercel ortamında zorunludur.',
    formatHint: 'En az 32 karakter rastgele hex/base64 gizli dize',
    affectedFeatures: ['6 haneli e-posta OTP doğrulaması', 'Klipy anonim müşteri kimliği'],
  },

  // SMTP Email & OTP
  {
    name: 'SMTP_HOST',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'conditional',
    secret: false,
    description: 'SMTP sunucu adresi (ör. smtp.gmail.com, smtp.resend.com).',
    formatHint: 'Geçerli SMTP hostname',
    affectedFeatures: ['6 haneli OTP e-postası', 'Hoş geldin e-postası', 'Sunucu davet e-postaları'],
  },
  {
    name: 'SMTP_PORT',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'optional',
    secret: false,
    description: 'SMTP bağlantı portu (SSL için 465, STARTTLS için 587; varsayılan 587).',
    formatHint: '465 veya 587 (1–65535)',
    affectedFeatures: ['SMTP e-posta gönderimi'],
  },
  {
    name: 'SMTP_SECURE',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'optional',
    secret: false,
    description: 'Doğrudan TLS kullanımı (465 portu için true, 587 için false).',
    formatHint: 'true | false',
    affectedFeatures: ['SMTP TLS el sıkışması'],
  },
  {
    name: 'SMTP_USER',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'conditional',
    secret: false,
    description: 'SMTP kimlik doğrulama kullanıcı adı veya e-posta adresi.',
    formatHint: 'SMTP kullanıcı adı / e-posta',
    affectedFeatures: ['SMTP e-posta gönderimi'],
  },
  {
    name: 'SMTP_PASS',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'conditional',
    secret: true,
    description: 'SMTP uygulama şifresi veya API şifresi (yalnızca sunucu ortamında saklanır).',
    formatHint: 'Gizli SMTP parolası / uygulama şifresi',
    affectedFeatures: ['SMTP e-posta gönderimi'],
  },
  {
    name: 'SMTP_FROM_NAME',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'optional',
    secret: false,
    description: 'Giden e-postalarda görünen gönderici adı (varsayılan: Orbit).',
    formatHint: 'Metin (ör. Orbit)',
    affectedFeatures: ['Giden e-posta başlığı'],
  },
  {
    name: 'SMTP_FROM_EMAIL',
    scope: 'server',
    service: 'smtp_otp',
    requirement: 'optional',
    secret: false,
    description: 'Giden e-postalarda From adresi (tanımlı değilse SMTP_USER kullanılır).',
    formatHint: 'Geçerli e-posta adresi (ör. no-reply@orbit.chat)',
    affectedFeatures: ['Giden e-posta gönderici adresi'],
  },

  // GIF Providers (separate credentials; Klipy remains independent from GIPHY)
  {
    name: 'GIPHY_API_KEY',
    scope: 'server',
    service: 'klipy',
    requirement: 'optional',
    secret: true,
    description:
      'GIPHY GIF API sunucu anahtarı. KLIPY_API_KEY ile ayrı tutulur; GIPHY sağlayıcısı yalnızca kendi anahtarıyla etkinleşir.',
    formatHint: 'GIPHY API key (yalnızca sunucu; VITE_ ön eki kullanmayın)',
    affectedFeatures: ['GIPHY GIF trend & arama proxy’si'],
  },

  // Klipy GIF Service
  {
    name: 'KLIPY_API_KEY',
    scope: 'server',
    service: 'klipy',
    requirement: 'optional',
    secret: true,
    description:
      'Klipy GIF API sunucu anahtarı. Tanımlı değilse Orbit yerleşik canlı GIF akışına güvenli geçiş yapar.',
    formatHint: 'Klipy API anahtarı (yalnızca sunucu)',
    affectedFeatures: ['Klipy GIF trend & arama proxy’si'],
  },

  // Platform Owner Access Control
  {
    name: 'ORBIT_PLATFORM_OWNER_EMAILS',
    scope: 'server',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description:
      'Platform sahibi yetkisine sahip doğrulanmış e-posta adreslerinin virgülle ayrılmış sunucu listesi.',
    formatHint: 'sahip@alanadi.com',
    affectedFeatures: ['Sunucu tarafı Platform Sahibi kimlik doğrulaması', 'Yönetim Paneli erişimi'],
  },
  {
    name: 'ORBIT_PLATFORM_OWNER_UIDS',
    scope: 'server',
    service: 'core',
    requirement: 'optional',
    secret: false,
    description:
      'Platform sahibi yetkisine sahip Firebase UID değerlerinin virgülle ayrılmış sunucu listesi.',
    formatHint: 'uid1,uid2',
    affectedFeatures: ['Sunucu tarafı Platform Sahibi UID doğrulaması', 'Yönetim Paneli erişimi'],
  },
];

export const ORBIT_ENV_KEYS: readonly string[] = ORBIT_ENV_CATALOG.map((def) => def.name);

export interface EnvFormatIssue {
  variable: string;
  service: OrbitEnvService;
  message: string;
  severity: 'error' | 'warning';
}

export interface ServiceReadiness {
  status: 'ready' | 'degraded' | 'disabled';
  configured: boolean;
  summary: string;
  affectedFeatures: string[];
  missingVariables: string[];
}

export interface OrbitEnvValidationReport {
  ok: boolean;
  environmentMode: 'development' | 'production' | 'test';
  totalCatalogVariables: number;
  canonicalVariablesCount: number;
  aliasVariablesCount: number;
  configuredVariableNames: string[];
  missingRequired: string[];
  missingConditional: string[];
  formatIssues: EnvFormatIssue[];
  securityWarnings: string[];
  duplicateAliasesUsed: Array<{ alias: string; canonical: string }>;
  services: {
    firebase: ServiceReadiness;
    gemini: ServiceReadiness;
    smtpOtp: ServiceReadiness;
    klipy: ServiceReadiness;
    push: ServiceReadiness;
    apiGateway: ServiceReadiness;
  };
}

function cleanVal(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const PLACEHOLDER_PATTERNS = [
  /^your[_-]/i,
  /^replace[_-]/i,
  /^changeme$/i,
  /^example/i,
  /^test[_-]?key$/i,
  /^xxx+$/i,
  /^<.*>$/,
  /^todo$/i,
];

export function isPlaceholderValue(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(v));
}

export function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) && !/[\r\n,;<>]/.test(value);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseAllowedCorsOrigins(raw: string | undefined): {
  origins: string[];
  invalidEntries: string[];
  hasWildcard: boolean;
} {
  const cleaned = cleanVal(raw);
  if (!cleaned) {
    return { origins: [], invalidEntries: [], hasWildcard: false };
  }
  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const origins: string[] = [];
  const invalidEntries: string[] = [];
  let hasWildcard = false;

  for (const part of parts) {
    if (part === '*' || part.includes('*')) {
      hasWildcard = true;
      invalidEntries.push(part);
      continue;
    }
    try {
      const url = new URL(part);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        invalidEntries.push(part);
        continue;
      }
      origins.push(url.origin);
    } catch {
      invalidEntries.push(part);
    }
  }

  return { origins: Array.from(new Set(origins)), invalidEntries, hasWildcard };
}

export function validateOrbitEnvironment(
  env: Record<string, string | undefined>,
  options: {
    hasDefaultFirebaseConfig?: boolean;
    defaultFirebaseProjectId?: string;
    defaultMessagingSenderId?: string;
  } = {}
): OrbitEnvValidationReport {
  const rawNodeEnv = cleanVal(env.NODE_ENV).toLowerCase();
  const environmentMode: 'development' | 'production' | 'test' =
    rawNodeEnv === 'production'
      ? 'production'
      : rawNodeEnv === 'test'
        ? 'test'
        : 'development';

  const configuredVariableNames = ORBIT_ENV_CATALOG.filter((def) => cleanVal(env[def.name]) !== '').map(
    (def) => def.name
  );

  const missingRequired: string[] = [];
  const missingConditional: string[] = [];
  const formatIssues: EnvFormatIssue[] = [];
  const securityWarnings: string[] = [];
  const duplicateAliasesUsed: Array<{ alias: string; canonical: string }> = [];

  for (const def of ORBIT_ENV_CATALOG) {
    const val = cleanVal(env[def.name]);
    if (!val) continue;

    if (def.deprecatedAliasOf) {
      duplicateAliasesUsed.push({ alias: def.name, canonical: def.deprecatedAliasOf });
      if (cleanVal(env[def.deprecatedAliasOf])) {
        formatIssues.push({
          variable: def.name,
          service: def.service,
          severity: 'warning',
          message: `${def.name} ve ${def.deprecatedAliasOf} aynı anda tanımlanmış; ${def.deprecatedAliasOf} önceliklidir.`,
        });
      }
    }

    if (isPlaceholderValue(val)) {
      formatIssues.push({
        variable: def.name,
        service: def.service,
        severity: 'error',
        message: `${def.name} gerçek değer yerine örnek/yer tutucu metin içeriyor.`,
      });
    }
  }

  if (cleanVal(env.VITE_KLIPY_API_KEY)) {
    securityWarnings.push(
      'VITE_KLIPY_API_KEY tespit edildi: Gizli anahtarlar VITE_ önekiyle tanımlanmamalıdır. Değerini KLIPY_API_KEY olarak taşıyın.'
    );
  }
  if (cleanVal(env.VITE_GEMINI_API_KEY)) {
    securityWarnings.push(
      'VITE_GEMINI_API_KEY tespit edildi: Gemini anahtarı yalnızca sunucuda GEMINI_API_KEY olarak tutulmalıdır.'
    );
  }

  // Format checks
  const portVal = cleanVal(env.PORT);
  if (portVal) {
    const num = Number(portVal);
    if (!Number.isInteger(num) || num < 1 || num > 65535) {
      formatIssues.push({
        variable: 'PORT',
        service: 'core',
        severity: 'error',
        message: 'PORT 1 ile 65535 arasında geçerli bir tam sayı olmalıdır.',
      });
    }
  }

  if (rawNodeEnv && !['development', 'production', 'test'].includes(rawNodeEnv)) {
    formatIssues.push({
      variable: 'NODE_ENV',
      service: 'core',
      severity: 'warning',
      message: 'NODE_ENV yalnızca development, production veya test olmalıdır.',
    });
  }

  const maintVal = cleanVal(env.VITE_ORBIT_MAINTENANCE).toLowerCase();
  if (maintVal && maintVal !== 'true' && maintVal !== 'false') {
    formatIssues.push({
      variable: 'VITE_ORBIT_MAINTENANCE',
      service: 'core',
      severity: 'warning',
      message: 'VITE_ORBIT_MAINTENANCE yalnızca true veya false olmalıdır.',
    });
  }

  const disableHmrVal = cleanVal(env.DISABLE_HMR).toLowerCase();
  if (disableHmrVal && disableHmrVal !== 'true' && disableHmrVal !== 'false') {
    formatIssues.push({
      variable: 'DISABLE_HMR',
      service: 'core',
      severity: 'warning',
      message: 'DISABLE_HMR yalnızca true veya false olmalıdır.',
    });
  }

  const apiBaseUrl = cleanVal(env.VITE_API_BASE_URL);
  if (apiBaseUrl && !isValidHttpUrl(apiBaseUrl)) {
    formatIssues.push({
      variable: 'VITE_API_BASE_URL',
      service: 'deployment',
      severity: 'error',
      message: 'VITE_API_BASE_URL geçerli bir http:// veya https:// URL olmalıdır.',
    });
  }

  const corsParsed = parseAllowedCorsOrigins(env.CORS_ALLOWED_ORIGINS);
  if (corsParsed.hasWildcard) {
    formatIssues.push({
      variable: 'CORS_ALLOWED_ORIGINS',
      service: 'deployment',
      severity: 'error',
      message: 'CORS_ALLOWED_ORIGINS güvenlik nedeniyle wildcard (*) içeremez; açık origin URL listesi girin.',
    });
    securityWarnings.push('CORS_ALLOWED_ORIGINS içinde wildcard (*) reddedildi.');
  } else if (corsParsed.invalidEntries.length > 0) {
    formatIssues.push({
      variable: 'CORS_ALLOWED_ORIGINS',
      service: 'deployment',
      severity: 'error',
      message: `CORS_ALLOWED_ORIGINS içinde geçersiz origin adresi var (${corsParsed.invalidEntries.length} adet).`,
    });
  }

  // Firebase readiness
  const fbProject =
    cleanVal(env.VITE_FIREBASE_PROJECT_ID) ||
    cleanVal(env.FIREBASE_PROJECT_ID) ||
    cleanVal(options.defaultFirebaseProjectId);
  const fbSenderId =
    cleanVal(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || cleanVal(options.defaultMessagingSenderId);
  const hasFirebase = Boolean(fbProject && fbProject !== 'remixed-project-id');
  const fbApiKey = cleanVal(env.VITE_FIREBASE_API_KEY);
  if (fbApiKey && (fbApiKey.length < 16 || /\s/.test(fbApiKey))) {
    formatIssues.push({
      variable: 'VITE_FIREBASE_API_KEY',
      service: 'firebase',
      severity: 'error',
      message: 'VITE_FIREBASE_API_KEY geçersiz formatta görünüyor.',
    });
  }
  if (!hasFirebase) {
    missingRequired.push('VITE_FIREBASE_PROJECT_ID');
  }

  // Gemini readiness
  const geminiKey = cleanVal(env.GEMINI_API_KEY);
  const geminiInvalid = Boolean(
    geminiKey && (geminiKey.length < 20 || /\s/.test(geminiKey) || isPlaceholderValue(geminiKey))
  );
  if (geminiInvalid) {
    formatIssues.push({
      variable: 'GEMINI_API_KEY',
      service: 'gemini',
      severity: 'error',
      message: 'GEMINI_API_KEY geçerli bir API anahtarı formatında değil (min 20 karakter, boşluksuz).',
    });
  }
  if (!geminiKey) {
    missingConditional.push('GEMINI_API_KEY');
  }

  // OTP HMAC Secret
  const otpSecret = cleanVal(env.OTP_HMAC_SECRET);
  if (otpSecret && (otpSecret.length < 16 || /\s/.test(otpSecret))) {
    formatIssues.push({
      variable: 'OTP_HMAC_SECRET',
      service: 'smtp_otp',
      severity: 'error',
      message: 'OTP_HMAC_SECRET en az 16 (önerilen 32+) karakter ve boşluksuz olmalıdır.',
    });
  }
  if (!otpSecret) {
    missingConditional.push('OTP_HMAC_SECRET');
    if (environmentMode === 'production') {
      securityWarnings.push(
        'Production ortamında OTP_HMAC_SECRET tanımlı değil; geçici bellek anahtarı soğuk başlatmalarda sıfırlanır.'
      );
    }
  }

  // SMTP checks
  const smtpHost = cleanVal(env.SMTP_HOST);
  const smtpUser = cleanVal(env.SMTP_USER);
  const smtpPass = cleanVal(env.SMTP_PASS);
  const smtpPortRaw = cleanVal(env.SMTP_PORT);
  const smtpSecureRaw = cleanVal(env.SMTP_SECURE).toLowerCase();
  const smtpFromEmail = cleanVal(env.SMTP_FROM_EMAIL) || smtpUser;

  if (smtpPortRaw) {
    const sp = Number(smtpPortRaw);
    if (!Number.isInteger(sp) || sp < 1 || sp > 65535) {
      formatIssues.push({
        variable: 'SMTP_PORT',
        service: 'smtp_otp',
        severity: 'error',
        message: 'SMTP_PORT 1 ile 65535 arasında geçerli bir port numarası olmalıdır.',
      });
    }
  }
  if (smtpSecureRaw && !['true', 'false', '1', '0'].includes(smtpSecureRaw)) {
    formatIssues.push({
      variable: 'SMTP_SECURE',
      service: 'smtp_otp',
      severity: 'error',
      message: 'SMTP_SECURE true/false veya 1/0 olmalıdır.',
    });
  }
  if (smtpFromEmail && !isValidEmailFormat(smtpFromEmail)) {
    formatIssues.push({
      variable: 'SMTP_FROM_EMAIL',
      service: 'smtp_otp',
      severity: 'error',
      message: 'SMTP gönderici e-posta adresi geçerli formatta değil.',
    });
  }

  const smtpMissing: string[] = [];
  if (!smtpHost) smtpMissing.push('SMTP_HOST');
  if (!smtpUser) smtpMissing.push('SMTP_USER');
  if (!smtpPass) smtpMissing.push('SMTP_PASS');

  const anySmtpSet = Boolean(smtpHost || smtpUser || smtpPass);
  if (smtpMissing.length > 0) {
    for (const k of smtpMissing) {
      if (!missingConditional.includes(k)) missingConditional.push(k);
    }
    if (anySmtpSet) {
      formatIssues.push({
        variable: smtpMissing[0],
        service: 'smtp_otp',
        severity: 'warning',
        message: `SMTP kısmen yapılandırılmış; eksik değişkenler: ${smtpMissing.join(', ')}.`,
      });
    }
  }

  const smtpInvalid = formatIssues.some(
    (i) => i.service === 'smtp_otp' && i.severity === 'error'
  );
  const smtpConfigured = smtpMissing.length === 0 && Boolean(smtpFromEmail) && !smtpInvalid;

  // Klipy checks
  const klipyKey = cleanVal(env.KLIPY_API_KEY);
  const klipyInvalid = Boolean(
    klipyKey && (klipyKey.length < 8 || /\s/.test(klipyKey) || isPlaceholderValue(klipyKey))
  );
  if (klipyInvalid) {
    formatIssues.push({
      variable: 'KLIPY_API_KEY',
      service: 'klipy',
      severity: 'error',
      message: 'KLIPY_API_KEY geçersiz formatta görünüyor.',
    });
  }

  // VAPID Push checks
  const vapidKey = cleanVal(env.VITE_FIREBASE_VAPID_KEY);
  if (vapidKey && (vapidKey.length < 20 || !/^[A-Za-z0-9_-]+$/.test(vapidKey))) {
    formatIssues.push({
      variable: 'VITE_FIREBASE_VAPID_KEY',
      service: 'push',
      severity: 'error',
      message: 'VAPID genel anahtarı URL-safe Base64 formatında (min 20 karakter) olmalıdır.',
    });
  }

  const hasErrors =
    missingRequired.length > 0 || formatIssues.some((i) => i.severity === 'error');

  const geminiConfigured = Boolean(geminiKey) && !geminiInvalid;
  const klipyConfigured = Boolean(klipyKey) && !klipyInvalid;
  const pushConfigured = Boolean(vapidKey && fbSenderId) && !formatIssues.some((i) => i.service === 'push' && i.severity === 'error');

  return {
    ok: !hasErrors,
    environmentMode,
    totalCatalogVariables: ORBIT_ENV_CATALOG.length,
    canonicalVariablesCount: ORBIT_ENV_CATALOG.filter((d) => !d.deprecatedAliasOf).length,
    aliasVariablesCount: ORBIT_ENV_CATALOG.filter((d) => Boolean(d.deprecatedAliasOf)).length,
    configuredVariableNames,
    missingRequired,
    missingConditional,
    formatIssues,
    securityWarnings,
    duplicateAliasesUsed,
    services: {
      firebase: {
        status: hasFirebase ? 'ready' : 'disabled',
        configured: hasFirebase,
        summary: hasFirebase
          ? options.hasDefaultFirebaseConfig && !cleanVal(env.VITE_FIREBASE_PROJECT_ID)
            ? 'firebase-applet-config.json üzerinden aktif.'
            : 'Ortam değişkenleriyle yapılandırıldı.'
          : 'Firebase proje kimliği eksik; Auth ve Firestore başlatılamaz.',
        affectedFeatures: ['Kullanıcı Girişi', 'Cloud Firestore', 'Token Doğrulama'],
        missingVariables: hasFirebase ? [] : ['VITE_FIREBASE_PROJECT_ID'],
      },
      gemini: {
        status: geminiConfigured ? 'ready' : 'disabled',
        configured: geminiConfigured,
        summary: geminiConfigured
          ? 'Sunucu tarafı Gemini API hazır.'
          : 'GEMINI_API_KEY tanımlı değil veya geçersiz; /api/gemini/assist kontrollü devre dışı.',
        affectedFeatures: ['Sunucu tarafı Gemini yapay zeka yardımcısı (/api/gemini/assist)'],
        missingVariables: geminiKey ? [] : ['GEMINI_API_KEY'],
      },
      smtpOtp: {
        status: smtpConfigured ? (otpSecret ? 'ready' : 'degraded') : 'disabled',
        configured: smtpConfigured,
        summary: smtpConfigured
          ? otpSecret
            ? 'SMTP e-posta ve kalıcı HMAC OTP doğrulaması aktif.'
            : 'SMTP aktif; OTP_HMAC_SECRET eksik olduğu için geçici bellek anahtarı kullanılıyor.'
          : 'SMTP değişkenleri eksik; uygulama çalışmaya devam eder, e-posta OTP yerine Firebase doğrulama bağlantısı kullanılır.',
        affectedFeatures: ['6 Haneli OTP E-postası', 'Hoş Geldin E-postası', 'Sunucu Davet E-postası'],
        missingVariables: [...smtpMissing, ...(otpSecret ? [] : ['OTP_HMAC_SECRET'])],
      },
      klipy: {
        status: klipyConfigured ? 'ready' : 'degraded',
        configured: klipyConfigured,
        summary: klipyConfigured
          ? 'Klipy GIF API anahtarı sunucu tarafında aktif.'
          : 'KLIPY_API_KEY tanımlı değil; yerleşik canlı Orbit GIF akışı devrede.',
        affectedFeatures: ['Klipy GIF araması (otomatik yedek akış aktif)'],
        missingVariables: klipyKey ? [] : ['KLIPY_API_KEY'],
      },
      push: {
        status: pushConfigured ? 'ready' : 'degraded',
        configured: pushConfigured,
        summary: pushConfigured
          ? 'Web Push (FCM VAPID) bildirimleri aktif.'
          : 'VITE_FIREBASE_VAPID_KEY tanımlı değil; uygulama içi gerçek zamanlı bildirimler aktif.',
        affectedFeatures: ['Kapalı sekme FCM Web Push bildirimleri'],
        missingVariables: vapidKey ? [] : ['VITE_FIREBASE_VAPID_KEY'],
      },
      apiGateway: {
        status: corsParsed.origins.length > 0 ? 'ready' : 'degraded',
        configured: corsParsed.invalidEntries.length === 0 && !corsParsed.hasWildcard,
        summary:
          corsParsed.origins.length > 0
            ? `${corsParsed.origins.length} harici frontend origin için güvenli CORS aktif.`
            : 'Yalnızca aynı origin istekleri açık; farklı AI Studio hesabı için CORS_ALLOWED_ORIGINS ekleyin.',
        affectedFeatures: ['Çoklu AI Studio hesabı desteği', 'Vercel <-> Harici frontend erişimi'],
        missingVariables: corsParsed.origins.length > 0 ? [] : ['CORS_ALLOWED_ORIGINS'],
      },
    },
  };
}

export function formatOrbitEnvStartupReport(report: OrbitEnvValidationReport): string {
  const lines = [
    `[Orbit Env] Mod=${report.environmentMode} | Tanımlı=${report.configuredVariableNames.length}/${report.totalCatalogVariables}`,
    `[Orbit Env] Servisler => Firebase:${report.services.firebase.status} | Gemini:${report.services.gemini.status} | SMTP/OTP:${report.services.smtpOtp.status} | Klipy:${report.services.klipy.status} | Push:${report.services.push.status} | Gateway:${report.services.apiGateway.status}`,
  ];
  if (report.missingRequired.length > 0) {
    lines.push(`[Orbit Env] Eksik zorunlu: ${report.missingRequired.join(', ')}`);
  }
  if (report.formatIssues.length > 0) {
    for (const issue of report.formatIssues) {
      lines.push(`[Orbit Env] (${issue.severity}) ${issue.variable}: ${issue.message}`);
    }
  }
  if (report.securityWarnings.length > 0) {
    for (const warn of report.securityWarnings) {
      lines.push(`[Orbit Env] Güvenlik uyarısı: ${warn}`);
    }
  }
  return lines.join('\n');
}

export interface DocsSyncAuditResult {
  ok: boolean;
  missingInEnvExample: string[];
  missingInDocsMarkdown: string[];
  potentialSecretsInEnvExample: string[];
}

export function auditEnvDocumentationSync(
  envExampleContent: string,
  envDocMarkdownContent: string
): DocsSyncAuditResult {
  const canonicalNames = ORBIT_ENV_CATALOG.filter((d) => !d.deprecatedAliasOf).map((d) => d.name);

  const exampleLines = envExampleContent.split(/\r?\n/);
  const declaredInExample = new Map<string, string>();

  for (const rawLine of exampleLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = cleanVal(line.slice(eqIdx + 1));
    declaredInExample.set(key, val);
  }

  const missingInEnvExample = canonicalNames.filter((name) => !declaredInExample.has(name));
  const missingInDocsMarkdown = canonicalNames.filter(
    (name) => !envDocMarkdownContent.includes(name)
  );

  const secretKeyNames = new Set(
    ORBIT_ENV_CATALOG.filter((d) => d.secret).map((d) => d.name)
  );
  const potentialSecretsInEnvExample: string[] = [];

  for (const [key, val] of declaredInExample.entries()) {
    if (!val) continue;
    if (secretKeyNames.has(key) && !isPlaceholderValue(val)) {
      potentialSecretsInEnvExample.push(key);
    }
    if (/^(AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})/.test(val)) {
      if (!potentialSecretsInEnvExample.includes(key)) {
        potentialSecretsInEnvExample.push(key);
      }
    }
  }

  return {
    ok:
      missingInEnvExample.length === 0 &&
      missingInDocsMarkdown.length === 0 &&
      potentialSecretsInEnvExample.length === 0,
    missingInEnvExample,
    missingInDocsMarkdown,
    potentialSecretsInEnvExample,
  };
}
