export type EmojiCategoryId = 'all' | 'recent' | 'faces' | 'gestures' | 'cosmic' | 'objects';

export interface OrbitEmojiEntry {
  emoji: string;
  name: string;
  tags: string[];
  category: Exclude<EmojiCategoryId, 'all' | 'recent'>;
}

export const EMOJI_CATEGORIES: { id: EmojiCategoryId; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'faces', label: 'İfadeler' },
  { id: 'gestures', label: 'Eller' },
  { id: 'cosmic', label: 'Uzay & Oyun' },
  { id: 'objects', label: 'Semboller' },
];

export const ORBIT_EMOJI_CATALOG: OrbitEmojiEntry[] = [
  // Faces
  { emoji: '😀', name: 'Sırıtma', tags: ['mutlu', 'gülümseme', 'smile', 'happy'], category: 'faces' },
  { emoji: '😄', name: 'Neşeli Gülüş', tags: ['gülmek', 'sevinç', 'grin', 'laugh'], category: 'faces' },
  { emoji: '😁', name: 'Geniş Gülümseme', tags: ['diş', 'mutlu', 'beam'], category: 'faces' },
  { emoji: '😂', name: 'Sevinç Gözyaşı', tags: ['kahkaha', 'komik', 'lol', 'joy'], category: 'faces' },
  { emoji: '🤣', name: 'Kahkaha', tags: ['rofl', 'çok komik', 'kahkaha', 'laugh'], category: 'faces' },
  { emoji: '😊', name: 'Utangaç Gülüş', tags: ['tatlı', 'sıcak', 'blush'], category: 'faces' },
  { emoji: '😇', name: 'Melek', tags: ['masum', 'angel', 'iyi'], category: 'faces' },
  { emoji: '🙂', name: 'Hafif Gülüş', tags: ['tamam', 'normal', 'slight'], category: 'faces' },
  { emoji: '😉', name: 'Göz Kırpma', tags: ['wink', 'gizli', 'şaka'], category: 'faces' },
  { emoji: '😍', name: 'Kalpli Gözler', tags: ['aşk', 'beğeni', 'love', 'heart'], category: 'faces' },
  { emoji: '🥰', name: 'Sevgi Dolu', tags: ['sevgi', 'tatlı', 'hearts', 'love'], category: 'faces' },
  { emoji: '🤩', name: 'Yıldızlı Gözler', tags: ['hayran', 'harika', 'star', 'wow'], category: 'faces' },
  { emoji: '😘', name: 'Öpücük', tags: ['kiss', 'sevgi'], category: 'faces' },
  { emoji: '😋', name: 'Lezzetli', tags: ['yemek', 'yum', 'nefis'], category: 'faces' },
  { emoji: '😜', name: 'Şakacı', tags: ['dil', 'şaka', 'wink'], category: 'faces' },
  { emoji: '🤪', name: 'Çılgın', tags: ['zany', 'eğlence', 'deli'], category: 'faces' },
  { emoji: '😎', name: 'Havalı', tags: ['gözlük', 'cool', 'karizma'], category: 'faces' },
  { emoji: '🤓', name: 'İnek / Meraklı', tags: ['kod', 'gözlük', 'nerd', 'bilgi'], category: 'faces' },
  { emoji: '🧐', name: 'İnceleyen', tags: ['monokl', 'araştırma', 'merak', 'inspect'], category: 'faces' },
  { emoji: '🥳', name: 'Parti Yüzü', tags: ['kutlama', 'doğum günü', 'party', 'konfeti'], category: 'faces' },
  { emoji: '😏', name: 'Kendinden Emin', tags: ['smirk', 'ima', 'havalı'], category: 'faces' },
  { emoji: '🤔', name: 'Düşünen', tags: ['think', 'merak', 'soru'], category: 'faces' },
  { emoji: '🫡', name: 'Selam', tags: ['salute', 'emredersin', 'saygı'], category: 'faces' },
  { emoji: '🤫', name: 'Sessiz', tags: ['sus', 'sır', 'shush'], category: 'faces' },
  { emoji: '😶‍🌫️', name: 'Bulutlu Kafa', tags: ['sis', 'dalgın', 'fog'], category: 'faces' },
  { emoji: '😴', name: 'Uykulu', tags: ['uyku', 'sleep', 'gece'], category: 'faces' },
  { emoji: '🤯', name: 'Şaşkın', tags: ['mindblown', 'bomba', 'vay'], category: 'faces' },
  { emoji: '😮', name: 'Hayret', tags: ['şaşırma', 'wow', 'omg'], category: 'faces' },
  { emoji: '🥺', name: 'Masum Bakış', tags: ['lütfen', 'pleading', 'tatlı'], category: 'faces' },
  { emoji: '😭', name: 'Ağlayan', tags: ['üzgün', 'cry', 'dram'], category: 'faces' },
  { emoji: '😤', name: 'Kararlı', tags: ['öfke', 'azim', 'huff'], category: 'faces' },
  { emoji: '😡', name: 'Kızgın', tags: ['sinir', 'angry'], category: 'faces' },
  { emoji: '🫠', name: 'Eriyen Yüz', tags: ['utanma', 'sıcak', 'melt'], category: 'faces' },
  { emoji: '🫥', name: 'Görünmez Yüz', tags: ['gizli', 'sessiz', 'dotted'], category: 'faces' },
  { emoji: '🤝', name: 'Anlaştık', tags: ['el sıkışma', 'handshake', 'ortak'], category: 'gestures' },

  // Gestures & Hands
  { emoji: '👍', name: 'Beğendim', tags: ['onay', 'evet', 'like', 'thumbsup'], category: 'gestures' },
  { emoji: '👎', name: 'Beğenmedim', tags: ['hayır', 'dislike', 'thumbsdown'], category: 'gestures' },
  { emoji: '👏', name: 'Alkış', tags: ['tebrik', 'bravo', 'clap'], category: 'gestures' },
  { emoji: '🙌', name: 'Kutlama Elleri', tags: ['harika', 'yaşasın', 'celebrate'], category: 'gestures' },
  { emoji: '🫶', name: 'Kalp Elleri', tags: ['sevgi', 'teşekkür', 'heart', 'thanks'], category: 'gestures' },
  { emoji: '🙏', name: 'Teşekkür / Rica', tags: ['sağol', 'lütfen', 'thanks', 'pray'], category: 'gestures' },
  { emoji: '✌️', name: 'Zafer / Barış', tags: ['peace', 'victory', 'selam'], category: 'gestures' },
  { emoji: '🤞', name: 'Şans Dile', tags: ['şans', 'luck', 'umut'], category: 'gestures' },
  { emoji: '👌', name: 'Mükemmel', tags: ['tamam', 'ok', 'harika'], category: 'gestures' },
  { emoji: '🤌', name: 'Şef Öpücüğü', tags: ['kusursuz', 'chef', 'nefis'], category: 'gestures' },
  { emoji: '👋', name: 'El Sallama', tags: ['merhaba', 'selam', 'hoşçakal', 'wave', 'hi'], category: 'gestures' },
  { emoji: '💪', name: 'Güç', tags: ['kas', 'güçlü', 'devam', 'strong'], category: 'gestures' },
  { emoji: '👀', name: 'Gözler', tags: ['bak', 'dikkat', 'izle', 'eyes'], category: 'gestures' },
  { emoji: '🫶🏻', name: 'Kalp', tags: ['sevgi', 'teşekkür', 'destek'], category: 'gestures' },
  { emoji: '🤙', name: 'Ara Beni', tags: ['shaka', 'rahat', 'chill'], category: 'gestures' },
  { emoji: '☝️', name: 'Bir Dakika', tags: ['not', 'uyarı', 'işaret'], category: 'gestures' },
  { emoji: '🫶🏽', name: 'Birlik', tags: ['takım', 'sevgi'], category: 'gestures' },
  { emoji: '✊', name: 'Yumruk', tags: ['dayanışma', 'fist', 'güç'], category: 'gestures' },

  // Cosmic & Gaming
  { emoji: '🪐', name: 'Satürn / Orbit', tags: ['uzay', 'gezegen', 'orbit', 'planet'], category: 'cosmic' },
  { emoji: '🚀', name: 'Roket', tags: ['hız', 'yayın', 'launch', 'rocket'], category: 'cosmic' },
  { emoji: '✨', name: 'Parıltı', tags: ['yeni', 'sihir', 'sparkles', 'parlak'], category: 'cosmic' },
  { emoji: '⚡', name: 'Şimşek', tags: ['hızlı', 'enerji', 'bolt', 'flash'], category: 'cosmic' },
  { emoji: '🔥', name: 'Ateş', tags: ['efsane', 'harika', 'fire', 'lit'], category: 'cosmic' },
  { emoji: '🌟', name: 'Parlayan Yıldız', tags: ['yıldız', 'özel', 'star'], category: 'cosmic' },
  { emoji: '🌌', name: 'Samanyolu', tags: ['galaksi', 'uzay', 'galaxy', 'gece'], category: 'cosmic' },
  { emoji: '☄️', name: 'Kuyruklu Yıldız', tags: ['meteor', 'uzay', 'comet'], category: 'cosmic' },
  { emoji: '🌙', name: 'Hilal Ay', tags: ['gece', 'ay', 'moon'], category: 'cosmic' },
  { emoji: '🛸', name: 'UFO', tags: ['uzaylı', 'ufo', 'gizem'], category: 'cosmic' },
  { emoji: '🎮', name: 'Oyun Kolu', tags: ['oyun', 'gaming', 'controller'], category: 'cosmic' },
  { emoji: '🕹️', name: 'Arcade', tags: ['oyun', 'retro', 'joystick'], category: 'cosmic' },
  { emoji: '🏆', name: 'Kupa', tags: ['kazanan', 'şampiyon', 'trophy', 'ödül'], category: 'cosmic' },
  { emoji: '🥇', name: 'Birinci Madalya', tags: ['lider', 'altın', 'gold', '1'], category: 'cosmic' },
  { emoji: '🎖️', name: 'Onur Nişanı', tags: ['rozet', 'madalya', 'badge'], category: 'cosmic' },
  { emoji: '🎯', name: 'Hedef', tags: ['tam isabet', 'target', 'odak'], category: 'cosmic' },
  { emoji: '⚔️', name: 'Kılıçlar', tags: ['savaş', 'düello', 'vs'], category: 'cosmic' },
  { emoji: '🛡️', name: 'Kalkan', tags: ['güvenlik', 'koruma', 'shield', 'mod'], category: 'cosmic' },
  { emoji: '👑', name: 'Taç', tags: ['kral', 'kurucu', 'crown', 'vip'], category: 'cosmic' },
  { emoji: '💎', name: 'Elmas', tags: ['değerli', 'nadir', 'diamond', 'gem'], category: 'cosmic' },
  { emoji: '🔮', name: 'Kristal Küre', tags: ['gelecek', 'tahmin', 'magic'], category: 'cosmic' },
  { emoji: '👾', name: 'Uzay Canavarı', tags: ['oyun', 'pixel', 'bug', 'monster'], category: 'cosmic' },
  { emoji: '🤖', name: 'Robot', tags: ['bot', 'otomasyon', 'robot'], category: 'cosmic' },
  { emoji: '🐛', name: 'Hata / Böcek', tags: ['bug', 'hata', 'rapor', 'fix'], category: 'cosmic' },

  // Objects & Symbols
  { emoji: '❤️', name: 'Kırmızı Kalp', tags: ['aşk', 'kalp', 'sevgi', 'heart'], category: 'objects' },
  { emoji: '💜', name: 'Mor Kalp', tags: ['orbit', 'kalp', 'mor', 'purple'], category: 'objects' },
  { emoji: '💙', name: 'Mavi Kalp', tags: ['mavi', 'kalp', 'blue'], category: 'objects' },
  { emoji: '💛', name: 'Sarı Kalp', tags: ['altın', 'kalp', 'sarı'], category: 'objects' },
  { emoji: '💚', name: 'Yeşil Kalp', tags: ['yeşil', 'kalp', 'doğa'], category: 'objects' },
  { emoji: '🖤', name: 'Siyah Kalp', tags: ['siyah', 'kalp', 'gece'], category: 'objects' },
  { emoji: '🎉', name: 'Konfeti', tags: ['kutlama', 'parti', 'party', 'tebrik'], category: 'objects' },
  { emoji: '🎊', name: 'Parti Topu', tags: ['kutlama', 'şölen'], category: 'objects' },
  { emoji: '🎈', name: 'Balon', tags: ['doğum günü', 'parti'], category: 'objects' },
  { emoji: '🎁', name: 'Hediye', tags: ['sürpriz', 'paket', 'gift'], category: 'objects' },
  { emoji: '🎧', name: 'Kulaklık', tags: ['müzik', 'ses', 'audio', 'headphones'], category: 'objects' },
  { emoji: '🎙️', name: 'Stüdyo Mikrofon', tags: ['sesli', 'podcast', 'mic', 'kayıt'], category: 'objects' },
  { emoji: '🔊', name: 'Hoparlör', tags: ['ses', 'müzik', 'speaker'], category: 'objects' },
  { emoji: '🎵', name: 'Müzik Notası', tags: ['şarkı', 'melodi', 'music'], category: 'objects' },
  { emoji: '📸', name: 'Kamera', tags: ['fotoğraf', 'çekim', 'photo'], category: 'objects' },
  { emoji: '🎬', name: 'Klaket', tags: ['video', 'film', 'sahne'], category: 'objects' },
  { emoji: '💻', name: 'Dizüstü', tags: ['kod', 'yazılım', 'laptop', 'dev'], category: 'objects' },
  { emoji: '⌨️', name: 'Klavye', tags: ['yazı', 'mekanik', 'keyboard'], category: 'objects' },
  { emoji: '📡', name: 'Uydu Anteni', tags: ['yayın', 'sinyal', 'radar'], category: 'objects' },
  { emoji: '🔔', name: 'Zil', tags: ['bildirim', 'duyuru', 'bell'], category: 'objects' },
  { emoji: '📌', name: 'Raptiye', tags: ['sabitle', 'önemli', 'pin'], category: 'objects' },
  { emoji: '📝', name: 'Not Defteri', tags: ['not', 'yazı', 'rapor'], category: 'objects' },
  { emoji: '☕', name: 'Kahve', tags: ['mola', 'sabah', 'coffee'], category: 'objects' },
  { emoji: '🍕', name: 'Pizza', tags: ['yemek', 'parti', 'dilim'], category: 'objects' },
  { emoji: '✅', name: 'Onay İşareti', tags: ['tamam', 'doğru', 'check', 'ok'], category: 'objects' },
  { emoji: '❌', name: 'Çarpı', tags: ['iptal', 'yanlış', 'hata', 'cross'], category: 'objects' },
  { emoji: '⚠️', name: 'Uyarı', tags: ['dikkat', 'uyarı', 'warning'], category: 'objects' },
  { emoji: '💯', name: 'Yüz Puan', tags: ['tam', 'mükemmel', '100'], category: 'objects' },
  { emoji: '💬', name: 'Konuşma Balonu', tags: ['sohbet', 'mesaj', 'chat'], category: 'objects' },
  { emoji: '🔒', name: 'Kilit', tags: ['gizli', 'güvenli', 'lock'], category: 'objects' },
  { emoji: '🔑', name: 'Anahtar', tags: ['erişim', 'şifre', 'key'], category: 'objects' },
  { emoji: '🛠️', name: 'Aletler', tags: ['düzeltme', 'onarım', 'fix', 'ayar'], category: 'objects' },
  { emoji: '🧪', name: 'Deney Tüpü', tags: ['beta', 'test', 'lab'], category: 'objects' },
  { emoji: '🪩', name: 'Disko Topu', tags: ['parti', 'dans', 'parıltı'], category: 'objects' },
  { emoji: '🌈', name: 'Gökkuşağı', tags: ['renkli', 'rainbow'], category: 'objects' },
  { emoji: '❄️', name: 'Kar Tanesi', tags: ['soğuk', 'kış', 'buz'], category: 'objects' },
  { emoji: '🍀', name: 'Dört Yapraklı Yonca', tags: ['şans', 'doğa'], category: 'objects' },
  { emoji: '🦋', name: 'Kelebek', tags: ['hafif', 'doğa'], category: 'objects' },
  { emoji: '🐱', name: 'Kedi', tags: ['kedi', 'cat', 'tatlı'], category: 'objects' },
  { emoji: '🐶', name: 'Köpek', tags: ['köpek', 'dog', 'dost'], category: 'objects' },
  { emoji: '🦊', name: 'Tilki', tags: ['tilki', 'fox', 'kurnaz'], category: 'objects' },
  { emoji: '🦉', name: 'Baykuş', tags: ['gece', 'bilge', 'owl'], category: 'objects' },
  { emoji: '🐙', name: 'Ahtapot', tags: ['deniz', 'çoklu'], category: 'objects' },
  { emoji: '🛸', name: 'Uzay Gemisi', tags: ['uzay', 'bilimkurgu'], category: 'cosmic' },
  { emoji: '💫', name: 'Baş Döndüren Yıldız', tags: ['yıldız', 'parıltı'], category: 'cosmic' },
  { emoji: '💥', name: 'Patlama', tags: ['boom', 'etki', 'patlama'], category: 'cosmic' },
  { emoji: '🫡', name: 'Asker Selamı', tags: ['saygı', 'tamam'], category: 'gestures' },
  { emoji: '🫶', name: 'Sevgi Desteği', tags: ['teşekkür', 'destek'], category: 'gestures' },
  { emoji: '🫂', name: 'Sarılma', tags: ['destek', 'dostluk', 'hug'], category: 'gestures' },
  { emoji: '🫡', name: 'Onay Selamı', tags: ['hazır', 'onay'], category: 'faces' },
  { emoji: '🙃', name: 'Ters Yüz', tags: ['ironi', 'şaka'], category: 'faces' },
  { emoji: '😬', name: 'Gergin', tags: ['eyvah', 'garip'], category: 'faces' },
  { emoji: '🫣', name: 'Gizlice Bakan', tags: ['merak', 'sürpriz', 'peek'], category: 'faces' },
  { emoji: '🤭', name: 'Kıkırdama', tags: ['gizli gülüş', 'tatlı'], category: 'faces' },
  { emoji: '🤐', name: 'Fermuar Ağız', tags: ['sır', 'sessiz'], category: 'faces' },
  { emoji: '🫤', name: 'Kararsız', tags: ['eh', 'kararsız'], category: 'faces' },
  { emoji: '😪', name: 'Yorgun', tags: ['uyku', 'dinlen'], category: 'faces' },
  { emoji: '🤒', name: 'Hasta', tags: ['ateş', 'geçmiş olsun'], category: 'faces' },
  { emoji: '🤠', name: 'Kovboy', tags: ['yeehaw', 'şapka'], category: 'faces' },
  { emoji: '👻', name: 'Hayalet', tags: ['boo', 'sürpriz', 'ghost'], category: 'cosmic' },
  { emoji: '💀', name: 'Kuru Kafa', tags: ['öldüm gülmekten', 'skull', 'lol'], category: 'cosmic' },
  { emoji: '🚩', name: 'Bayrak', tags: ['rapor', 'uyarı', 'flag'], category: 'objects' },
  { emoji: '📣', name: 'Megafon', tags: ['duyuru', 'haber'], category: 'objects' },
  { emoji: '🧭', name: 'Pusula', tags: ['keşfet', 'yön', 'compass'], category: 'objects' },
];

