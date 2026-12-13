import { useEffect, useState } from 'react';
import { ExternalLink, Mail } from 'lucide-react';
import { Button, Icon, Modal, Tabs } from '../design-system';
import {
  ORBIT_DATA_CONTROLLER,
  ORBIT_LEGAL_UPDATED_DATE,
  ORBIT_LEGAL_VERSION,
  ORBIT_PRIVACY_PATH,
  ORBIT_SUPPORT_EMAIL,
  ORBIT_TERMS_PATH,
} from '../lib/orbitLegalContent';

type LegalDocMode = 'terms' | 'privacy';

interface LegalModalProps {
  mode: LegalDocMode | null;
  onClose: () => void;
  onNavigatePath?: (path: string) => void;
}

interface LegalSection {
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const TERMS_SECTIONS: LegalSection[] = [
  {
    number: 'Madde 1',
    title: 'Taraflar, Amaç ve Hizmet Kapsamı',
    paragraphs: [
      `İşbu Hizmet Şartları ("Şartlar"), Orbit Sohbet topluluk ve iletişim platformunu ("Orbit Sohbet" veya "Platform") kullanan gerçek kişiler ("Kullanıcı") ile platform işletmecisi ve veri sorumlusu ${ORBIT_DATA_CONTROLLER} arasında platformun kullanımına ilişkin hak ve yükümlülükleri düzenler.`,
      'Orbit Sohbet; sunucu ve kanal oluşturma, metin mesajlaşması, görsel ve sesli mesaj paylaşımı, gerçek zamanlı sesli odalar, ekran paylaşımı, doğrudan mesajlaşma (DM) ve rol tabanlı topluluk yönetimi hizmetleri sunar.',
    ],
  },
  {
    number: 'Madde 2',
    title: 'Üyelik, Yaş Sınırı ve Hesap Güvenliği',
    paragraphs: [
      'Orbit Sohbet hesabı oluşturabilmek için en az 13 yaşında olmanız gerekir. Reşit olmayan (18 yaş altı) kullanıcıların platformu yasal temsilcilerinin bilgisi ve gözetimi altında kullanması zorunludur.',
    ],
    bullets: [
      'Kayıt sırasında doğru ve size ait bir e-posta adresi, görünen ad ve benzersiz @kullanıcı_adı belirlemeniz gerekir.',
      'Parola ve oturum güvenliği kullanıcının sorumluluğundadır; kritik hesap işlemlerinde yeniden kimlik doğrulaması istenir.',
      'Başka kişileri, markaları veya Orbit Sohbet yetkililerini taklit eden kullanıcı adları ve profiller yasaktır.',
    ],
  },
  {
    number: 'Madde 3',
    title: 'Topluluk İlkeleri ve Yasaklı İçerikler',
    paragraphs: [
      'Platform genelinde güvenli ve saygılı bir iletişim ortamı esastır. Aşağıdaki davranış ve içerikler kesinlikle yasaktır:',
    ],
    bullets: [
      'Taciz, tehdit, zorbalık, nefret söylemi, kişisel verilerin izinsiz ifşası (doxxing) ve çocuk istismarına yönelik her türlü içerik.',
      'Spam, flood, sahte çekiliş/dolandırıcılık, kimlik avı (phishing) bağlantıları ve kötü amaçlı yazılım dağıtımı.',
      'Platformun API uç noktalarına, hız sınırlarına veya veritabanı güvenlik kurallarına yetkisiz müdahale girişimleri.',
    ],
  },
  {
    number: 'Madde 4',
    title: 'Kullanıcı İçerikleri ve Fikrî Mülkiyet',
    paragraphs: [
      'Paylaştığınız mesaj, görsel ve ses kayıtlarının mülkiyeti size aittir. Orbit Sohbet’e yalnızca mesajların alıcılara iletilebilmesi ve teknik olarak barındırılabilmesi amacıyla hizmetle sınırlı, münhasır olmayan bir kullanım lisansı tanımış olursunuz; içerik veya hesap silindiğinde bu teknik lisans sona erer.',
      'Orbit Sohbet markası, logosu, arayüz tasarımı ve yazılım altyapısı üzerindeki tüm fikrî ve sınai mülkiyet hakları saklıdır.',
    ],
  },
  {
    number: 'Madde 5',
    title: 'Moderasyon, Raporlama ve Hesap İşlemleri',
    paragraphs: [
      'Sunucu yöneticileri kendi topluluklarında rol tabanlı izinlerle moderasyon uygulayabilir; kullanıcılar da kural ihlallerini uygulama içi güvenlik ve raporlama aracı üzerinden bildirebilir.',
      'Şartların veya mevzuatın ciddi biçimde ihlali hâlinde içerikler kaldırılabilir, hesap geçici olarak askıya alınabilir veya kapatılabilir. Kullanıcılar Hesap Ayarları’ndan hesaplarını devre dışı bırakabilir ya da kalıcı olarak silebilir.',
    ],
  },
  {
    number: 'Madde 6',
    title: 'Hizmet Sürekliliği ve Yasal Sorumluluk',
    paragraphs: [
      'Planlı bakım, altyapı sağlayıcı kesintileri veya mücbir sebepler dışında platformun kesintisiz çalışması için makul teknik özen gösterilir. 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve yürürlükteki emredici mevzuattan doğan vazgeçilmez tüketici hakları her koşulda saklıdır.',
    ],
  },
  {
    number: 'Madde 7',
    title: 'Uygulanacak Hukuk ve İletişim',
    paragraphs: [
      `İşbu Şartlar Türkiye Cumhuriyeti hukukuna tabidir. Güncellemeler https://orbitsohbet.com${ORBIT_TERMS_PATH} adresinde yayımlanır; her türlü soru, telif bildirimi ve itiraz için ${ORBIT_SUPPORT_EMAIL} adresinden bizimle iletişime geçebilirsiniz.`,
    ],
  },
];

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    number: 'Madde 1',
    title: 'Gizlilik Taahhüdümüz ve Veri Sorumlusu',
    paragraphs: [
      `İşbu Gizlilik Politikası, Orbit Sohbet platformunu kullandığınızda işlenen kişisel verilere ilişkin esasları 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca açıklar. Veri sorumlusu ${ORBIT_DATA_CONTROLLER}’dır.`,
      'Orbit Sohbet gizlilik tasarımını esas alır: e-posta ve doğum tarihi gibi özel hesap verileri herkese açık profil alanlarından teknik olarak ayrı tutulur.',
    ],
  },
  {
    number: 'Madde 2',
    title: 'İşlenen Kişisel Veri Kategorileri',
    paragraphs: [
      'Hizmetin sunulabilmesi için yalnızca aşağıdaki veri kategorileri işlenir:',
    ],
    bullets: [
      'Hesap ve Kimlik Verileri: E-posta adresi, doğrulama durumu, kimlik sağlayıcısı (parola veya Google), 13+ yaş doğrulaması için doğum tarihi ve onay zaman damgası.',
      'Profil ve Topluluk Verileri: Benzersiz @kullanıcı_adı, görünen ad, avatar, biyografi, durum bilgisi ve rozetler.',
      'İletişim ve Görüşme Verileri: Sunucu kanalları, DM ve grup sohbeti mesajları/görselleri/sesli notları ile sesli odalar için geçici WebRTC sinyalleşme verileri.',
      'Ayar ve Teknik Veriler: Tema/erişilebilirlik tercihleri, isteğe bağlı web push cihaz tokenı ve güvenlik/hız sınırı kayıtları.',
    ],
  },
  {
    number: 'Madde 3',
    title: 'Açık Profil ve İzole Özel Hesap Ayrımı',
    paragraphs: [
      'Görünen adınız, @kullanıcı_adınız ve avatarınız diğer oturum açmış kullanıcılar tarafından görülebilir. E-posta adresiniz, doğum tarihiniz ve kimlik sağlayıcınız ise yalnızca sizin erişebildiğiniz izole özel hesap belgesinde (private/account) saklanır ve diğer üyelerle paylaşılmaz.',
    ],
  },
  {
    number: 'Madde 4',
    title: 'Altyapı Sağlayıcıları ve Veri Aktarımı',
    paragraphs: [
      'Orbit Sohbet kişisel verilerinizi reklam ağlarına satmaz veya kiralamaz. Kimlik doğrulama, Cloud Firestore veri barındırma ve isteğe bağlı anlık bildirimler Google Firebase altyapısı (orbit-sohbet-d08fe) üzerinden yurt dışı veri merkezlerinde işlenebilir.',
      'GIF arama istekleri doğrudan kullanıcı kimliği paylaşılmadan sunucu vekili üzerinden iletilir; doğrulama ve davet e-postaları yalnızca yapılandırılmış SMTP sunucusu üzerinden gönderilir.',
    ],
  },
  {
    number: 'Madde 5',
    title: 'Veri Güvenliği ve Saklama Esasları',
    paragraphs: [
      'Tüm iletişim HTTPS/TLS şifrelemesi ve katı Firestore güvenlik kuralları ile korunur. Mesaj içerikleri ve ekleri uygulama işlevselliği gereği bulut veritabanında tutulur; uçtan uca şifreleme (E2EE) uygulanmamaktadır.',
      'Veriler hesabınız aktif olduğu sürece saklanır; sesli oda sinyalleri ayrılma sırasında, geçici e-posta OTP kodları en geç 10 dakika içinde silinir.',
    ],
  },
  {
    number: 'Madde 6',
    title: 'Yerel Depolama ve Çerezler',
    paragraphs: [
      'Üçüncü taraf reklam veya siteler arası takip çerezleri kullanılmaz. Tarayıcı yerel depolaması (localStorage, sessionStorage ve IndexedDB) yalnızca aktif oturumun korunması, tema ön yüklemesi ve gönderilmemiş mesaj taslakları için kullanılır.',
    ],
  },
  {
    number: 'Madde 7',
    title: 'KVKK Haklarınız, Yaş Kuralı ve Başvuru',
    paragraphs: [
      '13 yaşından küçük bireylerin hesap oluşturmasına izin verilmez. Hesap Ayarları üzerinden verilerinizi JSON formatında indirebilir veya kalıcı hesap silme işlemini başlatabilirsiniz.',
      `KVKK’nın 11. maddesi kapsamındaki tüm bilgi, düzeltme ve silme talepleriniz için ${ORBIT_SUPPORT_EMAIL} adresinden veri sorumlusuna başvurabilirsiniz.`,
    ],
  },
];

