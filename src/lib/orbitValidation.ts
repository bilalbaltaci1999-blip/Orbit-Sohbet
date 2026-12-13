import {
  VALID_FOUNDING_BETA_CODES,
  type OrbitAttachmentType,
  type OrbitBetaCohort,
  type SafetyReportCategory,
} from './orbitTypes';

export const ORBIT_LIMITS = {
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  USERNAME_PATTERN: /^[a-z0-9_]{3,24}$/,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 32,
  BIO_MAX: 160,
  EMAIL_MIN: 5,
  EMAIL_MAX: 120,
  BIRTH_DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  PASSWORD_MIN: 8,
  INVITE_CODE_MAX: 24,
  FEEDBACK_TITLE_MIN: 3,
  FEEDBACK_TITLE_MAX: 80,
  FEEDBACK_DETAILS_MIN: 10,
  FEEDBACK_DETAILS_MAX: 600,
  SERVER_NAME_MIN: 2,
  SERVER_NAME_MAX: 48,
  SERVER_TAG_MIN: 2,
  SERVER_TAG_MAX: 5,
  SERVER_TAG_PATTERN: /^[A-ZÇĞİÖŞÜ0-9]{2,5}$/,
  CHANNEL_NAME_MIN: 1,
  CHANNEL_NAME_MAX: 48,
  CHANNEL_TOPIC_MAX: 1024,
  MESSAGE_MAX: 2000,
  PERSONAL_NOTE_MAX: 300,
} as const;

export function normalizeInviteCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, ORBIT_LIMITS.INVITE_CODE_MAX);
}

export function extractInviteCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withoutDomain = trimmed
    .replace(/^https?:\/\/(www\.)?(orbitsohbet\.com|orbit\.chat|orbitchat\.ai\.studio|discord\.gg)\//i, '')
    .replace(/^davet\//i, '')
    .split(/[/?#\s]/)[0];
  return (withoutDomain || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, ORBIT_LIMITS.INVITE_CODE_MAX);
}

export function evaluateBetaInviteCode(raw: string): {
  normalized: string;
  cohort: OrbitBetaCohort;
  isRecognized: boolean;
  error: string | null;
} {
  const normalized = normalizeInviteCodeInput(raw);
  if (!normalized) {
    return {
      normalized: '',
      cohort: 'open_beta',
      isRecognized: false,
      error: null,
    };
  }
  const recognized = (VALID_FOUNDING_BETA_CODES as readonly string[]).includes(normalized);
  if (recognized) {
    return {
      normalized,
      cohort: 'founding_beta',
      isRecognized: true,
      error: null,
    };
  }
  return {
    normalized,
    cohort: 'open_beta',
    isRecognized: false,
    error:
      'Geçersiz davet kodu. Kurucu erişim için ORBIT2026 kodunu deneyebilir veya boş bırakıp Açık Beta ile devam edebilirsiniz.',
  };
}

export function normalizeUsernameInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, ORBIT_LIMITS.USERNAME_MAX);
}

export function normalizeChannelNameInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9çğıöşü\-_]/gi, '')
    .slice(0, ORBIT_LIMITS.CHANNEL_NAME_MAX);
}

export function validateUsername(username: string): string | null {
  if (!username) {
    return 'Kullanıcı adı zorunludur.';
  }
  if (username.length < ORBIT_LIMITS.USERNAME_MIN) {
    return `Kullanıcı adı en az ${ORBIT_LIMITS.USERNAME_MIN} karakter olmalıdır.`;
  }
  if (username.length > ORBIT_LIMITS.USERNAME_MAX) {
    return `Kullanıcı adı en fazla ${ORBIT_LIMITS.USERNAME_MAX} karakter olabilir.`;
  }
  if (!ORBIT_LIMITS.USERNAME_PATTERN.test(username)) {
    return 'Sadece küçük harf (a-z), rakam (0-9) ve alt çizgi (_) kullanabilirsiniz.';
  }
  return null;
}

