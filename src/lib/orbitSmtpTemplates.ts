export interface SmtpEnvSnapshot {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

export interface SmtpStatusResult {
  configured: boolean;
  missingKeys: string[];
  fromName: string;
  port: number | null;
  secure: boolean;
}

export function cleanEnvString(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseSmtpConfigFromEnv(env: Record<string, string | undefined>): {
  snapshot: SmtpEnvSnapshot;
  status: SmtpStatusResult;
} {
  const host = cleanEnvString(env.SMTP_HOST);
  const rawPort = cleanEnvString(env.SMTP_PORT);
  const parsedPort = rawPort ? Number(rawPort) : 587;
  const port =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 587;
  const rawSecure = cleanEnvString(env.SMTP_SECURE).toLowerCase();
  const secure = rawSecure === 'true' || rawSecure === '1' || port === 465;
  const user = cleanEnvString(env.SMTP_USER);
  const pass = cleanEnvString(env.SMTP_PASS);
  const fromEmail =
    cleanEnvString(env.SMTP_FROM_EMAIL) ||
    cleanEnvString(env.SMTP_FROM) ||
    cleanEnvString(env.EMAIL_FROM) ||
    user;
  const fromName = cleanEnvString(env.SMTP_FROM_NAME) || 'Orbit';

  const missingKeys: string[] = [];
  if (!host) missingKeys.push('SMTP_HOST');
  if (!user) missingKeys.push('SMTP_USER');
  if (!pass) missingKeys.push('SMTP_PASS');

  const configured = missingKeys.length === 0 && Boolean(fromEmail);

  return {
    snapshot: {
      host,
      port,
      secure,
      user,
      pass,
      fromEmail,
      fromName,
    },
    status: {
      configured,
      missingKeys,
      fromName,
      port: host ? port : null,
      secure,
    },
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripHeaderControls(raw: string, maxLength = 80): string {
  return raw.replace(/[\r\n\0]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function validateSmtpRecipientEmail(raw: string): string | null {
  if (!raw || typeof raw !== 'string') {
    return 'Geçerli bir alıcı e-posta adresi girin.';
  }
  if (/[\r\n,;<>]/.test(raw)) {
    return 'E-posta adresinde geçersiz karakter bulunuyor.';
  }
  const clean = raw.trim();
  if (clean.length < 5 || clean.length > 120) {
    return 'E-posta adresi uzunluğu geçersiz.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return 'Geçerli bir e-posta adresi formatı girin.';
  }
  return null;
}

export function validateInviteCodeForEmail(raw: string): string | null {
  if (!raw || typeof raw !== 'string') {
    return 'Davet kodu zorunludur.';
  }
  const clean = raw.trim();
  if (!/^[A-Za-z0-9_-]{3,24}$/.test(clean)) {
    return 'Geçersiz davet kodu formatı.';
  }
  return null;
}

export function validateSixDigitVerificationCode(raw: string): string | null {
  if (!raw || typeof raw !== 'string') {
    return 'Lütfen 6 haneli doğrulama kodunu girin.';
  }
  const clean = raw.trim();
  if (!/^\d{6}$/.test(clean)) {
    return 'Doğrulama kodu 6 rakamdan oluşmalıdır.';
  }
  return null;
}

function renderOrbitEmailShell(params: {
  eyebrow: string;
  accentColor: string;
  title: string;
  bodyHtml: string;
  footerNote: string;
}): string {
  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0b0d13;color:#eef1f6;padding:32px 16px;">
      <div style="max-width:520px;margin:0 auto;background:#151923;border:1px solid #262c3d;border-radius:18px;overflow:hidden;">
        <div style="padding:20px 28px;border-bottom:1px solid #222737;background:#12151e;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr>
              <td style="vertical-align:middle;">
                <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:#f97316;text-align:center;line-height:30px;font-size:16px;vertical-align:middle;margin-right:10px;">🦊</span>
                <span style="font-size:15px;font-weight:800;letter-spacing:-0.01em;color:#ffffff;vertical-align:middle;">Orbit</span>
              </td>
              <td style="text-align:right;vertical-align:middle;">
                <span style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${params.accentColor};">${escapeHtml(params.eyebrow)}</span>
              </td>
            </tr>
          </table>
        </div>
        <div style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#ffffff;">${params.title}</h1>
          ${params.bodyHtml}
          <div style="margin-top:22px;padding-top:16px;border-top:1px solid #232838;font-size:12px;line-height:1.55;color:#8e97ad;">
            ${params.footerNote}
          </div>
        </div>
      </div>
    </div>
  `.trim();
}

export function buildEmailVerificationCodeContent(input: {
  code: string;
  recipientEmail: string;
  displayName?: string;
}): { subject: string; text: string; html: string } {
  const cleanCode = stripHeaderControls(input.code, 12);
  const safeName =
    stripHeaderControls(input.displayName || 'Orbit Üyesi', 40) || 'Orbit Üyesi';
  const safeEmail = stripHeaderControls(input.recipientEmail, 120);

  const htmlCode = escapeHtml(cleanCode);
  const htmlName = escapeHtml(safeName);
  const htmlEmail = escapeHtml(safeEmail);

  const subject = `Orbit Doğrulama Kodun: ${cleanCode}`;
  const text = [
    `Merhaba ${safeName},`,
    '',
    `Orbit hesabını (${safeEmail}) doğrulamak için 6 haneli kodun:`,
    '',
    `${cleanCode}`,
    '',
    'Bu kod 10 dakika boyunca geçerlidir ve tek kullanımlıktır.',
    'Bu isteği sen yapmadıysan bu e-postayı güvenle görmezden gelebilirsin.',
    '',
    'Orbit Ekibi',
  ].join('\n');

  const html = renderOrbitEmailShell({
    eyebrow: 'E-posta Doğrulama',
    accentColor: '#fb923c',
    title: `Merhaba ${htmlName}, doğrulama kodun hazır`,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        <strong>${htmlEmail}</strong> adresini doğrulamak ve yörüngeye katılmak için aşağıdaki 6 haneli kodu Orbit ekranına gir.
      </p>
      <div style="padding:18px 20px;border-radius:14px;background:#0e1118;border:1px solid #2d3448;text-align:center;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;margin-bottom:6px;">
          6 Haneli Doğrulama Kodu
        </div>
        <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#ffffff;">
          ${htmlCode}
        </div>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#94a3b8;">
        Bu kod <strong>10 dakika</strong> içinde geçerliliğini yitirir ve yalnızca bir kez kullanılabilir.
      </p>
    `,
    footerNote:
      'Orbit hesabınla ilgili bu işlemi sen başlatmadıysan kodu kimseyle paylaşma ve bu iletiyi silebilirsin.',
  });

  return { subject, text, html };
}

export function buildWelcomeEmailContent(input: {
  displayName: string;
  username: string;
}): { subject: string; text: string; html: string } {
  const safeName = stripHeaderControls(input.displayName || 'Orbit Üyesi', 40) || 'Orbit Üyesi';
  const safeUser = stripHeaderControls(input.username || 'uye', 24).replace(/^@/, '') || 'uye';

  const htmlName = escapeHtml(safeName);
  const htmlUser = escapeHtml(safeUser);

  const subject = 'Orbit Beta’ya Hoş Geldin';
  const text = [
    `Merhaba ${safeName} (@${safeUser}),`,
    '',
    'Orbit Beta profilin başarıyla oluşturuldu. Topluluk sunucularına, metin ve sesli kanallara hemen katılabilirsin.',
    '',
    'Orbit Ekibi',
  ].join('\n');

  const html = renderOrbitEmailShell({
    eyebrow: 'Hoş Geldin',
    accentColor: '#818cf8',
    title: `Yörüngeye hoş geldin, ${htmlName}`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        <strong>@${htmlUser}</strong> kimliğin hazır. Sunucular kurabilir, arkadaşlarını davet edebilir ve sesli odalarda topluluklarla buluşabilirsin.
      </p>
      <div style="padding:14px 16px;border-radius:12px;background:#0e1118;border:1px solid #262b38;font-size:13px;color:#cbd5e1;">
        İlk topluluğunu kurmak veya mevcut sunucuları keşfetmek için uygulamaya dönmen yeterli.
      </div>
    `,
    footerNote:
      'Bu e-posta Orbit hesabını doğrulayan kayıt sonrası karşılama bilgilendirmesi olarak gönderildi.',
  });

  return { subject, text, html };
}

export function buildSmtpTestEmailContent(input: {
  recipientEmail: string;
}): { subject: string; text: string; html: string } {
  const safeEmail = escapeHtml(stripHeaderControls(input.recipientEmail, 120));
  const subject = 'Orbit SMTP Bağlantı Testi Başarılı';
  const text = [
    'Orbit SMTP Testi',
    '',
    `Bu mesaj ${input.recipientEmail} adresine Orbit SMTP yapılandırmasını doğrulamak için gönderildi.`,
  ].join('\n');

  const html = renderOrbitEmailShell({
    eyebrow: 'SMTP Doğrulama',
    accentColor: '#34d399',
    title: 'Orbit E-posta Servisi Aktif',
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Merhaba, <strong>${safeEmail}</strong> adresine gönderilen bu test iletisi SMTP yapılandırmasının ve Orbit e-posta şablonlarının sorunsuz çalıştığını doğrular.
      </p>
    `,
    footerNote: 'Bu test mesajı Orbit Hesap Ayarları üzerinden tetiklendi.',
  });

  return { subject, text, html };
}

export function buildServerInviteEmailContent(input: {
  serverName: string;
  inviteCode: string;
  inviterName: string;
}): { subject: string; text: string; html: string } {
  const cleanServer = stripHeaderControls(input.serverName, 64) || 'Orbit Sunucusu';
  const cleanCode = stripHeaderControls(input.inviteCode, 24);
  const cleanInviter = stripHeaderControls(input.inviterName, 40) || 'Bir Orbit üyesi';
  const inviteUrl = `https://orbitsohbet.com/davet/${cleanCode}`;

  const htmlServer = escapeHtml(cleanServer);
  const htmlCode = escapeHtml(cleanCode);
  const htmlInviter = escapeHtml(cleanInviter);
  const htmlUrl = escapeHtml(inviteUrl);

  const subject = `${cleanInviter} seni "${cleanServer}" Orbit sunucusuna davet etti`;
  const text = [
    `${cleanInviter} seni Orbit üzerindeki "${cleanServer}" topluluğuna davet etti.`,
    '',
    `Davet Kodu: ${cleanCode}`,
    `Davet Bağlantısı: ${inviteUrl}`,
  ].join('\n');

  const html = renderOrbitEmailShell({
    eyebrow: 'Sunucu Daveti',
    accentColor: '#818cf8',
    title: htmlServer,
    bodyHtml: `
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        <strong>${htmlInviter}</strong> seni Orbit üzerindeki <strong>${htmlServer}</strong> topluluğuna davet etti.
      </p>
      <div style="padding:14px 16px;border-radius:12px;background:#0e1118;border:1px solid #262b38;margin-bottom:14px;">
        <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;">Davet Kodu</div>
        <div style="font-family:monospace;font-size:18px;font-weight:700;color:#818cf8;margin-top:4px;">${htmlCode}</div>
      </div>
      <p style="margin:0;font-size:12px;color:#94a3b8;">Bağlantı: ${htmlUrl}</p>
    `,
    footerNote: 'Sunucuya katılmak için Orbit içinde "Topluluğa Katıl" menüsüne davet kodunu girebilirsin.',
  });

  return { subject, text, html };
}

export function buildPasswordResetNoticeContent(input: {
  displayName: string;
}): { subject: string; text: string; html: string } {
  const safeName = stripHeaderControls(input.displayName || 'Orbit Üyesi', 40) || 'Orbit Üyesi';
  const htmlName = escapeHtml(safeName);
  const subject = 'Orbit Hesap Güvenliği Bilgilendirmesi';
  const text = [
    `Merhaba ${safeName},`,
    '',
    'Orbit hesabın için güvenlik ayarlarında güncelleme yapıldı. Bu işlemi sen yapmadıysan hemen şifreni yenile.',
  ].join('\n');

  const html = renderOrbitEmailShell({
    eyebrow: 'Hesap Güvenliği',
    accentColor: '#38bdf8',
    title: `Hesap bilgilendirmesi, ${htmlName}`,
    bodyHtml: `
      <p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Orbit hesabında güvenlik veya doğrulama işlemi tamamlandı. Bu işlemi sen gerçekleştirmediysen hesap ayarlarından şifreni hemen değiştirmeni öneririz.
      </p>
    `,
    footerNote: 'Orbit Güvenlik Ekibi tarafından otomatik bilgilendirme amacıyla gönderildi.',
  });

  return { subject, text, html };
}
