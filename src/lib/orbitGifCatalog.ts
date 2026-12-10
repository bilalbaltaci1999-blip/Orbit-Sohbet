import { foldTurkishText, getTurkishGifFallbackQuery } from './orbitKlipy';

export type GifCategoryId =
  | 'trending'
  | 'all'
  | 'reaction'
  | 'celebrate'
  | 'gaming'
  | 'space'
  | 'vibe';

export interface OrbitGifPreset {
  id: string;
  url: string;
  title: string;
  subtitle: string;
  category: Exclude<GifCategoryId, 'all' | 'trending'>;
  trending?: boolean;
  tags: string[];
  accentFrom: string;
  accentTo: string;
  motif: 'party' | 'gg' | 'pulse' | 'rocket' | 'radar' | 'coffee' | 'fire' | 'heart' | 'bug' | 'wave';
  emojiLead: string;
  badgeText: string;
}

export const GIF_CATEGORIES: { id: GifCategoryId; label: string }[] = [
  { id: 'trending', label: 'Trend' },
  { id: 'reaction', label: 'Tepki' },
  { id: 'celebrate', label: 'Kutlama' },
  { id: 'gaming', label: 'Oyun' },
  { id: 'space', label: 'Uzay' },
  { id: 'vibe', label: 'Mood' },
  { id: 'all', label: 'Tümü' },
];

export const GIF_CATEGORY_KLIPY_QUERIES: Partial<Record<GifCategoryId, string>> = {
  reaction: 'tepki',
  celebrate: 'kutlama',
  gaming: 'oyun',
  space: 'uzay',
  vibe: 'kahve müzik',
};