export function validateDisplayName(displayName: string): string | null {
  const trimmed = displayName.trim();
  if (trimmed.length < ORBIT_LIMITS.DISPLAY_NAME_MIN) {
    return `Görünen ad en az ${ORBIT_LIMITS.DISPLAY_NAME_MIN} karakter olmalıdır.`;
  }
  if (trimmed.length > ORBIT_LIMITS.DISPLAY_NAME_MAX) {
    return `Görünen ad en fazla ${ORBIT_LIMITS.DISPLAY_NAME_MAX} karakter olabilir.`;
  }
  return null;
}

export function validateServerName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < ORBIT_LIMITS.SERVER_NAME_MIN) {
    return `Sunucu adı en az ${ORBIT_LIMITS.SERVER_NAME_MIN} karakter olmalıdır.`;
  }
  if (trimmed.length > ORBIT_LIMITS.SERVER_NAME_MAX) {
    return `Sunucu adı en fazla ${ORBIT_LIMITS.SERVER_NAME_MAX} karakter olabilir.`;
  }
  return null;
}

export function validateChannelName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < ORBIT_LIMITS.CHANNEL_NAME_MIN) {
    return 'Kanal adı boş bırakılamaz.';
  }
  if (trimmed.length > ORBIT_LIMITS.CHANNEL_NAME_MAX) {
    return `Kanal adı en fazla ${ORBIT_LIMITS.CHANNEL_NAME_MAX} karakter olabilir.`;
  }
  return null;
}

export function convertEmoticons(text: string, enabled: boolean): string {
  if (!enabled) return text;
  return text
    .replace(/(^|\s):\)(?=\s|$)/g, '$1🙂')
    .replace(/(^|\s):D(?=\s|$)/g, '$1😄')
    .replace(/(^|\s)<3(?=\s|$)/g, '$1❤️')
    .replace(/(^|\s):\((?=\s|$)/g, '$1🙁')
    .replace(/(^|\s);\)(?=\s|$)/g, '$1😉');
}

export function toggleMessageReaction(
  currentReactions: Record<string, number> | undefined,
  currentUsers: Record<string, string[]> | undefined,
  emoji: string,
  uid: string
): {
  reactions: Record<string, number>;
  reactionUsers: Record<string, string[]>;
  added: boolean;
} {
  const reactions = { ...(currentReactions || {}) };
  const reactionUsers: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(currentUsers || {})) {
    if (Array.isArray(list)) reactionUsers[k] = [...list];
  }
  const existingList = reactionUsers[emoji] || [];
  const hasReacted = existingList.includes(uid);

  if (hasReacted) {
    const nextList = existingList.filter((id) => id !== uid);
    if (nextList.length === 0) {
      delete reactionUsers[emoji];
    } else {
      reactionUsers[emoji] = nextList;
    }
    const nextCount = Math.max(0, (reactions[emoji] ?? existingList.length) - 1);
    if (nextCount === 0) {
      delete reactions[emoji];
    } else {
      reactions[emoji] = nextCount;
    }
    return { reactions, reactionUsers, added: false };
  }

  const nextList = [...existingList, uid].slice(-200);
  reactionUsers[emoji] = nextList;
  reactions[emoji] = Math.max(nextList.length, (reactions[emoji] || 0) + 1);
  return { reactions, reactionUsers, added: true };
}

export function formatOrbsBalance(amount: number): string {
  return new Intl.NumberFormat('tr-TR').format(Math.max(0, Math.round(amount)));
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'E-posta adresi zorunludur.';
  }
  if (trimmed.length < ORBIT_LIMITS.EMAIL_MIN || trimmed.length > ORBIT_LIMITS.EMAIL_MAX) {
    return 'Geçerli uzunlukta bir e-posta adresi girin.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Geçerli bir e-posta adresi formatı girin (ör. ad@alanadi.com).';
  }
  return null;
}

