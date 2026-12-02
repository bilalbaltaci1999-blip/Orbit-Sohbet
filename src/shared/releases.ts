import type { PlatformReleaseHighlight, PlatformReleaseNote } from './types.ts';

export const ORBIT_CODE_VERSION = '2.6.0';
export const ORBIT_BUILD_TAG = '20261130-1';

export const BUILTIN_RELEASES: PlatformReleaseNote[] = [
  {
    id: 'release-2-6-0',
    version: '2.6.0',
    title: 'Üye Koruma Senkronizasyonu, Güncelleme Merkezi & Yenilik Bildirimleri',
    summary:
      'Sunucu üyeleri ve davet bağlantıları artık sunucu yapısıyla birlikte bulut yedeğine dahil ediliyor; yeni özellik ve sürüm güncellemeleri ekranda anında gösteriliyor.',
    highlights: [
      {
        category: 'security',
        title: 'Kalıcı Sunucu Üye & Davet Yedeği',
        description:
          'Konteyner veya veritabanı sıfırlamalarında sunucu üyeleri, rolleri, sunucuya özel profilleri ve davet bağlantıları da sunucuyla birlikte geri yüklenir. Doğrulanmış hesaplar tekrar giriş yaptığında üyelikleri otomatik olarak hesaplarına bağlanır.',
      },
      {
        category: 'feature',
        title: 'Uygulama İçi Güncelleme & Yenilikler Merkezi',
        description:
          'Yeni bir güncelleme veya özellik yayınlandığında ekranda güncellenen özellikler listelenir; tek tıkla "Şimdi Güncelle" butonuyla önbellek temizlenip en güncel sürüme geçilir.',
      },
      {
        category: 'improvement',
        title: 'Kurucu Panelinden Canlı Sürüm & Üye Kurtarma',
        description:
          'Kurucu panelinden sürüm notu yayınlama ve sunucu üyelerini kurtarma/yeniden bağlama araçları eklendi.',
      },
    ],
    isActive: true,
    isBuiltin: true,
    createdAt: '2026-11-30T11:00:00.000Z',
  },
  {
    id: 'release-2-5-0',
    version: '2.5.0',
    title: 'Profile Studio, Orbit Nova & Ses Kanalı Müzik/Yayın Yenilemesi',
    summary:
      'Sunucuya özel profil kartları, hareketli isim plakaları, kart çerçeveleri, Orbit Nova önizleme stüdyosu ve geliştirilmiş WebRTC ekran paylaşımı.',
    highlights: [
      {
        category: 'nova',
        title: 'Profile Studio & Sunucu Başına Profiller',
        description:
          'Hareketli profil efektleri, isim plakaları, kart çerçeveleri ve her sunucuya özel takma ad/biyografi özelleştirmesi.',
      },
      {
        category: 'improvement',
        title: 'Canlı Dinliyor Kartı & 1080p60 Ekran Yayını',
        description:
          'Ses odalarında çalan parçalar profil kartına canlı yansır ve WebRTC yayın kalitesi yeniden müzakere korumasıyla güçlendirildi.',
      },
    ],
    isActive: true,
    isBuiltin: true,
    createdAt: '2026-11-15T12:00:00.000Z',
  },
];

export function normalizeHighlightCategory(
  raw: string
): PlatformReleaseHighlight['category'] {
  if (raw === 'feature' || raw === 'improvement' || raw === 'fix' || raw === 'security' || raw === 'nova') {
    return raw;
  }
  return 'feature';
}

export function compareVersions(a: string, b: string): number {
  const pa = String(a || '0')
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((n) => Number(n) || 0);
  const pb = String(b || '0')
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}
