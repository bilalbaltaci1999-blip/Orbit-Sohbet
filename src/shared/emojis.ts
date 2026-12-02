export type EmojiCategoryKey = 'all' | 'faces' | 'gestures' | 'hearts' | 'gaming_music' | 'cosmic_nature';

export interface EmojiCatalogItem {
  emoji: string;
  name: string;
  category: Exclude<EmojiCategoryKey, 'all'>;
  keywords: string[];
}

export const EMOJI_CATEGORIES: Array<{ key: EmojiCategoryKey; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'faces', label: 'İfadeler' },
  { key: 'gestures', label: 'Tepki & El' },
  { key: 'hearts', label: 'Kalp & Kutlama' },
  { key: 'gaming_music', label: 'Oyun & Müzik' },
  { key: 'cosmic_nature', label: 'Kozmik & Doğa' },
];

export const EMOJI_CATALOG: EmojiCatalogItem[] = [
  // Faces
  { emoji: '😀', name: 'Mutlu Yüz', category: 'faces', keywords: ['mutlu', 'gülümse', 'happy', 'smile', 'siritma'] },
  { emoji: '😂', name: 'Kahkaha', category: 'faces', keywords: ['gülme', 'kahkaha', 'lol', 'komik', 'laugh', 'haha'] },
  { emoji: '🤣', name: 'Kahkahadan Yıkılma', category: 'faces', keywords: ['rofl', 'kahkaha', 'lol', 'komik', 'gülme'] },
  { emoji: '🥹', name: 'Duygusal Gülümseme', category: 'faces', keywords: ['duygusal', 'tatlı', 'cute', 'aww'] },
  { emoji: '😍', name: 'Aşık Bakış', category: 'faces', keywords: ['aşk', 'kalp', 'love', 'harika', 'beğeni'] },
  { emoji: '🤩', name: 'Yıldız Gözlü', category: 'faces', keywords: ['yıldız', 'hayran', 'star', 'wow', 'efsane'] },
  { emoji: '😎', name: 'Havalı Gözlüklü', category: 'faces', keywords: ['havalı', 'cool', 'gözlük', 'karizma', 'pro'] },
  { emoji: '🥳', name: 'Parti Yüzü', category: 'faces', keywords: ['parti', 'kutlama', 'doğum günü', 'party'] },
  { emoji: '🤔', name: 'Düşünen', category: 'faces', keywords: ['düşün', 'hmm', 'think', 'acaba', 'merak'] },
  { emoji: '😮', name: 'Şaşkın', category: 'faces', keywords: ['şaşkın', 'wow', 'omg', 'vay', 'surprised'] },
  { emoji: '🤯', name: 'Beyin Patlaması', category: 'faces', keywords: ['şok', 'mindblown', 'inanılmaz', 'oha'] },
  { emoji: '😢', name: 'Üzgün', category: 'faces', keywords: ['üzgün', 'ağla', 'sad', 'cry', 'tüh'] },
  { emoji: '😭', name: 'Çok Ağlayan', category: 'faces', keywords: ['ağlama', 'hüngür', 'cry', 'rip', 'üzgün'] },
  { emoji: '😤', name: 'Sinirli Nefes', category: 'faces', keywords: ['kızgın', 'sinirli', 'hırs', 'angry'] },
  { emoji: '😴', name: 'Uykulu', category: 'faces', keywords: ['uyku', 'zzz', 'gece', 'sleep', 'yorgun'] },
  { emoji: '🫡', name: 'Selam Durma', category: 'faces', keywords: ['selam', 'emredersin', 'salute', 'saygı'] },
  { emoji: '🫠', name: 'Eriyen Yüz', category: 'faces', keywords: ['erime', 'sıcak', 'melt', 'utandım'] },
  { emoji: '🤫', name: 'Sessiz Ol', category: 'faces', keywords: ['sus', 'sessiz', 'sır', 'secret', 'shh'] },

  // Gestures & Reactions
  { emoji: '👍', name: 'Beğeni / Tamam', category: 'gestures', keywords: ['tamam', 'beğen', 'evet', 'ok', 'like', 'thumbsup'] },
  { emoji: '👎', name: 'Beğenmeme', category: 'gestures', keywords: ['hayır', 'beğenme', 'dislike', 'nope'] },
  { emoji: '👏', name: 'Alkış', category: 'gestures', keywords: ['alkış', 'bravo', 'tebrik', 'clap', 'helal'] },
  { emoji: '🙌', name: 'Yaşasın', category: 'gestures', keywords: ['yaşasın', 'kutla', 'hooray', 'eller'] },
  { emoji: '🙏', name: 'Teşekkür / Rica', category: 'gestures', keywords: ['teşekkür', 'lütfen', 'dua', 'thanks', 'rica'] },
  { emoji: '🤝', name: 'El Sıkışma', category: 'gestures', keywords: ['anlaşma', 'ortak', 'dost', 'handshake', 'partner'] },
  { emoji: '👋', name: 'El Sallama', category: 'gestures', keywords: ['selam', 'merhaba', 'hoşçakal', 'wave', 'hi'] },
  { emoji: '✌️', name: 'Zafer İşareti', category: 'gestures', keywords: ['zafer', 'barış', 'peace', 'gg', 'iki'] },
  { emoji: '🫶', name: 'El Kalbi', category: 'gestures', keywords: ['kalp', 'sevgi', 'teşekkür', 'heart'] },
  { emoji: '💪', name: 'Güçlü Kol', category: 'gestures', keywords: ['güç', 'destek', 'strong', 'kas', 'başarı'] },
  { emoji: '👀', name: 'Dikkatli Gözler', category: 'gestures', keywords: ['bak', 'göz', 'izle', 'eyes', 'merak'] },
  { emoji: '✅', name: 'Onay İşareti', category: 'gestures', keywords: ['onay', 'doğru', 'tamam', 'check', 'ok'] },
  { emoji: '❌', name: 'Çarpı / İptal', category: 'gestures', keywords: ['iptal', 'yanlış', 'hata', 'hayır', 'cross'] },
  { emoji: '💯', name: 'Yüzde Yüz', category: 'gestures', keywords: ['yüz', 'tam', 'kesinlikle', '100', 'mükemmel'] },

  // Hearts & Celebration
  { emoji: '❤️', name: 'Kırmızı Kalp', category: 'hearts', keywords: ['kalp', 'sevgi', 'aşk', 'love', 'heart', 'kırmızı'] },
  { emoji: '💜', name: 'Mor Kalp', category: 'hearts', keywords: ['mor', 'kalp', 'orbit', 'nova', 'purple', 'heart'] },
  { emoji: '🩵', name: 'Buz Mavisi Kalp', category: 'hearts', keywords: ['mavi', 'kalp', 'cyan', 'heart'] },
  { emoji: '🖤', name: 'Siyah Kalp', category: 'hearts', keywords: ['siyah', 'kalp', 'dark', 'heart'] },
  { emoji: '💖', name: 'Parlayan Kalp', category: 'hearts', keywords: ['parlak', 'kalp', 'sparkle', 'love'] },
  { emoji: '🎉', name: 'Konfeti', category: 'hearts', keywords: ['parti', 'kutlama', 'tebrik', 'konfeti', 'party'] },
  { emoji: '🎊', name: 'Kutlama Topu', category: 'hearts', keywords: ['kutlama', 'parti', 'festival', 'celebrate'] },
  { emoji: '🎁', name: 'Hediye', category: 'hearts', keywords: ['hediye', 'sürpriz', 'gift', 'paket'] },
  { emoji: '🎂', name: 'Doğum Günü Pastası', category: 'hearts', keywords: ['pasta', 'doğum günü', 'kutlama', 'cake'] },
  { emoji: '🥂', name: 'Şerefe', category: 'hearts', keywords: ['kutlama', 'şerefe', 'toast', 'cheers'] },
  { emoji: '💐', name: 'Çiçek Buketi', category: 'hearts', keywords: ['çiçek', 'gül', 'tebrik', 'flower'] },
  { emoji: '🌹', name: 'Gül', category: 'hearts', keywords: ['gül', 'çiçek', 'rose', 'sevgi'] },

  // Gaming & Music
  { emoji: '🎮', name: 'Oyun Kolu', category: 'gaming_music', keywords: ['oyun', 'game', 'gaming', 'konsol', 'oyna'] },
  { emoji: '🕹️', name: 'Arcade Joystick', category: 'gaming_music', keywords: ['arcade', 'oyun', 'retro', 'game'] },
  { emoji: '🏆', name: 'Şampiyon Kupası', category: 'gaming_music', keywords: ['kupa', 'şampiyon', 'kazanan', 'trophy', 'win'] },
  { emoji: '🥇', name: 'Altın Madalya', category: 'gaming_music', keywords: ['birinci', 'altın', 'madalya', 'gold', 'win'] },
  { emoji: '🎯', name: 'Tam İsabet', category: 'gaming_music', keywords: ['hedef', 'isabet', 'odak', 'target'] },
  { emoji: '🎲', name: 'Zar', category: 'gaming_music', keywords: ['zar', 'şans', 'oyun', 'dice'] },
  { emoji: '⚔️', name: 'Çapraz Kılıç', category: 'gaming_music', keywords: ['savaş', 'düello', 'oyun', 'pvp', 'sword'] },
  { emoji: '🛡️', name: 'Koruma Kalkanı', category: 'gaming_music', keywords: ['kalkan', 'koruyucu', 'güvenlik', 'shield'] },
  { emoji: '🎵', name: 'Müzik Notası', category: 'gaming_music', keywords: ['müzik', 'şarkı', 'nota', 'music', 'spotify'] },
  { emoji: '🎶', name: 'Notalar', category: 'gaming_music', keywords: ['müzik', 'ritim', 'melodi', 'şarkı', 'youtube'] },
  { emoji: '🎧', name: 'Kulaklık', category: 'gaming_music', keywords: ['kulaklık', 'dinle', 'müzik', 'ses', 'headphones'] },
  { emoji: '🎤', name: 'Sahne Mikrofonu', category: 'gaming_music', keywords: ['mikrofon', 'sahne', 'ses', 'karaoke', 'mic'] },
  { emoji: '📻', name: 'Radyo / Yayın', category: 'gaming_music', keywords: ['radyo', 'yayın', 'müzik', 'stream'] },
  { emoji: '🎬', name: 'Kayıt / Yayın', category: 'gaming_music', keywords: ['yayın', 'video', 'film', 'stream', 'klip'] },

  // Cosmic & Nature
  { emoji: '🚀', name: 'Roket', category: 'cosmic_nature', keywords: ['roket', 'uzay', 'fırlat', 'rocket', 'boost'] },
  { emoji: '🪐', name: 'Satürn / Yörünge', category: 'cosmic_nature', keywords: ['yörünge', 'orbit', 'gezegen', 'uzay', 'nova'] },
  { emoji: '✨', name: 'Parıltılar', category: 'cosmic_nature', keywords: ['yıldız', 'parıltı', 'sihir', 'sparkles', 'nova'] },
  { emoji: '🌌', name: 'Samanyolu Galaksisi', category: 'cosmic_nature', keywords: ['galaksi', 'uzay', 'nebula', 'gece'] },
  { emoji: '🌟', name: 'Parlayan Yıldız', category: 'cosmic_nature', keywords: ['yıldız', 'star', 'parlak', 'favori'] },
  { emoji: '💫', name: 'Kayan Yıldız', category: 'cosmic_nature', keywords: ['kayan yıldız', 'yörünge', 'dizzy', 'nova'] },
  { emoji: '🔥', name: 'Ateş', category: 'cosmic_nature', keywords: ['ateş', 'alev', 'seri', 'fire', 'hype', 'efsane'] },
  { emoji: '⚡', name: 'Şimşek', category: 'cosmic_nature', keywords: ['şimşek', 'hız', 'enerji', 'bolt', 'flash'] },
  { emoji: '💎', name: 'Elmas', category: 'cosmic_nature', keywords: ['elmas', 'nova', 'değerli', 'diamond', 'nadir'] },
  { emoji: '👑', name: 'Kraliyet Tacı', category: 'cosmic_nature', keywords: ['taç', 'kral', 'kurucu', 'crown', 'lider'] },
  { emoji: '🌙', name: 'Hilal Ay', category: 'cosmic_nature', keywords: ['ay', 'gece', 'moon', 'uyku'] },
  { emoji: '☀️', name: 'Güneş', category: 'cosmic_nature', keywords: ['güneş', 'sabah', 'günaydın', 'sun'] },
  { emoji: '🌈', name: 'Gökkuşağı', category: 'cosmic_nature', keywords: ['gökkuşağı', 'renkli', 'rainbow'] },
  { emoji: '☕', name: 'Sıcak Kahve', category: 'cosmic_nature', keywords: ['kahve', 'çay', 'mola', 'coffee', 'sabah'] },
  { emoji: '🍕', name: 'Pizza', category: 'cosmic_nature', keywords: ['pizza', 'yemek', 'açım', 'parti'] },
  { emoji: '🐱', name: 'Kedi', category: 'cosmic_nature', keywords: ['kedi', 'miyav', 'cat', 'tatlı'] },
  { emoji: '🐶', name: 'Köpek', category: 'cosmic_nature', keywords: ['köpek', 'hav', 'dog', 'dost'] },
  { emoji: '🦊', name: 'Tilki', category: 'cosmic_nature', keywords: ['tilki', 'fox', 'kurnaz'] },
];

export function searchEmojis(query: string, category: EmojiCategoryKey = 'all'): EmojiCatalogItem[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  return EMOJI_CATALOG.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.emoji === q ||
      item.name.toLocaleLowerCase('tr-TR').includes(q) ||
      item.keywords.some((kw) => kw.toLocaleLowerCase('tr-TR').includes(q))
    );
  });
}