export function validateBirthDate(year: string, month: string, day: string): string | null {
  if (!year || !month || !day) {
    return 'Doğum tarihinizi eksiksiz seçin.';
  }
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (!ORBIT_LIMITS.BIRTH_DATE_PATTERN.test(iso)) {
    return 'Geçersiz tarih formatı.';
  }
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Geçerli bir takvim tarihi seçin.';
  }
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() + 1 !== m ||
    parsed.getUTCDate() !== d
  ) {
    return 'Seçilen ay için geçerli bir gün değil.';
  }
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const monthDiff = now.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < d)) {
    age -= 1;
  }
  if (age < 13) {
    return 'Orbit hesabı oluşturmak için en az 13 yaşında olmalısınız.';
  }
  if (age > 120) {
    return 'Geçerli bir doğum yılı seçin.';
  }
  return null;
}

export function validateFeedbackInput(title: string, details: string): string | null {
  const cleanTitle = title.trim();
  const cleanDetails = details.trim();
  if (cleanTitle.length < ORBIT_LIMITS.FEEDBACK_TITLE_MIN) {
    return `Başlık en az ${ORBIT_LIMITS.FEEDBACK_TITLE_MIN} karakter olmalıdır.`;
  }
  if (cleanTitle.length > ORBIT_LIMITS.FEEDBACK_TITLE_MAX) {
    return `Başlık en fazla ${ORBIT_LIMITS.FEEDBACK_TITLE_MAX} karakter olabilir.`;
  }
  if (cleanDetails.length < ORBIT_LIMITS.FEEDBACK_DETAILS_MIN) {
    return `Açıklama en az ${ORBIT_LIMITS.FEEDBACK_DETAILS_MIN} karakter olmalıdır.`;
  }
  if (cleanDetails.length > ORBIT_LIMITS.FEEDBACK_DETAILS_MAX) {
    return `Açıklama en fazla ${ORBIT_LIMITS.FEEDBACK_DETAILS_MAX} karakter olabilir.`;
  }
  return null;
}

const VALID_REPORT_CATEGORIES: SafetyReportCategory[] = [
  'spam',
  'harassment',
  'inappropriate',
  'raid',
  'other',
];

export function validateSafetyReport(
  category: SafetyReportCategory,
  details: string
): string | null {
  if (!VALID_REPORT_CATEGORIES.includes(category)) {
    return 'Geçerli bir rapor kategorisi seçin.';
  }
  const cleanDetails = details.trim();
  if (cleanDetails.length < ORBIT_LIMITS.FEEDBACK_DETAILS_MIN) {
    return `Rapor açıklaması en az ${ORBIT_LIMITS.FEEDBACK_DETAILS_MIN} karakter olmalıdır.`;
  }
  if (cleanDetails.length > ORBIT_LIMITS.FEEDBACK_DETAILS_MAX) {
    return `Rapor açıklaması en fazla ${ORBIT_LIMITS.FEEDBACK_DETAILS_MAX} karakter olabilir.`;
  }
  return null;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  toneClass: string;
  barClass: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return {
      score: 0,
      label: 'Şifre girilmedi',
      toneClass: 'text-slate-400',
      barClass: 'bg-slate-700',
    };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return {
      score: 1,
      label: 'Zayıf — en az 8 karakter, büyük harf ve rakam ekleyin',
      toneClass: 'text-rose-400',
      barClass: 'bg-rose-500',
    };
  }
  if (score === 2) {
    return {
      score: 2,
      label: 'Orta — sembol veya büyük/küçük harf çeşitliliği ekleyin',
      toneClass: 'text-amber-400',
      barClass: 'bg-amber-500',
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'İyi — güvenli hesap seviyesi',
      toneClass: 'text-blue-400',
      barClass: 'bg-blue-500',
    };
  }
  return {
    score: 4,
    label: 'Güçlü — yüksek koruma',
    toneClass: 'text-emerald-400',
    barClass: 'bg-emerald-500',
  };
}