export const ORBIT_GIF_CATALOG: OrbitGifPreset[] = [
  {
    id: 'orbit-party',
    url: 'gif://orbit-party',
    title: 'Konfeti Kutlaması',
    subtitle: 'Parti Modu',
    category: 'celebrate',
    trending: true,
    tags: ['kutlama', 'parti', 'konfeti', 'tebrik', 'party', 'celebrate'],
    accentFrom: '#6366F1',
    accentTo: '#EC4899',
    motif: 'party',
    emojiLead: '🎉',
    badgeText: 'KUTLAMA',
  },
  {
    id: 'gg-victory',
    url: 'gif://gg-victory',
    title: 'GG WP Zafer',
    subtitle: 'Maç Bitti',
    category: 'gaming',
    trending: true,
    tags: ['oyun', 'gg', 'zafer', 'kazandık', 'win', 'gaming'],
    accentFrom: '#F59E0B',
    accentTo: '#EF4444',
    motif: 'gg',
    emojiLead: '🏆',
    badgeText: 'GG WP',
  },
  {
    id: 'rocket-launch',
    url: 'gif://rocket-launch',
    title: 'Yörüngeye Fırlatma',
    subtitle: 'Tam Gaz',
    category: 'space',
    trending: true,
    tags: ['roket', 'hız', 'uzay', 'yayın', 'rocket', 'launch'],
    accentFrom: '#3B82F6',
    accentTo: '#06B6D4',
    motif: 'rocket',
    emojiLead: '🚀',
    badgeText: 'LİFT-OFF',
  },
  {
    id: 'hype-fire',
    url: 'gif://hype-fire',
    title: 'Alev Aldı',
    subtitle: 'Efsane An',
    category: 'reaction',
    trending: true,
    tags: ['ateş', 'efsane', 'hype', 'harika', 'fire', 'lit'],
    accentFrom: '#F97316',
    accentTo: '#DC2626',
    motif: 'fire',
    emojiLead: '🔥',
    badgeText: 'EFSANE',
  },
  {
    id: 'orbit-wave',
    url: 'gif://orbit-wave',
    title: 'Selam Yörünge',
    subtitle: 'Hoş Geldin',
    category: 'reaction',
    trending: true,
    tags: ['merhaba', 'selam', 'günaydın', 'hoşgeldin', 'hi', 'wave', 'hello'],
    accentFrom: '#4F46E5',
    accentTo: '#8B5CF6',
    motif: 'wave',
    emojiLead: '👋',
    badgeText: 'SELAM!',
  },
  {
    id: 'cosmic-heart',
    url: 'gif://cosmic-heart',
    title: 'Kalpten Teşekkür',
    subtitle: 'Sevgi & Destek',
    category: 'reaction',
    trending: true,
    tags: ['kalp', 'teşekkür', 'sağol', 'eyvallah', 'sevgi', 'love', 'heart', 'thanks'],
    accentFrom: '#EC4899',
    accentTo: '#F43F5E',
    motif: 'heart',
    emojiLead: '🫶',
    badgeText: 'TEŞEKKÜR',
  },
  {
    id: 'bug-squashed',
    url: 'gif://bug-squashed',
    title: 'Hata Avlandı',
    subtitle: 'Bug Fix',
    category: 'celebrate',
    tags: ['hata', 'bug', 'fix', 'düzeltildi', 'beta'],
    accentFrom: '#10B981',
    accentTo: '#059669',
    motif: 'bug',
    emojiLead: '🐛',
    badgeText: 'FIXED',
  },
  {
    id: 'radar-scan',
    url: 'gif://radar-scan',
    title: 'Sinyal Aranıyor',
    subtitle: 'Beklemede',
    category: 'space',
    tags: ['radar', 'bekle', 'arama', 'uzay', 'sinyal', 'loading'],
    accentFrom: '#0EA5E9',
    accentTo: '#6366F1',
    motif: 'radar',
    emojiLead: '📡',
    badgeText: 'RADAR',
  },
  {
    id: 'chill-coffee',
    url: 'gif://chill-coffee',
    title: 'Kahve Molası',
    subtitle: 'Kısa Ara',
    category: 'vibe',
    tags: ['kahve', 'mola', 'chill', 'dinlenme', 'coffee', 'afk'],
    accentFrom: '#D97706',
    accentTo: '#78350F',
    motif: 'coffee',
    emojiLead: '☕',
    badgeText: 'MOLA',
  },
  {
    id: 'audio-pulse',
    url: 'gif://audio-pulse',
    title: 'Gece Müziği',
    subtitle: 'Ses Dalgası',
    category: 'vibe',
    tags: ['müzik', 'ses', 'lo-fi', 'vibe', 'music', 'beat'],
    accentFrom: '#8B5CF6',
    accentTo: '#06B6D4',
    motif: 'pulse',
    emojiLead: '🎧',
    badgeText: 'VİBE',
  },
  {
    id: 'clutch-play',
    url: 'gif://clutch-play',
    title: 'Son Saniye Clutch',
    subtitle: 'İnanılmaz',
    category: 'gaming',
    tags: ['clutch', 'oyun', 'headshot', 'pro', 'gamer'],
    accentFrom: '#22C55E',
    accentTo: '#14B8A6',
    motif: 'gg',
    emojiLead: '🎯',
    badgeText: 'CLUTCH',
  },
  {
    id: 'galaxy-mind',
    url: 'gif://galaxy-mind',
    title: 'Beyin Yandı',
    subtitle: 'Vay Canına',
    category: 'space',
    tags: ['şaşkın', 'uzay', 'galaksi', 'mindblown', 'wow'],
    accentFrom: '#7C3AED',
    accentTo: '#DB2777',
    motif: 'radar',
    emojiLead: '🤯',
    badgeText: 'MIND BLOWN',
  },
  {
    id: 'bravo-applause',
    url: 'gif://bravo-applause',
    title: 'Büyük Alkış',
    subtitle: 'Harika İş',
    category: 'celebrate',
    tags: ['alkış', 'bravo', 'clap', 'tebrik', 'harika'],
    accentFrom: '#2563EB',
    accentTo: '#7C3AED',
    motif: 'party',
    emojiLead: '👏',
    badgeText: 'BRAVO',
  },
  {
    id: 'ready-up',
    url: 'gif://ready-up',
    title: 'Hazırım',
    subtitle: 'Odaya Gel',
    category: 'gaming',
    tags: ['hazır', 'oyun', 'takım', 'ready', 'squad'],
    accentFrom: '#10B981',
    accentTo: '#3B82F6',
    motif: 'rocket',
    emojiLead: '⚡',
    badgeText: 'HAZIR',
  },
  {
    id: 'good-night',
    url: 'gif://good-night',
    title: 'İyi Geceler',
    subtitle: 'Yarın Görüşürüz',
    category: 'vibe',
    tags: ['gece', 'uyku', 'iyi geceler', 'night', 'sleep'],
    accentFrom: '#312E81',
    accentTo: '#4C1D95',
    motif: 'radar',
    emojiLead: '🌙',
    badgeText: 'İYİ GECELER',
  },
  {
    id: 'orbit-eyes',
    url: 'gif://orbit-eyes',
    title: 'Dikkatle İzliyorum',
    subtitle: 'Gözler Üzerinde',
    category: 'reaction',
    tags: ['bak', 'izle', 'göz', 'şüphe', 'eyes', 'watch'],
    accentFrom: '#0891B2',
    accentTo: '#1D4ED8',
    motif: 'pulse',
    emojiLead: '👀',
    badgeText: 'İZLİYORUM',
  },
  {
    id: 'lol-laugh',
    url: 'gif://lol-laugh',
    title: 'Gülme Krizi',
    subtitle: 'Çok İyiydi',
    category: 'reaction',
    tags: ['komik', 'kahkaha', 'gülmek', 'lol', 'haha'],
    accentFrom: '#EAB308',
    accentTo: '#F97316',
    motif: 'fire',
    emojiLead: '😂',
    badgeText: 'HAHAHA',
  },
  {
    id: 'starlight-crown',
    url: 'gif://starlight-crown',
    title: 'Kral Taç Giyiyor',
    subtitle: 'Efsane Lider',
    category: 'celebrate',
    tags: ['kral', 'taç', 'lider', 'crown', 'mvp'],
    accentFrom: '#F59E0B',
    accentTo: '#A855F7',
    motif: 'party',
    emojiLead: '👑',
    badgeText: 'MVP',
  },
  {
    id: 'deep-space',
    url: 'gif://deep-space',
    title: 'Derin Yörünge',
    subtitle: 'Kozmik Akış',
    category: 'space',
    tags: ['gezegen', 'orbit', 'yörünge', 'space', 'planet'],
    accentFrom: '#4338CA',
    accentTo: '#0EA5E9',
    motif: 'rocket',
    emojiLead: '🪐',
    badgeText: 'ORBIT',
  },
  {
    id: 'typing-fast',
    url: 'gif://typing-fast',
    title: 'Turbo Kodlama',
    subtitle: 'Geliştirici Modu',
    category: 'vibe',
    tags: ['kod', 'yazılım', 'hızlı', 'code', 'dev'],
    accentFrom: '#0F766E',
    accentTo: '#2563EB',
    motif: 'pulse',
    emojiLead: '💻',
    badgeText: 'DEV MODE',
  },
  {
    id: 'level-up',
    url: 'gif://level-up',
    title: 'Seviye Atladın',
    subtitle: '+100 XP',
    category: 'gaming',
    tags: ['seviye', 'level', 'xp', 'oyun', 'upgrade'],
    accentFrom: '#7C3AED',
    accentTo: '#10B981',
    motif: 'gg',
    emojiLead: '⬆️',
    badgeText: 'LEVEL UP',
  },
  {
    id: 'ok-approved',
    url: 'gif://ok-approved',
    title: 'Tam Onay',
    subtitle: 'Sorunsuz',
    category: 'reaction',
    tags: ['onay', 'tamam', 'ok', 'yes', 'evet'],
    accentFrom: '#059669',
    accentTo: '#0EA5E9',
    motif: 'bug',
    emojiLead: '✅',
    badgeText: 'ONAYLI',
  },
  {
    id: 'boom-impact',
    url: 'gif://boom-impact',
    title: 'Büyük Patlama',
    subtitle: 'Süper Hamle',
    category: 'gaming',
    tags: ['boom', 'patlama', 'etki', 'wow'],
    accentFrom: '#EF4444',
    accentTo: '#F59E0B',
    motif: 'fire',
    emojiLead: '💥',
    badgeText: 'BOOM!',
  },
  {
    id: 'squad-sync',
    url: 'gif://squad-sync',
    title: 'Ekip Senkronu',
    subtitle: 'Tam Kadro',
    category: 'celebrate',
    tags: ['ekip', 'takım', 'dostluk', 'squad', 'team'],
    accentFrom: '#6366F1',
    accentTo: '#14B8A6',
    motif: 'wave',
    emojiLead: '🤝',
    badgeText: 'TAKIM',
  },
];

