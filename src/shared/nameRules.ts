export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 40;

export const USERNAME_ALLOWED_REGEX = /^[a-zA-Z0-9_.]+$/;

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'system',
  'orbit',
  'everyone',
  'here',
  'moderator',
  'mod',
  'staff',
  'support',
  'kurucu',
  'root',
  'null',
  'undefined',
]);

export interface UsernameRuleCheck {
  normalized: string;
  lengthOk: boolean;
  charsOk: boolean;
  dotsOk: boolean;
  notReserved: boolean;
  valid: boolean;
  error: string | null;
}

export interface DisplayNameRuleCheck {
  normalized: string;
  lengthOk: boolean;
  hasContentChar: boolean;
  noControlChars: boolean;
  valid: boolean;
  error: string | null;
}

export function evaluateUsernameRules(
  raw: string,
  options?: { allowExistingNormalized?: string | null }
): UsernameRuleCheck {
  const normalized = raw.trim();
  const lengthOk = normalized.length >= USERNAME_MIN_LENGTH && normalized.length <= USERNAME_MAX_LENGTH;
  const charsOk = normalized.length > 0 && USERNAME_ALLOWED_REGEX.test(normalized);
  const dotsOk =
    normalized.length > 0 &&
    !normalized.startsWith('.') &&
    !normalized.endsWith('.') &&
    !normalized.includes('..');
  const isUnchangedExisting =
    Boolean(options?.allowExistingNormalized) &&
    normalized.toLowerCase() === options!.allowExistingNormalized!.trim().toLowerCase();
  const notReserved = isUnchangedExisting || !RESERVED_USERNAMES.has(normalized.toLowerCase());

  let error: string | null = null;
  if (!normalized) {
    error = 'Kullanıcı adı boş bırakılamaz.';
  } else if (normalized.length < USERNAME_MIN_LENGTH) {
    error = `Kullanıcı adı en az ${USERNAME_MIN_LENGTH} karakter olmalıdır.`;
  } else if (normalized.length > USERNAME_MAX_LENGTH) {
    error = `Kullanıcı adı en fazla ${USERNAME_MAX_LENGTH} karakter olmalıdır.`;
  } else if (!charsOk) {
    error = 'Lütfen yalnızca sayı, harf, alt çizgi _ veya . kullan.';
  } else if (!dotsOk) {
    error = 'Nokta (.) başta, sonda veya arka arkaya (..) kullanılamaz.';
  } else if (!notReserved) {
    error = 'Bu kullanıcı adı sistem tarafından ayrılmıştır.';
  }

  return {
    normalized,
    lengthOk,
    charsOk,
    dotsOk,
    notReserved,
    valid: lengthOk && charsOk && dotsOk && notReserved,
    error,
  };
}

export function evaluateDisplayNameRules(raw: string): DisplayNameRuleCheck {
  const normalized = raw.trim();
  const lengthOk = normalized.length >= DISPLAY_NAME_MIN_LENGTH && normalized.length <= DISPLAY_NAME_MAX_LENGTH;
  const hasContentChar = /[\p{L}\p{N}]/u.test(normalized);
  const noControlChars = !/[\r\n\t\u0000-\u001F\u007F]/.test(normalized);

  let error: string | null = null;
  if (!normalized) {
    error = 'Görünen ad boş bırakılamaz.';
  } else if (normalized.length < DISPLAY_NAME_MIN_LENGTH) {
    error = `Görünen ad en az ${DISPLAY_NAME_MIN_LENGTH} karakter olmalıdır.`;
  } else if (normalized.length > DISPLAY_NAME_MAX_LENGTH) {
    error = `Görünen ad en fazla ${DISPLAY_NAME_MAX_LENGTH} karakter olmalıdır.`;
  } else if (!noControlChars) {
    error = 'Görünen ad satır sonu veya kontrol karakteri içeremez.';
  } else if (!hasContentChar) {
    error = 'Görünen ad en az bir harf veya rakam içermelidir.';
  }

  return {
    normalized,
    lengthOk,
    hasContentChar,
    noControlChars,
    valid: lengthOk && hasContentChar && noControlChars,
    error,
  };
}