export function translateFirebaseAuthError(
  error: unknown,
  currentHostname?: string,
  provider?: 'google' | 'password'
): {
  message: string;
  code?: string;
  needsEmailProviderSetup?: boolean;
  canUseRedirectFallback?: boolean;
  canOpenInNewTab?: boolean;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const activeHost =
    currentHostname ||
    (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '');
  const isInsideIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edin.',
      };
    case 'auth/missing-password':
      return { code, message: 'Lütfen şifrenizi girin.' };
    case 'auth/invalid-email':
      return { code, message: 'Geçersiz e-posta adresi formatı.' };
    case 'auth/email-already-in-use':
      return {
        code,
        message:
          'Bu e-posta adresi zaten kayıtlı. Giriş Yap sekmesinden devam edebilirsiniz.',
      };
    case 'auth/weak-password':
      return { code, message: 'Şifreniz en az 6 karakterden oluşmalı ve daha güçlü olmalıdır.' };
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return {
        code,
        message:
          'Çok fazla deneme veya geçici kota sınırı oluştu. Lütfen biraz bekleyip tekrar deneyin.',
      };
    case 'auth/user-token-expired':
    case 'auth/requires-recent-login':
      return {
        code,
        message:
          'Güvenlik nedeniyle oturumunuzun yenilenmesi gerekiyor. Çıkış yapıp tekrar giriş yapın.',
      };
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
      return {
        code,
        needsEmailProviderSetup: true,
        message: 'Doğrulama bağlantısı yönlendirme adresi Firebase ayarlarında yetkili değil.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/user-cancelled':
      return {
        code,
        canOpenInNewTab: isInsideIframe,
        message: isInsideIframe
          ? 'Google oturum açma penceresi tamamlanmadan kapatıldı. Tarayıcı gömülü pencerede oturumu kesiyorsa uygulamayı yeni sekmede açarak deneyin.'
          : 'Google oturum açma penceresi tamamlanmadan kapatıldı.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Önceki Google giriş isteği yeni bir pencereyle değiştirildi. Lütfen tekrar deneyin.',
      };
    case 'auth/redirect-operation-pending':
      return {
        code,
        canOpenInNewTab: isInsideIframe,
        message:
          'Önceki Google yönlendirme girişi hâlâ bekliyor. Sayfayı yenileyin veya yeni sekmede tekrar deneyin.',
      };
    case 'auth/redirect-cancelled-by-user':
      return {
        code,
        message: 'Google yönlendirme oturum açma işlemi tamamlanmadan iptal edildi.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        canUseRedirectFallback: !isInsideIframe,
        canOpenInNewTab: isInsideIframe,
        message: isInsideIframe
          ? 'Tarayıcınız gömülü pencere içindeki Google açılır penceresini engelledi. Açılır pencerelere izin verin veya uygulamayı yeni sekmede açın.'
          : 'Tarayıcınız açılır pencereyi engelledi. İzin verin veya yönlendirme ile Google girişini kullanın.',
      };
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return {
        code,
        canOpenInNewTab: true,
        message:
          'Tarayıcınız gömülü pencerede üçüncü taraf çerezleri veya yerel depolamayı kısıtlıyor. Uygulamayı yeni sekmede açıp Google ile giriş yapın.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        needsEmailProviderSetup: true,
        message: activeHost
          ? `Bu alan adı (${activeHost}) Firebase Authentication → Settings → Authorized domains listesinde yetkili değil. Firebase Console üzerinden "${activeHost}" alan adını ekleyin.`
          : 'Bu alan adı Firebase Authentication → Settings → Authorized domains listesinde yetkili değil.',
      };
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return {
        code,
        needsEmailProviderSetup: true,
        message:
          'Firebase API anahtarı geçersiz görünüyor. Ortam değişkenlerindeki VITE_FIREBASE_API_KEY değerini kontrol edin.',
      };
    case 'auth/credential-already-in-use':
      return {
        code,
        message: 'Bu Google hesabı zaten başka bir Orbit hesabına bağlı.',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'Bu e-posta adresi farklı bir giriş yöntemiyle kayıtlı. E-posta ve şifrenizle giriş yapmayı deneyin.',
      };
    case 'auth/user-disabled':
      return { code, message: 'Bu hesap yönetici tarafından devre dışı bırakılmış.' };
    case 'auth/admin-restricted-operation':
      return {
        code,
        needsEmailProviderSetup: true,
        message: 'Bu kayıt veya giriş işlemi proje yöneticisi ayarları tarafından kısıtlanmış.',
      };
    case 'auth/missing-or-invalid-nonce':
    case 'auth/invalid-oauth-provider':
    case 'auth/invalid-oauth-client-id':
      return {
        code,
        needsEmailProviderSetup: true,
        canOpenInNewTab: isInsideIframe,
        message: `Google OAuth yapılandırması doğrulamayı tamamlayamadı (${code}). Firebase Console → Sign-in method → Google sağlayıcısını kontrol edin.`,
      };
    case 'auth/internal-error':
      return {
        code,
        needsEmailProviderSetup: true,
        canOpenInNewTab: isInsideIframe,
        message:
          provider === 'google'
            ? 'Google kimlik doğrulama penceresi iç hata verdi (auth/internal-error). Gömülü pencere engellenmiş olabilir veya Google sağlayıcısı/OAuth izinleri eksik olabilir.'
            : 'Kimlik doğrulama servisinde iç hata oluştu. Sağlayıcı ayarlarını ve yetkili alan adlarını kontrol edip tekrar deneyin.',
      };
    case 'auth/network-request-failed':
    case 'auth/timeout':
      return {
        code,
        message: 'Ağ bağlantısı kurulamadı veya zaman aşımına uğradı. İnternet bağlantınızı kontrol edin.',
      };
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return {
        code,
        needsEmailProviderSetup: true,
        message:
          provider === 'google'
            ? 'Google ile giriş sağlayıcısı henüz Firebase Console → Authentication → Sign-in method bölümünden etkinleştirilmemiş.'
            : 'E-posta/Şifre ile giriş ve kayıt sağlayıcısı henüz Firebase Console → Authentication → Sign-in method bölümünden etkinleştirilmemiş.',
      };
    default: {
      const rawMsg = error instanceof Error ? error.message : String(error);
      if (
        rawMsg.includes('OPERATION_NOT_ALLOWED') ||
        rawMsg.includes('operation-not-allowed') ||
        rawMsg.includes('PASSWORD_LOGIN_DISABLED')
      ) {
        return {
          code,
          needsEmailProviderSetup: true,
          message:
            provider === 'google'
              ? 'Google ile giriş sağlayıcısı Firebase Console → Authentication → Sign-in method adımında aktif değil.'
              : 'E-posta/Şifre ile giriş ve kayıt sağlayıcısı Firebase Console → Authentication → Sign-in method adımında aktif değil.',
        };
      }
      if (rawMsg.includes('EMAIL_EXISTS')) {
        return {
          code,
          message:
            'Bu e-posta adresi zaten kayıtlı. Giriş Yap sekmesinden devam edebilirsiniz.',
        };
      }
      if (
        rawMsg.includes('INVALID_LOGIN_CREDENTIALS') ||
        rawMsg.includes('INVALID_PASSWORD') ||
        rawMsg.includes('EMAIL_NOT_FOUND')
      ) {
        return { code, message: 'E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edin.' };
      }
      if (rawMsg.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        return {
          code,
          message: 'Çok fazla başarısız deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.',
        };
      }
      if (rawMsg.includes('UNAUTHORIZED_DOMAIN') || rawMsg.includes('unauthorized-domain')) {
        return {
          code,
          needsEmailProviderSetup: true,
          message: activeHost
            ? `Bu alan adı (${activeHost}) Firebase Console → Authorized domains listesinde yer almıyor.`
            : 'Bu alan adı Firebase Console → Authorized domains listesinde yer almıyor.',
        };
      }
      return {
        code,
        canOpenInNewTab: provider === 'google' && isInsideIframe,
        message: code
          ? `İşlem sırasında beklenmeyen bir kimlik doğrulama hatası oluştu (${code}).`
          : 'İşlem sırasında beklenmeyen bir kimlik doğrulama hatası oluştu.',
      };
    }
  }
}