export function isGifProtocolUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('gif://'));
}

export function findGifPresetByUrl(url?: string): OrbitGifPreset | undefined {
  if (!url) return undefined;
  return ORBIT_GIF_CATALOG.find((item) => item.url === url);
}

export function searchOrbitGifs(
  query: string,
  category: GifCategoryId = 'all'
): OrbitGifPreset[] {
  const folded = foldTurkishText(query);
  const fallback = folded ? getTurkishGifFallbackQuery(query) : null;
  const fallbackTerms = fallback ? foldTurkishText(fallback).split(' ').filter(Boolean) : [];

  const pool =
    category === 'all'
      ? ORBIT_GIF_CATALOG
      : category === 'trending'
        ? ORBIT_GIF_CATALOG.filter((item) => item.trending)
        : ORBIT_GIF_CATALOG.filter((item) => item.category === category);

  if (!folded) return pool;

  return pool.filter((item) => {
    const fields = [
      foldTurkishText(item.title),
      foldTurkishText(item.subtitle),
      foldTurkishText(item.badgeText),
      ...item.tags.map((t) => foldTurkishText(t)),
    ];
    if (fields.some((f) => f.includes(folded))) {
      return true;
    }
    if (fallbackTerms.length > 0) {
      return fallbackTerms.some((term) => fields.some((f) => f.includes(term)));
    }
    return false;
  });
}
