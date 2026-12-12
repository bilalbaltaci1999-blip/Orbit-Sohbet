import type { OrbitAvatarId, OrbitServer } from './orbitTypes';

export const ORBIT_BOT_UID = 'orbit-bot';
export const ORBIT_BOT_USERNAME = 'orbit_bot';
export const ORBIT_BOT_NAME = 'Orbit Bot';
export const ORBIT_BOT_AVATAR_ID: OrbitAvatarId = 'acoustics';

export interface OrbitBotCommandDef {
  name: string;
  usage: string;
  description: string;
  adminOnly?: boolean;
}

export const ORBIT_BOT_COMMANDS: OrbitBotCommandDef[] = [
  {
    name: 'yardim',
    usage: '/yardim',
    description: 'Tüm Orbit Bot komutlarını ve kısayolları listeler.',
  },
  {
    name: 'kurallar',
    usage: '/kurallar',
    description: 'Orbit topluluk kurallarını ve güvenlik ilkelerini paylaşır.',
  },
  {
    name: 'durum',
    usage: '/durum',
    description: 'Aktif sunucu, üye, takviye ve ses kanalı özetini gösterir.',
  },
  {
    name: 'davet',
    usage: '/davet',
    description: 'Bu sunucu için resmi davet bağlantısını ve kodunu paylaşır.',
  },
  {
    name: 'anket',
    usage: '/anket <soru> | <seçenek1> | <seçenek2>',
    description: 'Kanal içinde tepkili hızlı topluluk oylaması başlatır.',
  },
  {
    name: 'zar',
    usage: '/zar [üst sınır]',
    description: 'Varsayılan 1–6 (veya belirttiğin aralıkta) rastgele zar atar.',
  },
  {
    name: 'duyuru',
    usage: '/duyuru <mesaj>',
    description: 'Yetkililer için biçimlendirilmiş resmi Orbit duyurusu yayınlar.',
    adminOnly: true,
  },
];

export interface ParsedOrbitBotCommand {
  command: string;
  argsRaw: string;
}

export function parseOrbitBotCommand(rawText: string): ParsedOrbitBotCommand | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^\/([a-zçğıöşüA-ZÇĞİÖŞÜ0-9_-]+)(?:\s+([\s\S]*))?$/);
  if (!match) return null;
  const rawCmd = match[1]
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
  return {
    command: rawCmd,
    argsRaw: (match[2] || '').trim(),
  };
}

export function isKnownOrbitBotCommand(command: string): boolean {
  return ORBIT_BOT_COMMANDS.some((c) => c.name === command);
}

export interface ExecuteOrbitBotInput {
  rawText: string;
  callerDisplayName: string;
  callerUsername: string;
  canManageMessages: boolean;
  server?: OrbitServer | null;
  channelName?: string;
  activeVoiceUsersCount?: number;
  rollFn?: () => number;
}

export interface ExecuteOrbitBotResult {
  matched: boolean;
  handled: boolean;
  error?: string;
  replyContent?: string;
  initialReactions?: Record<string, number>;
  isAdminNotice?: boolean;
}

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

