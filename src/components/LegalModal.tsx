import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Mail, ShieldCheck } from 'lucide-react';
import { Button, Icon, Modal, Tabs } from '../design-system';
import { ORBIT_PRIVACY_PATH, ORBIT_TERMS_PATH } from '../lib/orbitLegalContent';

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
      'İşbu Hizmet Koşulları ("Koşullar"), Orbit topluluk ve iletişim platformunu ("Orbit" veya "Platform") kullanan gerçek kişiler ("Kullanıcı") ile Orbit Platform Yönetimi arasında platformun kullanımına ilişkin hak ve yükümlülükleri düzenler.',
      'Orbit; kullanıcılara sunucu ve kanal oluşturma, metin mesajlaşması, sesli oda iletişimi, medya paylaşımı, direkt mesajlaşma (DM), rol tabanlı moderasyon ve profil özelleştirme imkânı sunan gerçek zamanlı bir iletişim hizmeti sağlar.',
    ],
  },
  {
    number: 'Madde 2',
    title: 'Hesap Oluşturma, Yaş Sınırı ve Hesap Güvenliği',
    paragraphs: [
      'Orbit hesabı oluşturabilmek için en az 13 yaşında olmanız ve yürürlükteki yerel mevzuata göre dijital hizmetlere onay verebilecek yaş sınırını karşılamanız gerekir. Reşit olmayan kullanıcıların platformu yasal temsilci gözetiminde kullanması önerilir.',
    ],
    bullets: [
      'Kayıt sırasında doğru, güncel ve size ait bir e-posta adresi, görünen ad ve benzersiz bir @kullanıcı_adı belirlemeniz gerekir.',
      'Hesap güvenliğiniz ve şifrenizin gizliliği münhasıran sizin sorumluluğunuzdadır. Yetkisiz erişim şüphesinde şifrenizi derhal güncellemeniz gerekir.',
      'Doğrulanmış e-posta adresi, sunuculara katılma, profil oluşturma ve güvenlik bildirimleri için zorunludur.',
      'Başka kişi, kurum veya Orbit yetkililerini taklit eden kullanıcı adları veya profiller önceden bildirim yapılmaksızın kaldırılabilir.',
    ],
  },
  {
    number: 'Madde 3',
    title: 'Topluluk İlkeleri ve Yasaklanan Davranışlar',
    paragraphs: [
      'Orbit, tüm toplulukların güvenli, saygılı ve düzenli bir iletişim ortamında buluşmasını hedefler. Platformu kullanırken aşağıda sayılan eylemlerde bulunmamayı kabul edersiniz:',
    ],
    bullets: [
      'Diğer kullanıcılara yönelik taciz, tehdit, nefret söylemi, zorbalık, kişisel verilerin izinsiz ifşası (doxxing) veya cinsel istismar içeriği paylaşmak.',
      'Spam, toplu istenmeyen mesaj (flood), otomatik baskın (raid) araçları, kötü amaçlı yazılım veya kimlik avı (phishing) bağlantıları dağıtmak.',
      'Platformun API, güvenlik kuralları, hız sınırları (rate limit) veya kimlik doğrulama mekanizmalarını atlatmaya çalışmak.',
      'Yürürlükteki yasalar uyarınca suç teşkil eden içerikler üretmek, paylaşmak veya fikri mülkiyet haklarını ihlal etmek.',
    ],
  },
  {
    number: 'Madde 4',
    title: 'Kullanıcı İçerikleri ve Lisans Hakkı',
    paragraphs: [
      'Platformda paylaştığınız mesajlar, görseller, ses kayıtları, özel emojiler, sunucu açıklamaları ve profil içeriklerinin ("Kullanıcı İçeriği") tüm mülkiyet hakları size aittir.',
      'Orbit’in hizmeti teknik olarak sunabilmesi, mesajlarınızı ilgili sunucu veya sohbet katılımcılarına iletebilmesi, önbelleğe alabilmesi ve moderasyon taleplerini inceleyebilmesi amacıyla, yalnızca hizmetin yürütülmesiyle sınırlı olmak üzere dünya çapında, münhasır olmayan ve telifsiz bir barındırma ve görüntüleme lisansı tanımış olursunuz. İçeriğinizi veya hesabınızı sildiğinizde bu lisans yürürlükten kalkar.',
    ],
  },
  {
    number: 'Madde 5',
    title: 'Sunucu Yönetimi, Moderasyon ve Güvenlik Raporları',
    paragraphs: [
      'Her sunucunun kuralları ve rol yapısı ilgili sunucu sahibi ve yetkilendirdiği yöneticiler tarafından belirlenir. Sunucu yöneticileri, Orbit genel ilkelerine aykırı olmamak kaydıyla kanal izinlerini düzenleyebilir, yavaş mod uygulayabilir veya üyeleri sunucudan çıkarabilir.',
      'Kullanıcılar, Platform içindeki güvenlik ve raporlama araçlarını kullanarak kural ihlallerini Orbit Güvenlik Ekibi’ne iletebilir. Kötü niyetli veya asılsız raporlama yapılması halinde raporlama yetkisi kısıtlanabilir.',
    ],
  },
  {
    number: 'Madde 6',
    title: 'Fikri Mülkiyet Hakları',
    paragraphs: [
      'Orbit adı, logosu, yörünge simgeleri, arayüz tasarımı, tasarım sistemi bileşenleri, kaynak kodları ve yazılıma ilişkin tüm fikri ve sınai mülkiyet hakları Orbit Platformu’na aittir. Yazılı izin olmaksızın kopyalanamaz, tersine mühendisliğe tabi tutulamaz veya ticari amaçla çoğaltılamaz.',
    ],
  },
  {
    number: 'Madde 7',
    title: 'Hizmet Sürekliliği ve Sorumluluk Sınırı',
    paragraphs: [
      'Orbit, yüksek erişilebilirlik sağlamak için sürekli bakım ve geliştirme çalışmaları yürütür; ancak teknik bakım, altyapı sağlayıcı kesintileri veya mücbir sebepler nedeniyle geçici erişim kesintileri yaşanabilir.',
      'Platform ve beta dönemindeki özellikler "olduğu gibi" sunulmaktadır. Yasaların izin verdiği azami ölçüde Orbit; kullanıcılar tarafından oluşturulan içeriklerden, harici bağlantılardan veya dolaylı veri/itibar kayıplarından sorumlu tutulamaz.',
    ],
  },
  {
    number: 'Madde 8',
    title: 'Hesabın Askıya Alınması ve Fesih',
    paragraphs: [
      'İşbu Koşulların ciddi veya tekrarlanan şekilde ihlal edilmesi durumunda Orbit, ilgili içeriği kaldırma, hesabı geçici olarak askıya alma veya kalıcı olarak sonlandırma hakkını saklı tutar.',
      'Kullanıcılar diledikleri zaman Hesap Ayarları menüsü üzerinden hesaplarını devre dışı bırakabilir veya hesap ve profil verilerinin kalıcı olarak silinmesini talep edebilir.',
    ],
  },
  {
    number: 'Madde 9',
    title: 'Güncellemeler ve İletişim',
    paragraphs: [
      'Orbit, hizmet geliştirmeleri veya yasal düzenlemeler doğrultusunda bu Koşulları güncelleyebilir. Esaslı değişiklikler platform içi duyurular veya kayıtlı e-posta adresi aracılığıyla bildirilir.',
      'Hizmet Koşulları ile ilgili tüm resmi bildirim ve sorularınız için orbitdestek@gmail.com adresi üzerinden bize ulaşabilirsiniz.',
    ],
  },
];

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    number: 'Madde 1',
    title: 'Gizlilik Taahhüdümüz ve Kapsam',
    paragraphs: [
      'İşbu Gizlilik Politikası, Orbit platformunu kullandığınızda hangi kişisel verilerin toplandığını, bu verilerin nasıl işlendiğini, kimlerle hangi sınırlı koşullar altında paylaşıldığını ve verileriniz üzerindeki kontrol haklarınızı şeffaf biçimde açıklar.',
      'Orbit, gizlilik tasarımını (Privacy by Design) esas alır: kimlik ve iletişim bilgileriniz herkese açık profil verilerinizden teknik olarak ayrı tutulur.',
    ],
  },
  {
    number: 'Madde 2',
    title: 'Toplanan Kişisel Veri Kategorileri',
    paragraphs: [
      'Platformu kullanabilmeniz için yalnızca hizmetin sunulmasıyla doğrudan bağlantılı aşağıdaki veriler işlenir:',
    ],
    bullets: [
      'Kimlik ve Hesap Bilgileri: E-posta adresi, doğrulama durumu, şifre özeti (Firebase Auth tarafından tek yönlü güvenli biçimde saklanır) veya Google ile girişte temel kimlik belirteci, doğum tarihi (13+ yaş doğrulaması için) ve kayıt/onay zaman damgaları.',
      'Profil ve Görünüm Verileri: Görünen ad, benzersiz @kullanıcı_adı, avatar seçimi, hakkınızda metni, durum bilgisi, rozetler ve görsel profil tercihleri.',
      'İletişim ve Topluluk Verileri: Üyesi olduğunuz sunucular, kanal ve direkt mesaj metinleri, mesaj tepkileri, sesli oda durum bilgileri, yer imleri ve güvenlik raporları.',
      'Uygulama Tercihleri: Tema seçimi, bildirim tercihleri, erişilebilirlik ayarları (hareket azaltma, yüksek kontrast) ve ses cihazı yapılandırmaları.',
    ],
  },
  {
    number: 'Madde 3',
    title: 'Verilerin İşlenme Amaçları',
    paragraphs: [
      'Toplanan verileriniz yalnızca aşağıdaki meşru amaçlar doğrultusunda işlenir:',
    ],
    bullets: [
      'Hesabınızın oluşturulması, e-posta doğrulamasının yapılması ve güvenli oturum açma işlemlerinin yürütülmesi.',
      'Sunucu ve direkt mesajlaşma kanallarında gerçek zamanlı iletişimin sağlanması.',
      'Spam, yetkisiz erişim, kural ihlali ve kötüye kullanımın önlenmesine yönelik güvenlik kontrollerinin uygulanması.',
      'Tema, gizlilik ve bildirim ayarlarınızın cihazlarınız ve oturumlarınız arasında tutarlı biçimde korunması.',
    ],
  },
  {
    number: 'Madde 4',
    title: 'Herkese Açık Profil ve Gizli Hesap Ayrımı',
    paragraphs: [
      'Orbit mimarisi, hassas hesap verilerini diğer kullanıcılardan kesin olarak izole eder:',
    ],
    bullets: [
      'E-posta adresiniz, doğum tarihiniz, kimlik sağlayıcınız ve davet kodu bilginiz yalnızca sizin erişebildiğiniz özel hesap kaydında (private/account) saklanır; diğer Orbit üyeleriyle asla paylaşılmaz.',
      'Görünen adınız, @kullanıcı_adınız, avatarınız ve çevrimiçi durumunuz yalnızca kimliği doğrulanmış ve oturum açmış kullanıcıların topluluk içinde sizi tanıyabilmesi amacıyla gösterilir.',
      'Diğer kullanıcılar için yazdığınız kişisel notlar, engelleme ve yoksayma tercihleri yalnızca size özeldir.',
    ],
  },
  {
    number: 'Madde 5',
    title: 'Altyapı Sağlayıcıları ve Veri Paylaşımı',
    paragraphs: [
      'Orbit, kişisel verilerinizi reklam ağlarına, veri simsarlarına veya üçüncü taraf pazarlama şirketlerine satmaz, kiralamaz ve ticari amaçla devretmez.',
      'Hizmetin teknik olarak işletilebilmesi için kimlik doğrulama ve gerçek zamanlı veritabanı altyapısı Google Firebase üzerinde barındırılır; isteğe bağlı sistem veya davet e-postaları yalnızca yapılandırılmış SMTP sunucusu üzerinden iletilir. Yasal zorunluluk halleri dışında resmi makam talepleri yalnızca yürürlükteki hukuka uygunluk denetimi sonrası karşılanır.',
    ],
  },
  {
    number: 'Madde 6',
    title: 'Veri Güvenliği ve Saklama Süresi',
    paragraphs: [
      'Orbit ile cihazınız arasındaki tüm veri trafiği HTTPS/TLS aktarım güvenliği ile iletilir. Veritabanı erişimleri Firebase güvenlik kurallarıyla sınırlandırılmıştır; hiçbir kullanıcı başka bir kullanıcının özel hesap kaydına, ayarlarına veya kişisel notlarına erişemez. Sunucu kanalı ve direkt mesaj metinleri ile ekleri uygulama işlevselliği gereği veritabanında saklanır (uçtan uca şifreli değildir).',
      'Verileriniz, hesabınız aktif olduğu sürece saklanır. Hesabınızı sildiğinizde Firebase Auth kullanıcı kaydınız, kullanıcı profiliniz, özel hesap kaydınız, ayarlarınız ve @kullanıcı_adı rezervasyonunuz silinir; geçmişte paylaşılmış mesaj ve güvenlik raporlarının kapsamı tam Gizlilik Politikası metninde açıklanmıştır.',
    ],
  },
  {
    number: 'Madde 7',
    title: 'Yerel Depolama (Local Storage) ve Oturum Verileri',
    paragraphs: [
      'Orbit, yalnızca kimlik doğrulama oturumunuzun sürdürülmesi, kayıt adımları arasındaki taslak bilgilerinin korunması ve arayüz tema/erişilebilirlik tercihlerinin hızlı yüklenmesi için tarayıcı yerel depolaması ve oturum belirteçlerini kullanır. Üçüncü taraf reklam takip çerezleri kullanılmaz.',
    ],
  },
  {
    number: 'Madde 8',
    title: 'Kullanıcı Hakları ve Kontrol Seçenekleri',
    paragraphs: [
      '6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) ve uluslararası veri koruma ilkeleri kapsamında aşağıdaki haklara sahipsiniz:',
    ],
    bullets: [
      'Hakkınızda işlenen verileri Hesap ve Gizlilik Ayarları üzerinden görüntüleme ve güncelleme.',
      'Direkt mesaj gizliliği, arkadaşlık isteği sınırları, etkinlik durumu görünürlüğü ve kullanıcı adıyla bulunabilirlik ayarlarını dilediğiniz zaman değiştirme.',
      'Hesabınızı geçici olarak devre dışı bırakma veya tüm hesap verilerinizi kalıcı olarak silme.',
      'Veri silme, düzeltme veya bilgi edinme talepleriniz için resmi destek kanalına başvurma.',
    ],
  },
  {
    number: 'Madde 9',
    title: 'Çocukların Gizliliği ve İletişim',
    paragraphs: [
      'Orbit, 13 yaşından küçük bireylere yönelik değildir ve bilerek 13 yaş altı kullanıcılardan kişisel veri toplamaz. Bu yaş sınırının altında bir hesabın tespit edilmesi halinde ilgili kayıt derhal kapatılır ve veriler silinir.',
      'Gizlilik Politikamız, veri güvenliği uygulamalarımız veya yasal haklarınızla ilgili tüm sorularınız için orbitdestek@gmail.com adresi üzerinden bizimle iletişime geçebilirsiniz.',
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

  return (
    <Modal
      open={Boolean(mode)}
      onClose={onClose}
      size="lg"
      title={isTerms ? 'Orbit Hizmet Koşulları' : 'Orbit Gizlilik Politikası'}
      description="Resmi Platform Metni · Sürüm 2.0 · Güncelleme: 11 Aralık 2026"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--orb-text-muted)]">
            <Icon icon={Mail} size="xs" tone="muted" />
            <span>Resmi İletişim: orbitdestek@gmail.com</span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={fullPagePath}
              onClick={(e) => {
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
              }}
              target={onNavigatePath ? undefined : '_blank'}
              rel={onNavigatePath ? undefined : 'noopener noreferrer'}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold bg-[var(--orb-bg-dock)] text-[var(--orb-text-primary)] border border-[var(--orb-border-strong)] hover:bg-[var(--orb-bg-hover)] transition-colors"
            >
              <Icon icon={ExternalLink} size="xs" />
              <span>Resmî Sayfada Aç</span>
            </a>
            <Button variant="primary" size="md" onClick={onClose}>
              Okudum, Kapat
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--orb-divider)]">
          <Tabs
            variant="segmented"
            ariaLabel="Yasal belge seçimi"
            value={activeDoc}
            onChange={(next) => setActiveDoc(next as LegalDocMode)}
            items={[
              { id: 'terms', label: 'Hizmet Koşulları' },
              { id: 'privacy', label: 'Gizlilik Politikası' },
            ]}
          />
          <div className="flex items-center gap-2 text-xs text-[var(--orb-text-muted)] font-mono">
            <Icon icon={isTerms ? FileText : ShieldCheck} size="xs" tone="accent" />
            <span>{isTerms ? 'ORB-HK-2026' : 'ORB-GP-2026'}</span>
          </div>
        </div>

        <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] p-4 text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>
            {isTerms
              ? 'Bu pencere Hizmet Şartlarının özetini sunar. Tüm 28 maddelik kapsamlı resmî metin için ilgili sayfayı açabilirsiniz.'
              : 'Bu pencere Gizlilik Politikasının özetini sunar. Tüm 26 maddelik kapsamlı KVKK ve veri koruma metni için ilgili sayfayı açabilirsiniz.'}
          </span>
          <a
            href={fullPagePath}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--orb-accent-text)] hover:underline underline-offset-4"
          >
            <span>Tam Metin</span>
            <Icon icon={ExternalLink} size="xs" />
          </a>
        </div>

        <div className="space-y-4">
          {sections.map((section) => (
            <section
              key={section.number}
              className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)]/60 border border-[var(--orb-border-subtle)] p-4 sm:p-5 space-y-2.5"
            >
              <div className="flex items-baseline gap-2.5">
                <span className="text-xs font-mono font-semibold text-[var(--orb-accent-text)] shrink-0">
                  {section.number}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-[var(--orb-text-primary)]">
                  {section.title}
                </h3>
              </div>

              {section.paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-xs sm:text-sm text-[var(--orb-text-primary)]/90 leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}

              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-1.5 pt-1 pl-4 list-disc text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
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
