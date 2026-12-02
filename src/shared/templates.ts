import type { ChannelType } from './types.ts';

export type ServerTemplateId =
  | 'blank'
  | 'gaming'
  | 'school_club'
  | 'study'
  | 'friends'
  | 'artists_creators'
  | 'local_community'
  | 'tech';

export interface ServerTemplateDefinition {
  id: ServerTemplateId;
  title: string;
  suggestedName: string;
  description: string;
  categories: Array<{
    name: string;
    channels: Array<{
      name: string;
      type: Exclude<ChannelType, 'category'>;
      topic: string;
      isStage?: boolean;
    }>;
  }>;
  defaultRoles: Array<{
    name: string;
    color: string;
    position: number;
  }>;
}

export const CREATE_FLOW_TEMPLATE_IDS: ServerTemplateId[] = [
  'gaming',
  'school_club',
  'study',
  'friends',
  'artists_creators',
  'local_community',
];

export const SERVER_TEMPLATES: Record<ServerTemplateId, ServerTemplateDefinition> = {
  blank: {
    id: 'blank',
    title: 'Boş Sunucu',
    suggestedName: 'Yeni Orbit Sunucusu',
    description: 'Temel genel sohbet, duyuru ve ses odası ile sade başlangıç.',
    categories: [
      {
        name: 'Genel Alan',
        channels: [
          { name: 'genel-sohbet', type: 'text', topic: 'Topluluk genel sohbet kanalı.' },
          { name: 'duyurular', type: 'announcement', topic: 'Önemli topluluk duyuruları.' },
          { name: 'Ses Odası', type: 'voice', topic: 'Genel sesli iletişim odası.' },
        ],
      },
    ],
    defaultRoles: [],
  },
  gaming: {
    id: 'gaming',
    title: 'Oyun',
    suggestedName: 'Oyun Sunucusu',
    description: 'Takım arama, strateji forumu, sesli lobi ve turnuva sahnesi.',
    categories: [
      {
        name: 'Bilgi & Duyuru',
        channels: [
          { name: 'duyurular', type: 'announcement', topic: 'Etkinlik ve turnuva duyuruları.' },
          { name: 'hos-geldiniz', type: 'text', topic: 'Yeni katılan oyuncular buraya!' },
        ],
      },
      {
        name: 'Oyun Alanı',
        channels: [
          { name: 'genel-sohbet', type: 'text', topic: 'Oyun sohbetleri ve paylaşımlar.' },
          { name: 'takim-arama', type: 'forum', topic: 'Oyun arkadaşı ve takım ilanları.' },
          { name: 'Lobi 1', type: 'voice', topic: 'Genel oyun ses odası.' },
          { name: 'Turnuva Sahnesi', type: 'voice', topic: 'Yayın ve sahne konuşmaları.', isStage: true },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Takım Kaptanı', color: '#F59E0B', position: 6 },
      { name: 'Oyuncu', color: '#10B981', position: 3 },
    ],
  },
  school_club: {
    id: 'school_club',
    title: 'Okul Kulübü',
    suggestedName: 'Okul Kulübü',
    description: 'Kulüp duyuruları, etkinlik panosu ve ortak toplantı odaları.',
    categories: [
      {
        name: 'Kulüp Merkezi',
        channels: [
          { name: 'kulup-duyurulari', type: 'announcement', topic: 'Resmî kulüp kararları ve etkinlik haberleri.' },
          { name: 'genel-sohbet', type: 'text', topic: 'Kulüp üyeleri için günlük iletişim kanalı.' },
          { name: 'etkinlik-planlama', type: 'forum', topic: 'Atölye, gezi ve etkinlik önerileri.' },
        ],
      },
      {
        name: 'Toplantı Odaları',
        channels: [
          { name: 'Toplantı Odası', type: 'voice', topic: 'Haftalık kulüp toplantıları için ses odası.' },
          { name: 'Kulüp Sahnesi', type: 'voice', topic: 'Sunum ve konuk konuşmacı sahnesi.', isStage: true },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Kulüp Başkanı', color: '#8B5CF6', position: 7 },
      { name: 'Kulüp Üyesi', color: '#38BDF8', position: 3 },
    ],
  },
  study: {
    id: 'study',
    title: 'Çalışma Grubu',
    suggestedName: 'Çalışma Grubu',
    description: 'Not paylaşımı, soru-cevap forumu ve ortak Pomodoro çalışma odası.',
    categories: [
      {
        name: 'Çalışma Alanı',
        channels: [
          { name: 'duyurular', type: 'announcement', topic: 'Program ve ders takvimi.' },
          { name: 'genel-sohbet', type: 'text', topic: 'Günlük motivasyon ve sohbet.' },
          { name: 'not-paylasimi', type: 'text', topic: 'Ders notları ve özet belgeler.' },
          { name: 'soru-cevap', type: 'forum', topic: 'Takıldığınız soruları burada tartışın.' },
          { name: 'Pomodoro Odası', type: 'voice', topic: '25dk odak + 5dk mola ortak çalışma.' },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Mentor', color: '#EC4899', position: 6 },
      { name: 'Katılımcı', color: '#38BDF8', position: 3 },
    ],
  },
  friends: {
    id: 'friends',
    title: 'Arkadaşlar',
    suggestedName: 'Arkadaş Ortamı',
    description: 'Samimi sohbet, klip paylaşımı, film ve oyun gecesi ses odaları.',
    categories: [
      {
        name: 'Buluşma Noktası',
        channels: [
          { name: 'genel-sohbet', type: 'text', topic: 'Günün özeti, planlar ve günlük muhabbet.' },
          { name: 'medya-ve-klipler', type: 'text', topic: 'Fotoğraflar, müzikler ve komik anlar.' },
        ],
      },
      {
        name: 'Sesli Takılma',
        channels: [
          { name: 'Kahve Odası', type: 'voice', topic: 'Rahat sohbet ve müzik dinleme odası.' },
          { name: 'Oyun & Film Gecesi', type: 'voice', topic: 'Ekran paylaşımı ve grup oyunları.' },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Yakın Arkadaş', color: '#A855F7', position: 4 },
    ],
  },
  artists_creators: {
    id: 'artists_creators',
    title: 'Sanatçılar ve Zanatkârlar',
    suggestedName: 'Sanatçılar ve Zanatkârlar',
    description: 'Eser vitrini, yapıcı eleştiri forumu ve canlı üretim atölyesi.',
    categories: [
      {
        name: 'Atölye Alanı',
        channels: [
          { name: 'duyurular', type: 'announcement', topic: 'Meydan okumalar, sergiler ve topluluk haberleri.' },
          { name: 'genel-sohbet', type: 'text', topic: 'İlham, ekipman ve üretim sohbetleri.' },
          { name: 'eser-vitrini', type: 'text', topic: 'Tamamladığınız çalışmaları sergileyin.' },
          { name: 'geri-bildirim', type: 'forum', topic: 'Devam eden projeler için teknik yorum alın.' },
        ],
      },
      {
        name: 'Üretim Odaları',
        channels: [
          { name: 'Canlı Atölye', type: 'voice', topic: 'Birlikte çizim, müzik veya el işi üretimi.' },
          { name: 'Sergi Sahnesi', type: 'voice', topic: 'Portfolyo inceleme ve söyleşi sahnesi.', isStage: true },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Usta Üretici', color: '#F97316', position: 6 },
      { name: 'Sanatçı', color: '#EC4899', position: 3 },
    ],
  },
  local_community: {
    id: 'local_community',
    title: 'Yerel Topluluk',
    suggestedName: 'Yerel Topluluk',
    description: 'Bölgesel duyurular, buluşmalar, öneri panosu ve meydan ses odası.',
    categories: [
      {
        name: 'Topluluk Meydanı',
        channels: [
          { name: 'duyurular', type: 'announcement', topic: 'Bölgesel duyurular ve buluşma tarihleri.' },
          { name: 'tanisma', type: 'text', topic: 'Yeni komşular ve katılımcılar için tanışma.' },
          { name: 'genel-sohbet', type: 'text', topic: 'Günlük yerel sohbet ve öneriler.' },
          { name: 'bulusmalar-ve-ilanlar', type: 'forum', topic: 'Etkinlikler, tavsiyeler ve yerel yardımlaşma.' },
        ],
      },
      {
        name: 'Sesli Meydan',
        channels: [
          { name: 'Meydan Sohbeti', type: 'voice', topic: 'Topluluk buluşmaları için açık ses odası.' },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Organizatör', color: '#14B8A6', position: 6 },
      { name: 'Üye', color: '#60A5FA', position: 3 },
    ],
  },
  tech: {
    id: 'tech',
    title: 'Yazılım & Teknoloji',
    suggestedName: 'Yazılım & Teknoloji',
    description: 'Kod yardımı, proje vitrini, teknik tartışma ve eşli çalışma odaları.',
    categories: [
      {
        name: 'Topluluk',
        channels: [
          { name: 'duyurular', type: 'announcement', topic: 'Sürüm notları ve topluluk haberleri.' },
          { name: 'genel-sohbet', type: 'text', topic: 'Teknoloji ve geliştirme sohbetleri.' },
        ],
      },
      {
        name: 'Geliştirme',
        channels: [
          { name: 'kod-yardim', type: 'forum', topic: 'Hata ayıklama ve mimari sorular.' },
          { name: 'proje-vitrini', type: 'text', topic: 'Geliştirdiğiniz projeleri paylaşın.' },
          { name: 'Pair Programming', type: 'voice', topic: 'Çizim tahtası ve sesli eşli çalışma.' },
          { name: 'Tech Talk Sahnesi', type: 'voice', topic: 'Sunumlar ve konuşmacı sahnesi.', isStage: true },
        ],
      },
    ],
    defaultRoles: [
      { name: 'Çekirdek Geliştirici', color: '#6366F1', position: 6 },
      { name: 'Katkıcı', color: '#06B6D4', position: 3 },
    ],
  },
};

export interface SlashCommandDef {
  command: string;
  usage: string;
  description: string;
  category?: 'general' | 'moderation' | 'utility' | 'music' | 'games';
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  { command: '/help', usage: '/help', description: 'Orbit Bot komutlarını ve kullanım açıklamalarını gösterir.', category: 'general' },
  { command: '/ping', usage: '/ping', description: 'Botun yanıt durumunu ve ölçülen veritabanı gecikmesini gösterir.', category: 'general' },
  { command: '/server', usage: '/server', description: 'Sunucu üye, kanal, bot ve takviye özetini gösterir.', category: 'general' },
  { command: '/userinfo', usage: '/userinfo [@kullanici]', description: 'Belirtilen üyenin görüntülenebilir profil ve rol bilgilerini gösterir.', category: 'general' },
  { command: '/avatar', usage: '/avatar [@kullanici]', description: 'Kullanıcının profil görselini kanalda paylaşır.', category: 'general' },
  { command: '/rules', usage: '/rules', description: 'Sunucunun tanımlı topluluk kurallarını gösterir.', category: 'general' },
  { command: '/zar', usage: '/zar [üst_sınır]', description: 'Belirtilen aralıkta şans zarı atar (varsayılan 1-100).', category: 'games' },
  { command: '/yazi-tura', usage: '/yazi-tura', description: 'Yazı veya tura atarak sonucu kanala gönderir.', category: 'games' },
  { command: '/report', usage: '/report @kullanici [neden]', description: 'Uygunsuz davranışı gizli kimlikle moderasyon ekibine bildirir.', category: 'utility' },
  { command: '/poll', usage: '/poll Soru | Seçenek 1 | Seçenek 2', description: 'Tek satırda canlı oylama anketi oluşturur.', category: 'utility' },
  { command: '/remind', usage: '/remind [dakika] [not]', description: 'Belirtilen süre sonra uygulama içi hatırlatma bildirimi yollar.', category: 'utility' },
  { command: '/clear', usage: '/clear [adet]', description: 'Yetkiliyseniz kanaldaki son N mesajı temizler (en fazla 50).', category: 'moderation' },
  { command: '/timeout', usage: '/timeout @kullanici [dakika] [neden]', description: 'Yetkiliyseniz üyeye süreli iletişim kısıtlaması uygular.', category: 'moderation' },
  { command: '/untimeout', usage: '/untimeout @kullanici', description: 'Yetkiliyseniz üyenin süreli iletişim kısıtlamasını kaldırır.', category: 'moderation' },
  { command: '/kick', usage: '/kick @kullanici [neden]', description: 'Yetkiliyseniz üyeyi sunucudan çıkarır.', category: 'moderation' },
  { command: '/ban', usage: '/ban @kullanici [neden]', description: 'Yetkiliyseniz üyeyi bu sunucudan yasaklar.', category: 'moderation' },
  { command: '/unban', usage: '/unban [kullanici_adi_veya_id]', description: 'Yetkiliyseniz üyenin bu sunucudaki yasağını kaldırır.', category: 'moderation' },
  { command: '/warn', usage: '/warn @kullanici [neden]', description: 'Yetkiliyseniz üyeye kayıtlı moderasyon uyarısı verir.', category: 'moderation' },
  { command: '/warnings', usage: '/warnings @kullanici', description: 'Yetkiliyseniz üyenin moderasyon uyarılarını listeler.', category: 'moderation' },
  { command: '/slowmode', usage: '/slowmode [saniye]', description: 'Yetkiliyseniz bu kanalın mesaj gönderme aralığını (0-120 sn) ayarlar.', category: 'moderation' },
  { command: '/lock', usage: '/lock [neden]', description: 'Yetkiliyseniz kanalı normal üyelerin mesaj gönderimine kapatır.', category: 'moderation' },
  { command: '/unlock', usage: '/unlock', description: 'Yetkiliyseniz kanaldaki mesaj gönderme kilidini kaldırır.', category: 'moderation' },
  { command: '/music', usage: '/music', description: 'Ses odası müzik oynatıcısı ve aktif kuyruğu gösterir.', category: 'music' },
  { command: '/queue', usage: '/queue', description: 'Ortak ses kanalı müzik kuyruğunu listeler.', category: 'music' },
  { command: '/play', usage: '/play [youtube_spotify_veya_ses_url]', description: 'YouTube, Spotify veya doğrudan ses dosyası bağlantısını müzik kuyruğuna ekler.', category: 'music' },
  { command: '/ozet', usage: '/ozet', description: 'Kanaldaki son mesajları AI ile özetler.', category: 'utility' },
  { command: '/ai', usage: '/ai [soru]', description: 'Orbit Bot AI asistanına soru sorar.', category: 'utility' },
];