const RECENT_STORAGE_KEY = 'orbit_recent_emojis_v1';

export function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return ['🪐', '🔥', '❤️', '😂', '👏', '✨', '🚀', '👍'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((item): item is string => typeof item === 'string').slice(0, 16);
    }
    return ['🪐', '🔥', '❤️', '😂', '👏', '✨', '🚀', '👍'];
  } catch {
    return ['🪐', '🔥', '❤️', '😂', '👏', '✨', '🚀', '👍'];
  }
}

export function recordRecentEmoji(emoji: string): string[] {
  const current = loadRecentEmojis().filter((item) => item !== emoji);
  const next = [emoji, ...current].slice(0, 16);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function searchOrbitEmojis(
  query: string,
  category: EmojiCategoryId = 'all',
  recentList: string[] = []
): OrbitEmojiEntry[] {
  const cleanQuery = query.trim().toLowerCase();

  // Deduplicate by emoji character cleanly
  const seen = new Set<string>();
  const deduped: OrbitEmojiEntry[] = [];
  for (const item of ORBIT_EMOJI_CATALOG) {
    if (!seen.has(item.emoji)) {
      seen.add(item.emoji);
      deduped.push(item);
    }
  }

  let pool = deduped;
  if (category === 'recent') {
    const recentSet = new Set(recentList);
    pool = deduped.filter((item) => recentSet.has(item.emoji));
  } else if (category !== 'all') {
    pool = deduped.filter((item) => item.category === category);
  }

  if (!cleanQuery) return pool;

  return pool.filter(
    (item) =>
      item.emoji.includes(cleanQuery) ||
      item.name.toLowerCase().includes(cleanQuery) ||
      item.tags.some((t) => t.toLowerCase().includes(cleanQuery))
  );
}