export const TURKISH_MONTHS = [
  { value: '01', label: 'Ocak' },
  { value: '02', label: 'Şubat' },
  { value: '03', label: 'Mart' },
  { value: '04', label: 'Nisan' },
  { value: '05', label: 'Mayıs' },
  { value: '06', label: 'Haziran' },
  { value: '07', label: 'Temmuz' },
  { value: '08', label: 'Ağustos' },
  { value: '09', label: 'Eylül' },
  { value: '10', label: 'Ekim' },
  { value: '11', label: 'Kasım' },
  { value: '12', label: 'Aralık' },
];

export const ORBIT_MAX_ATTACHMENT_CHARS = 320000;

export function validateAttachmentPayload(input: {
  type: OrbitAttachmentType;
  url: string;
  name?: string;
  durationSec?: number;
}): string | null {
  const url = input.url.trim();
  if (!url) {
    return 'Ek dosya bağlantısı boş olamaz.';
  }
  if (url.length > ORBIT_MAX_ATTACHMENT_CHARS) {
    return 'Medya dosyası boyut sınırını aşıyor. Lütfen daha küçük bir dosya seçin.';
  }
  if (input.type === 'image') {
    const validImage =
      url.startsWith('data:image/') || /^https:\/\/[^\s]+$/i.test(url);
    if (!validImage) {
      return 'Geçerli bir fotoğraf formatı (PNG, JPG, WEBP veya GIF) seçin.';
    }
  }
  if (input.type === 'gif') {
    const validGif =
      url.startsWith('gif://') ||
      url.startsWith('data:image/gif') ||
      /^https:\/\/[^\s]+$/i.test(url);
    if (!validGif) {
      return 'Geçerli bir GIF seçin veya https:// ile başlayan bir GIF bağlantısı girin.';
    }
  }
  if (input.type === 'voice') {
    if (!url.startsWith('data:audio/')) {
      return 'Geçersiz ses kaydı formatı.';
    }
    if (
      typeof input.durationSec === 'number' &&
      (input.durationSec < 0 || input.durationSec > 120)
    ) {
      return 'Sesli mesaj süresi en fazla 120 saniye olabilir.';
    }
  }
  return null;
}