export function LegalModal({ mode, onClose, onNavigatePath }: LegalModalProps) {
  const [activeDoc, setActiveDoc] = useState<LegalDocMode>(mode || 'terms');

  useEffect(() => {
    if (mode) {
      setActiveDoc(mode);
    }
  }, [mode]);

  const isTerms = activeDoc === 'terms';
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS;
  const fullPagePath = isTerms ? ORBIT_TERMS_PATH : ORBIT_PRIVACY_PATH;
  const documentCode = isTerms ? 'ORB-HS-2026' : 'ORB-GP-2026';

  const handleOpenFullPage = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      onNavigatePath &&
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onClose();
      onNavigatePath(fullPagePath);
    }
  };

  return (
    <Modal
      open={Boolean(mode)}
      onClose={onClose}
      size="lg"
      title={isTerms ? 'Orbit Sohbet — Hizmet Şartları' : 'Orbit Sohbet — Gizlilik Politikası'}
      description={`Resmî Özet · Sürüm ${ORBIT_LEGAL_VERSION} · Güncelleme: ${ORBIT_LEGAL_UPDATED_DATE}`}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--orb-text-muted)]">
            <Icon icon={Mail} size="xs" tone="muted" />
            <span>
              Veri Sorumlusu: {ORBIT_DATA_CONTROLLER} · {ORBIT_SUPPORT_EMAIL}
            </span>
          </span>
          <Button variant="primary" size="md" onClick={onClose}>
            Okudum, Kapat
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--orb-divider)]">
          <Tabs
            variant="segmented"
            ariaLabel="Yasal belge seçimi"
            value={activeDoc}
            onChange={(next) => setActiveDoc(next as LegalDocMode)}
            items={[
              { id: 'terms', label: 'Hizmet Şartları' },
              { id: 'privacy', label: 'Gizlilik Politikası' },
            ]}
          />
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono text-[var(--orb-text-muted)]">{documentCode}</span>
            <span aria-hidden="true" className="text-[var(--orb-border-strong)]">
              |
            </span>
            <a
              href={fullPagePath}
              onClick={handleOpenFullPage}
              target={onNavigatePath ? undefined : '_blank'}
              rel={onNavigatePath ? undefined : 'noopener noreferrer'}
              className="inline-flex items-center gap-1 font-semibold text-[var(--orb-accent-text)] hover:underline underline-offset-4"
            >
              <span>Tam Metin</span>
              <Icon icon={ExternalLink} size="xs" />
            </a>
          </div>
        </div>

        <div className="divide-y divide-[var(--orb-divider)]">
          {sections.map((section) => (
            <section key={section.number} className="py-4 first:pt-1 last:pb-1 space-y-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wide text-[var(--orb-accent-text)] shrink-0">
                  {section.number}
                </span>
                <h3 className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  {section.title}
                </h3>
              </div>

              {section.paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-[13px] text-[var(--orb-text-secondary)] leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}

              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-1 pt-0.5 pl-4 list-disc text-[13px] text-[var(--orb-text-muted)] leading-relaxed">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bIdx}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </Modal>
  );
}