export function executeOrbitBotCommand(input: ExecuteOrbitBotInput): ExecuteOrbitBotResult {
  const parsed = parseOrbitBotCommand(input.rawText);
  if (!parsed) {
    return { matched: false, handled: false };
  }
  if (!isKnownOrbitBotCommand(parsed.command)) {
    return { matched: false, handled: false };
  }

  const serverName = input.server?.name || 'Orbit Sunucusu';
  const inviteCode = input.server?.inviteCode || 'ORBITRESMI';
  const memberCount = input.server?.memberCount ?? 1;
  const onlineCount = input.server?.onlineCount ?? 1;
  const boostLevel = input.server?.boostLevel ?? 0;

  switch (parsed.command) {
    case 'yardim': {
      const lines = ORBIT_BOT_COMMANDS.map(
        (cmd) =>
          `• \`${cmd.usage}\` — ${cmd.description}${cmd.adminOnly ? ' *(Yönetici)*' : ''}`
      );
      return {
        matched: true,
        handled: true,
        replyContent: [
          `**Orbit Bot · Komut Rehberi**`,
          `Aşağıdaki komutları sohbet çubuğuna yazarak hemen kullanabilirsin:`,
          ...lines,
        ].join('\n'),
      };
    }

    case 'kurallar': {
      return {
        matched: true,
        handled: true,
        replyContent: [
          `**${serverName} · Topluluk Kuralları**`,
          `1. Tüm üyelere saygılı davran; hakaret, taciz ve ayrımcılığa izin verilmez.`,
          `2. Spam, flood, izinsiz reklam ve şüpheli davet bağlantıları paylaşma.`,
          `3. Kanalları amacına uygun kullan; spoiler içerikleri \`Spoiler\` etiketiyle işaretle.`,
          `4. Sesli sohbetlerde ve sahnelerde diğer katılımcıların konuşma alanına özen göster.`,
        ].join('\n'),
      };
    }

    case 'durum': {
      const voicePart =
        typeof input.activeVoiceUsersCount === 'number'
          ? ` · Sesli odalarda: **${input.activeVoiceUsersCount}** kişi`
          : '';
      const verifiedText = input.server?.isVerified ? 'Onaylı Resmi Sunucu' : 'Standart Sunucu';
      return {
        matched: true,
        handled: true,
        replyContent: [
          `**Orbit Bot · Sunucu Özeti**`,
          `• **Sunucu:** ${serverName} (${verifiedText})`,
          `• **Üyeler:** ${memberCount.toLocaleString('tr-TR')} toplam · ${onlineCount.toLocaleString('tr-TR')} çevrim içi${voicePart}`,
          `• **Takviye Seviyesi:** Seviye ${boostLevel}${input.channelName ? ` · Aktif Kanal: #${input.channelName}` : ''}`,
        ].join('\n'),
      };
    }

    case 'davet': {
      return {
        matched: true,
        handled: true,
        replyContent: [
          `**${serverName} · Resmi Davet Bağlantısı**`,
          `Arkadaşlarını davet etmek için bu kodu veya bağlantıyı paylaş:`,
          `• Kod: \`${inviteCode}\``,
          `• Bağlantı: https://orbitsohbet.com/davet/${inviteCode}`,
        ].join('\n'),
      };
    }

    case 'anket': {
      if (!parsed.argsRaw) {
        return {
          matched: true,
          handled: false,
          error: 'Kullanım: /anket Soru | Seçenek 1 | Seçenek 2',
        };
      }
      const parts = parsed.argsRaw
        .split('|')
        .map((p) => p.trim())
        .filter(Boolean);
      const question = parts[0]?.slice(0, 220) || parsed.argsRaw.slice(0, 220);
      const options = parts.slice(1, 6);

      if (options.length === 0) {
        return {
          matched: true,
          handled: true,
          initialReactions: { '👍': 0, '👎': 0 },
          replyContent: [
            `**Topluluk Anketi** · *@${input.callerUsername} başlattı*`,
            `> **${question}**`,
            `Oy vermek için aşağıdaki 👍 veya 👎 tepkilerinden birine dokun.`,
          ].join('\n'),
        };
      }

      const reactions: Record<string, number> = {};
      const optionLines = options.map((opt, idx) => {
        const emoji = NUMBER_EMOJIS[idx] || '🔹';
        reactions[emoji] = 0;
        return `${emoji} ${opt}`;
      });

      return {
        matched: true,
        handled: true,
        initialReactions: reactions,
        replyContent: [
          `**Topluluk Anketi** · *@${input.callerUsername} başlattı*`,
          `> **${question}**`,
          ...optionLines,
        ].join('\n'),
      };
    }

    case 'zar': {
      const parsedSides = parsed.argsRaw ? Number.parseInt(parsed.argsRaw, 10) : 6;
      const sides =
        Number.isFinite(parsedSides) && parsedSides >= 2 && parsedSides <= 1000
          ? parsedSides
          : 6;
      const rand = input.rollFn ? input.rollFn() : Math.random();
      const clampedRand = Math.max(0, Math.min(0.999999999, rand));
      const result = Math.floor(clampedRand * sides) + 1;
      return {
        matched: true,
        handled: true,
        replyContent: `🎲 **${input.callerDisplayName}** (1–${sides}) zar attı: **${result}**`,
      };
    }

    case 'duyuru': {
      if (!input.canManageMessages) {
        return {
          matched: true,
          handled: false,
          error: '/duyuru komutu yalnızca yönetici ve moderatörler tarafından kullanılabilir.',
        };
      }
      if (!parsed.argsRaw) {
        return {
          matched: true,
          handled: false,
          error: 'Kullanım: /duyuru Paylaşılacak resmi duyuru metni',
        };
      }
      return {
        matched: true,
        handled: true,
        isAdminNotice: true,
        initialReactions: { '📢': 1 },
        replyContent: [
          `**Resmi Orbit Duyurusu** · *Yayınlayan: ${input.callerDisplayName}*`,
          parsed.argsRaw.slice(0, 1600),
        ].join('\n'),
      };
    }

    default:
      return { matched: false, handled: false };
  }
}