export function validateGroupChatName(name: string): string | null {
  const clean = name.trim();
  if (clean.length < 2) return 'Grup adı en az 2 karakter olmalıdır.';
  if (clean.length > 48) return 'Grup adı en fazla 48 karakter olabilir.';
  if (/[<>\u0000-\u001f]/.test(clean)) return 'Grup adı geçersiz karakter içeriyor.';
  return null;
}

export function validateGroupMemberUids(memberUids: string[]): string | null {
  const clean = memberUids.filter((uid) => typeof uid === 'string' && uid.trim().length > 0);
  if (clean.length < 2) return 'Bir grup oluşturmak için en az 2 farklı üye gerekir.';
  if (new Set(clean).size !== clean.length) return 'Grup üye listesinde tekrar eden kullanıcı var.';
  if (clean.length > 25) return 'Bir grup en fazla 25 üyeye sahip olabilir.';
  return null;
}

export function validateWallpaperDataOrUrl(value: string): string | null {
  const clean = value.trim();
  if (!clean) return null;
  if (clean.startsWith('data:image/')) {
    if (clean.length > ORBIT_MAX_ATTACHMENT_CHARS) return 'Duvar kâğıdı boyut sınırını aşıyor.';
    return /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(clean)
      ? null
      : 'Geçerli bir resim dosyası seçin.';
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return 'Duvar kâğıdı bağlantısı HTTPS kullanmalıdır.';
    if (!parsed.hostname || parsed.username || parsed.password) return 'Geçerli bir duvar kâğıdı bağlantısı girin.';
    return null;
  } catch {
    return 'Geçerli bir HTTPS duvar kâğıdı bağlantısı girin.';
  }
}

export function formatAudioDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatVoiceElapsedDuration(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getContributorTier(reportCount: number): {
  id: 'cosmic' | 'gold' | 'hunter';
  label: string;
  toneClass: string;
  surfaceClass: string;
} {
  if (reportCount >= 5) {
    return {
      id: 'cosmic',
      label: 'Kozmik Avcı',
      toneClass: 'text-fuchsia-300',
      surfaceClass: 'border-fuchsia-500/35 bg-fuchsia-500/10',
    };
  }
  if (reportCount >= 2) {
    return {
      id: 'gold',
      label: 'Altın Avcı',
      toneClass: 'text-amber-300',
      surfaceClass: 'border-amber-500/35 bg-amber-500/10',
    };
  }
  return {
    id: 'hunter',
    label: 'Hata Avcısı',
    toneClass: 'text-emerald-300',
    surfaceClass: 'border-emerald-500/35 bg-emerald-500/10',
  };
}

export function maskEmail(email: string): string {
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return clean || '—';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx);
  const visibleCount = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, visibleCount)}${'•'.repeat(Math.max(3, local.length - visibleCount))}${domain}`;
}

export function maskBirthDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '••••-••-••';
  return `${isoDate.slice(0, 4)}-••-••`;
}

export function normalizeEmojiNameInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function validateEmojiName(name: string): string | null {
  const clean = normalizeEmojiNameInput(name);
  if (clean.length < 2) {
    return 'Emoji adı en az 2 karakter olmalıdır (a-z, 0-9, _).';
  }
  if (!/^[a-z0-9_]{2,24}$/.test(clean)) {
    return 'Emoji adı yalnızca küçük harf, rakam ve alt çizgi içerebilir.';
  }
  return null;
}

export function validateCustomEmojiImage(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return 'Emoji görseli seçilmelidir.';
  if (trimmed.length > 160000) {
    return 'Özel emoji görseli çok büyük (en fazla ~115 KB).';
  }
  if (!trimmed.startsWith('data:image/') && !/^https:\/\/[^\s]+$/i.test(trimmed)) {
    return 'Geçerli bir PNG, WEBP, GIF veya HTTPS görseli seçin.';
  }
  return null;
}

export function validateNickname(nickname: string): string | null {
  const trimmed = nickname.trim();
  if (trimmed.length > 32) {
    return 'Sunucu takma adı en fazla 32 karakter olabilir.';
  }
  return null;
}

export function getRemainingSlowmodeSeconds(
  lastSentAtMs: number | null | undefined,
  slowmodeSeconds: number | undefined,
  bypass = false
): number {
  if (bypass || !slowmodeSeconds || slowmodeSeconds <= 0 || !lastSentAtMs) {
    return 0;
  }
  const elapsedSec = Math.floor((Date.now() - lastSentAtMs) / 1000);
  return Math.max(0, slowmodeSeconds - elapsedSec);
}

export function isInviteUsable(
  invite: {
    expiresAtMs?: number | null;
    maxUses?: number | null;
    usesCount?: number | null;
  },
  nowMs = Date.now()
): { usable: boolean; reason?: string } {
  if (typeof invite.expiresAtMs === 'number' && invite.expiresAtMs > 0 && nowMs > invite.expiresAtMs) {
    return { usable: false, reason: 'Bu davet bağlantısının süresi dolmuş.' };
  }
  if (
    typeof invite.maxUses === 'number' &&
    invite.maxUses > 0 &&
    (invite.usesCount || 0) >= invite.maxUses
  ) {
    return { usable: false, reason: 'Bu davet bağlantısı maksimum kullanım sınırına ulaşmış.' };
  }
  return { usable: true };
}

export function isWithinQuietHours(
  notifications: {
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  },
  now = new Date()
): boolean {
  if (!notifications.quietHoursEnabled) return false;
  const parseMinutes = (hhmm: string | undefined, fallback: number): number => {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  const start = parseMinutes(notifications.quietHoursStart, 23 * 60);
  const end = parseMinutes(notifications.quietHoursEnd, 8 * 60);
  if (start === end) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  if (start < end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

export function resolveActiveCustomStatus(
  input:
    | {
        customStatus?: string;
        customStatusEmoji?: string;
        customStatusExpiresAtMs?: number;
      }
    | null
    | undefined,
  nowMs = Date.now()
): { text: string; emoji: string } | null {
  if (!input) return null;
  const text = (input.customStatus || '').trim();
  const emoji = (input.customStatusEmoji || '').trim();
  if (!text && !emoji) return null;
  if (
    typeof input.customStatusExpiresAtMs === 'number' &&
    input.customStatusExpiresAtMs > 0 &&
    nowMs > input.customStatusExpiresAtMs
  ) {
    return null;
  }
  return { text, emoji };
}

const VALID_DISPLAY_NAME_STYLES = new Set([
  'default',
  'aurora_gradient',
  'classic_serif',
  'cyber_mono',
  'solar_gold',
  'neon_violet',
]);

export function sanitizeDisplayNameStyle(styleId?: string | null): string {
  const clean = (styleId || '').trim();
  return VALID_DISPLAY_NAME_STYLES.has(clean) ? clean : 'default';
}

export function validateReminderNote(note: string): string | null {
  if (note.trim().length > 160) {
    return 'Hatırlatıcı notu en fazla 160 karakter olabilir.';
  }
  return null;
}

export function validateProfileImageDataOrUrl(value: string, maxChars = 180000): string | null {
  const clean = value.trim();
  if (!clean) return null;
  if (clean.length > maxChars) {
    return `Görsel boyutu sınırı aşıyor (en fazla ~${Math.round(maxChars / 1370)} KB).`;
  }
  if (!clean.startsWith('data:image/') && !/^https:\/\/[^\s]+$/i.test(clean)) {
    return 'Görsel yalnızca PNG/JPG/WEBP veri URI veya https:// bağlantısı olabilir.';
  }
  return null;
}

export function normalizeServerTagInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '')
    .slice(0, ORBIT_LIMITS.SERVER_TAG_MAX);
}

export function validateServerTag(tag: string): string | null {
  const clean = normalizeServerTagInput(tag);
  if (!clean) return null;
  if (clean.length < ORBIT_LIMITS.SERVER_TAG_MIN || clean.length > ORBIT_LIMITS.SERVER_TAG_MAX) {
    return `Sunucu etiketi ${ORBIT_LIMITS.SERVER_TAG_MIN} ile ${ORBIT_LIMITS.SERVER_TAG_MAX} karakter arasında olmalıdır.`;
  }
  if (!ORBIT_LIMITS.SERVER_TAG_PATTERN.test(clean)) {
    return 'Sunucu etiketi yalnızca harf ve rakamdan oluşmalıdır.';
  }
  return null;
}

export function buildServerTagFromName(serverName: string, fallback = 'ORBIT'): string {
  const normalized = normalizeServerTagInput(serverName);
  if (normalized.length >= ORBIT_LIMITS.SERVER_TAG_MIN) {
    return normalized;
  }
  const normalizedFallback = normalizeServerTagInput(fallback);
  return normalizedFallback || 'ORBIT';
}

export function insertTextAtSelection(
  text: string,
  snippet: string,
  selectionStart?: number | null,
  selectionEnd?: number | null
): { nextText: string; nextCaret: number } {
  const len = text.length;
  const rawStart = typeof selectionStart === 'number' && !Number.isNaN(selectionStart) ? selectionStart : 0;
  const rawEnd = typeof selectionEnd === 'number' && !Number.isNaN(selectionEnd) ? selectionEnd : rawStart;
  const start = Math.max(0, Math.min(len, rawStart));
  const end = Math.max(start, Math.min(len, rawEnd));
  const nextText = `${text.slice(0, start)}${snippet}${text.slice(end)}`;
  return {
    nextText,
    nextCaret: start + snippet.length,
  };
}

export function extractCaretTriggerToken(
  text: string,
  caretPos: number | null | undefined,
  trigger: '@' | ':'
): { query: string; replaceStart: number; replaceEnd: number } | null {
  const clampedCaret =
    typeof caretPos === 'number' && !Number.isNaN(caretPos)
      ? Math.max(0, Math.min(text.length, caretPos))
      : text.length;
  const beforeCaret = text.slice(0, clampedCaret);
  const pattern =
    trigger === '@'
      ? /(?:^|\s)@([a-zA-Z0-9_çğıöşüÇĞİÖŞÜ.-]{0,24})$/
      : /(?:^|\s):([a-zA-Z0-9_]{1,24})$/;
  const match = beforeCaret.match(pattern);
  if (!match) return null;
  const query = match[1] || '';
  const tokenLength = 1 + query.length;
  return {
    query,
    replaceStart: clampedCaret - tokenLength,
    replaceEnd: clampedCaret,
  };
}


