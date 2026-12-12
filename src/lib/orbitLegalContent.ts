export type OrbitLegalDocType = 'privacy' | 'terms';

export interface OrbitLegalSubsection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface OrbitLegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  subsections?: OrbitLegalSubsection[];
  callout?: {
    tone: 'info' | 'warning';
    title: string;
    body: string;
  };
}

export interface OrbitLegalFactRow {
  label: string;
  value: string;
}

export interface OrbitLegalDocument {
  type: OrbitLegalDocType;
  code: string;
  path: string;
  canonicalUrl: string;
  pageTitle: string;
  seoTitle: string;
  seoDescription: string;
  badgeLabel: string;
  lastUpdated: string;
  effectiveDate: string;
  version: string;
  leadSummary: string;
  identityFacts: OrbitLegalFactRow[];
  sections: OrbitLegalSection[];
}

export const ORBIT_PRIVACY_PATH = '/gizlilik-politikasi';
export const ORBIT_TERMS_PATH = '/hizmet-sartlari';

/**
 * Orbit Yasal Sayfalar Yapılandırması
 * Aşağıdaki sabitleri kendi bilgilerinizle tek noktadan güncelleyebilirsiniz.
 * İsteğe bağlı kurumsal alanlar null bırakıldığında canlı sayfalarda gizlenir.
 */
export const ORBIT_DATA_CONTROLLER = 'Bilal Baltacı';
export const ORBIT_SERVICE_STATUS = 'Canlı Sürüm (Genel Yayın)';
export const ORBIT_SUPPORT_EMAIL = 'orbitdestek@gmail.com';
export const ORBIT_KVKK_EMAIL = 'orbitdestek@gmail.com';
export const ORBIT_LEGAL_EMAIL = 'orbitdestek@gmail.com';
export const ORBIT_SECURITY_EMAIL = 'orbitdestek@gmail.com';
export const ORBIT_POSTAL_ADDRESS =
  'Yazılı başvuru ve tebligat talebi üzerine e-posta yoluyla paylaşılır';
export const ORBIT_GOVERNING_JURISDICTION =
  'Türkiye Cumhuriyeti’nde hukuken yetkili mahkemeler ve icra daireleri';
export const ORBIT_FIRESTORE_REGION =
  'Avrupa Birliği veya Amerika Birleşik Devletleri bölgelerindeki Google Cloud veri merkezleri';
export const ORBIT_LEGAL_UPDATED_DATE = '11 Aralık 2026';
export const ORBIT_LEGAL_VERSION = '2.0';

// İsteğe bağlı kurumsal alanlar (resmî işletme açıldığında doldurulabilir)
export const ORBIT_COMPANY_TITLE: string | null = null;
export const ORBIT_MERSIS_OR_TAX_ID: string | null = null;
export const ORBIT_KEP_ADDRESS: string | null = null;
export const ORBIT_CONTACT_PHONE: string | null = null;

const RESOLVED_OPERATOR_LABEL = ORBIT_COMPANY_TITLE
  ? `${ORBIT_DATA_CONTROLLER} (${ORBIT_COMPANY_TITLE})`
  : ORBIT_DATA_CONTROLLER;

export const PRIVACY_POLICY_DOCUMENT: OrbitLegalDocument = {
  type: 'privacy',
  code: 'ORB-GP-2026',
  path: ORBIT_PRIVACY_PATH,
  canonicalUrl: `https://orbitsohbet.com${ORBIT_PRIVACY_PATH}`,
  pageTitle: 'Gizlilik Politikası',
  seoTitle: 'Orbit Gizlilik Politikası | Resmî',
  seoDescription:
    'Orbit Sohbet topluluk ve iletişim platformunun 6698 sayılı KVKK ve uygulanabilir veri koruma ilkeleri kapsamındaki resmî Gizlilik Politikası.',
  badgeLabel: 'Resmî Hukuk & Veri Koruma Metni',
  lastUpdated: ORBIT_LEGAL_UPDATED_DATE,
  effectiveDate: ORBIT_LEGAL_UPDATED_DATE,
  version: ORBIT_LEGAL_VERSION,
  leadSummary:
    'Bu Gizlilik Politikası; Orbit Sohbet platformunu web tarayıcısı veya desteklenen istemci görünümleri üzerinden kullandığınızda hangi kişisel verilerin işlendiğini, bu verilerin teknik olarak nasıl ayrıştırıldığını, Firebase ve üçüncü taraf altyapı bileşenlerinin rolünü ve 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamındaki haklarınızı şeffaf biçimde açıklar.',
  identityFacts: [
    { label: 'Platform', value: 'Orbit Sohbet (orbitsohbet.com)' },
    { label: 'Veri Sorumlusu', value: RESOLVED_OPERATOR_LABEL },
    { label: 'Hizmet Statüsü', value: ORBIT_SERVICE_STATUS },
    { label: 'KVKK & Gizlilik İletişimi', value: ORBIT_KVKK_EMAIL },
    ...(ORBIT_KEP_ADDRESS ? [{ label: 'KEP Adresi', value: ORBIT_KEP_ADDRESS }] : []),
    ...(ORBIT_MERSIS_OR_TAX_ID
      ? [{ label: 'MERSİS / Vergi No', value: ORBIT_MERSIS_OR_TAX_ID }]
      : []),
    { label: 'Yasal Çerçeve', value: '6698 sayılı KVKK ve ilgili ölçüde GDPR' },
    { label: 'Yürürlük & Sürüm', value: `${ORBIT_LEGAL_UPDATED_DATE} · Sürüm ${ORBIT_LEGAL_VERSION}` },
  ],
  sections: [
    {
      id: 'bolum-1',
      number: '1',
      title: 'Amaç ve Kapsam',
      paragraphs: [
        'İşbu Gizlilik Politikası, Orbit Sohbet topluluk ve iletişim platformunun ("Orbit Sohbet" veya "Platform") https://orbitsohbet.com alan adı ve ilişkili uygulama arayüzleri üzerinden sunduğu metin kanalları, doğrudan mesajlaşma (DM), grup sohbetleri, sesli iletişim odaları, ekran paylaşımı, profil özelleştirme ve sunucu yönetimi hizmetlerinden yararlanan gerçek kişilere ("Kullanıcı") ait kişisel verilerin işlenmesine ilişkin usul ve esasları düzenler.',
        'Bu politika; 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK"), ikincil düzenlemeler ve kullanıcıların bulunduğu yargı alanına göre uygulanabilir olduğu ölçüde Avrupa Birliği Genel Veri Koruma Tüzüğü ("GDPR") ilkeleri göz önünde bulundurularak hazırlanmıştır. Metin, Orbit Sohbet’in mevcut teknik mimarisi ve fiilen çalışan özellikleri esas alınarak kaleme alınmıştır; platformda aktif olarak uygulanmayan hiçbir teknik süreç varmış gibi gösterilmez.',
      ],
    },
    {
      id: 'bolum-2',
      number: '2',
      title: 'Veri Sorumlusu ve İletişim Bilgileri',
      paragraphs: [
        '6698 sayılı KVKK uyarınca kişisel verileriniz, https://orbitsohbet.com alan adı üzerinden genel yayında sunulan platformun veri sorumlusu Bilal Baltacı tarafından hukuka ve dürüstlük kurallarına uygun, belirli, açık ve meşru amaçlar için işlenmektedir. Tüm gizlilik, veri koruma ve KVKK m.11 başvuruları aşağıdaki resmî iletişim kanalları üzerinden kabul edilmektedir:',
      ],
      bullets: [
        `Veri Sorumlusu: ${RESOLVED_OPERATOR_LABEL} (orbitsohbet.com)`,
        `Resmî KVKK ve Veri Koruma E-postası: ${ORBIT_KVKK_EMAIL}`,
        `Teknik Destek E-postası: ${ORBIT_SUPPORT_EMAIL}`,
        `Yazılı Başvuru / Adres Bilgisi: ${ORBIT_POSTAL_ADDRESS}`,
        ...(ORBIT_MERSIS_OR_TAX_ID ? [`MERSİS / Vergi No: ${ORBIT_MERSIS_OR_TAX_ID}`] : []),
        ...(ORBIT_KEP_ADDRESS ? [`Kayıtlı Elektronik Posta (KEP): ${ORBIT_KEP_ADDRESS}`] : []),
        ...(ORBIT_CONTACT_PHONE ? [`İletişim Telefonu: ${ORBIT_CONTACT_PHONE}`] : []),
      ],
    },
    {
      id: 'bolum-3',
      number: '3',
      title: 'İşlenen Kişisel Veri Kategorileri',
      paragraphs: [
        'Orbit Sohbet üzerinde yalnızca iletişim ve topluluk hizmetlerinin teknik olarak sunulabilmesi için gerekli olan aşağıdaki kişisel veri kategorileri işlenir:',
      ],
      bullets: [
        'Kimlik ve Hesap Verileri: E-posta adresi, e-posta doğrulama durumu, doğum tarihi bilgisi, kimlik doğrulama sağlayıcısı (e-posta/şifre veya Google), davet kodu kaydı ve sözleşme onay zaman damgası.',
        'Profil ve Topluluk Görünüm Verileri: Benzersiz @kullanıcı_adı, görünen ad, biyografi, zamirler (pronouns), avatar seçimi veya yüklenen özel profil/kapak görselleri, çevrimiçi durum bilgisi, özel durum metni ve kullanıcı profil bağlantıları.',
        'İletişim ve İçerik Verileri: Sunucu kanalları, alt konular (thread), doğrudan mesajlar (DM) ve grup sohbetlerinde paylaşılan metinler, emojiler, çıkartmalar, tepkiler, yanıt referansları, sesli mesajlar ve görsel ekler.',
        'Görsel-İşitsel ve Sinyalleşme Verileri: Sesli odalara veya birebir/grup aramalarına katılımda WebRTC sinyalleşme verileri (SDP/ICE), mikrofon/susturma/konuşma durumu ve ekran paylaşımı durumu.',
        'İşlem Güvenliği ve Moderasyon Verileri: Güvenlik ve ihlal raporları, engelleme/yoksayma tercihleri, sunucu rolleri, API hız sınırı (rate limit) sayaçları ve kullanıcı geri bildirim kayıtları.',
        'Uygulama Tercihleri ve Teknik Cihaz Bilgileri: Tema, yazı tipi, sohbet görünümü, erişilebilirlik ve gizlilik ayarları, isteğe bağlı web push cihaz tokenı, tarayıcı kullanıcı aracısı (User-Agent) ve yerel depolama taslakları.',
      ],
    },
    {
      id: 'bolum-4',
      number: '4',
      title: 'Hesap ve Profil Bilgileri',
      paragraphs: [
        'Orbit Sohbet veritabanı mimarisi, hassas hesap bilgilerini diğer kullanıcıların görebildiği profil alanlarından teknik olarak ayırır (izole hesap tasarımı):',
      ],
      bullets: [
        'Kamuya Açık Üye Profili (users/{uid}): Diğer oturum açmış Orbit Sohbet kullanıcılarının sizi tanıyabilmesi ve iletişim kurabilmesi için benzersiz @kullanıcı_adı, görünen ad, seçilen veya yüklenen avatar, kapak görseli/stili, biyografi, zamirler, çevrimiçi/boşta/rahatsız etmeyin/görünmez durumu, özel durum metni, erken dönem/kurucu üyelik rozeti, sunucu etiketi, profil bağlantıları ve hesap oluşturma/güncelleme zaman damgaları tutulur.',
        'İzole Özel Hesap Kaydı (users/{uid}/private/account): E-posta adresiniz, doğum tarihi bilginiz, kimlik doğrulama yönteminiz (password veya google), varsa davet kodunuz ve Hizmet Şartları onay zaman damganız yalnızca kendi hesabınız tarafından okunabilen özel alt belgede saklanır. Diğer Orbit Sohbet üyeleri veya sunucu yöneticileri bu kayda erişemez.',
        'Kullanıcı Adı Rezervasyonu (usernames/{username}): Benzersiz @kullanıcı_adı eşleşmesi için küçük harfli kullanıcı adınız ve kullanıcı kimliğiniz (UID) indekslenir.',
        'Kişisel Notlar ve Engelleme Kayıtları (users/{uid}/notes/{targetUid}): Başka üyeler hakkında tuttuğunuz kişisel notlar, arkadaşlık, yoksayma ve engelleme işaretleri yalnızca sizin hesabınıza özeldir.',
      ],
    },
    {
      id: 'bolum-5',
      number: '5',
      title: 'Kimlik Doğrulama ve Oturum Verileri',
      paragraphs: [
        'Orbit Sohbet, kimlik doğrulama altyapısı olarak Google Firebase Authentication hizmetini kullanır. E-posta ve şifre ile kayıt veya giriş işlemlerinde parolanız düz metin olarak Orbit Sohbet tarafından görülmez ve veritabanında saklanmaz; kimlik doğrulama ve parola özetleme işlemleri Firebase Authentication tarafından yönetilir.',
        'Google ile Devam Et seçeneği kullanıldığında, yalnızca Google hesabınızın temel e-posta adresi, görünen adı ve profil fotoğrafı URL’si (email ve profile kapsamları) oturum açma ve profil ön kurulumu amacıyla alınır.',
        'E-posta doğrulama sürecinde Firebase doğrulama bağlantısı veya sunucuda SMTP yapılandırılmışsa 6 haneli tek kullanımlık doğrulama kodu (OTP) gönderilir. Sunucu tarafında üretilen 6 haneli doğrulama kodları, HMAC-SHA256 özeti alınarak yalnızca geçici sunucu belleğinde en fazla 10 dakika ve azami 5 deneme hakkıyla tutulur; doğrulama tamamlandığında veya süre dolduğunda bellekten silinir.',
        'Sunucu API uç noktalarına yapılan yetkili isteklerde Firebase ID Token (Bearer jetonu) doğrulanır; bu sayede yalnızca doğrulanmış oturum sahiplerinin ilgili işlemleri gerçekleştirmesi sağlanır.',
      ],
    },
    {
      id: 'bolum-6',
      number: '6',
      title: 'Mesajlar ve İletişim İçerikleri',
      paragraphs: [
        'Sunucu metin/duyuru/forum/medya kanallarında, alt konularda (thread), iki taraflı doğrudan mesajlarda (DM) ve en fazla 25 üyeli grup sohbetlerinde gönderdiğiniz mesaj metinleri, yanıt bağlantıları, bahsetmeler (@mention), emojiler, tepkiler ve spoiler işaretleri, mesajların ilgili alıcılara gerçek zamanlı iletilmesi ve geçmişin görüntülenmesi amacıyla Cloud Firestore üzerinde saklanır.',
        'Doğrudan mesajlar ve grup sohbetleri yalnızca ilgili sohbetin katılımcıları (participantUids / memberUids) tarafından erişilebilecek şekilde veritabanı güvenlik kurallarıyla sınırlandırılmıştır. Bir mesajı sildiğinizde ilgili mesaj belgesi kaldırılır; bir mesajı düzenlediğinizde güncellenmiş içerik ve düzenleme zaman damgası kaydedilir.',
        'Kullanıcıların kendi kolaylığı için oluşturduğu mesaj yer imleri (bookmarks) ve mesaj hatırlatıcıları (reminders) yalnızca ilgili kullanıcının kendi alt koleksiyonunda saklanır.',
      ],
    },
    {
      id: 'bolum-7',
      number: '7',
      title: 'Fotoğraf, Video ve Dosyalar',
      paragraphs: [
        'Orbit Sohbet’in mevcut sürümünde medya paylaşımı yalnızca desteklenen görsel formatları (PNG, JPG, WEBP, GIF) ve sesli mesaj kayıtları ile sınırlıdır:',
      ],
      bullets: [
        'Görsel ve Hareketli GIF Paylaşımı: Profil fotoğrafı, kapak görseli, sunucu simgesi, özel emoji, sohbet duvar kâğıdı veya mesaj eki olarak seçilen görseller, kullanıcının tarayıcısında (HTML5 Canvas) boyutlandırılıp sıkıştırıldıktan sonra belirlenen karakter/boyut sınırları içinde (mesaj ekleri yaklaşık 240–320 KB veri URL sınırı; avatar ve kapaklar için benzer sıkıştırılmış Data URL sınırları) işlenir ve ilgili belgeye kaydedilir.',
        'Sesli Mesajlar: Kanal, DM veya grup sohbetlerinde tarayıcı mikrofonu üzerinden kaydedilen sesli mesajlar (en fazla 60 saniye, webm/opus veya mp4 formatında, ses dalgası formu dizisiyle birlikte) istemcide Data URL olarak kodlanır ve mesaj ekine eklenir.',
        'Genel Dosya ve Video Yükleme Durumu: Mevcut Orbit Sohbet altyapısında PDF, arşiv veya serbest belge yükleme ya da sunucuya ham video dosyası yükleme/barındırma özelliği bulunmamaktadır. Video aktarımı yalnızca aşağıdaki bölümde açıklanan gerçek zamanlı WebRTC ekran paylaşımı sırasında canlı akış olarak gerçekleşir.',
      ],
    },
    {
      id: 'bolum-8',
      number: '8',
      title: 'Sesli ve Görüntülü Görüşmeler',
      paragraphs: [
        'Sunucu sesli odaları, birebir DM sesli/görüntülü görüşmeleri ve grup aramaları gerçek zamanlı WebRTC (RTCPeerConnection) teknolojisi üzerinden yürütülür.',
        'Görüşme kurulabilmesi için odadaki katılımcıların geçici durumu (ekran paylaşımı, mikrofon susturma, sağırlaştırma, konuşma göstergesi ve katılım zamanı) ile bağlantı kurulumuna yarayan SDP teklif/yanıt ve ICE aday bilgileri Firestore üzerindeki rtcRooms koleksiyonunda sinyalleşme amacıyla işlenir. Odadan çıkıldığında katılımcı kaydı ve ilgili sinyaller temizlenir.',
        'WebRTC bağlantılarının NAT/güvenlik duvarı arkasında kurulabilmesi için STUN sunucuları (varsayılan olarak Google STUN sunucuları: stun.l.google.com:19302, stun1.l.google.com:19302 veya sunucu ortamında tanımlı STUN/TURN sunucuları) kullanılır. Ekran paylaşımı özelliği tarayıcının getDisplayMedia API’si aracılığıyla yalnızca kullanıcının açık seçimi ve izniyle başlatılır. Orbit Sohbet, canlı sesli görüşmeleri veya ekran paylaşımlarını sunucularında kaydetmez veya arşivlemez.',
      ],
    },
    {
      id: 'bolum-9',
      number: '9',
      title: 'Teknik Veriler, Cihaz ve Bağlantı Bilgileri',
      paragraphs: [
        'Platformun güvenli, istikrarlı ve kötüye kullanıma karşı dayanıklı biçimde çalışması için aşağıdaki teknik veriler işlenebilir:',
      ],
      bullets: [
        'Sunucu Bağlantı ve Hız Sınırı Kayıtları: API isteklerinde kötüye kullanımı önlemek amacıyla bellek içi hız sınırı (rate limit) kontrolü uygulanır; standart web barındırma/sunucu katmanında bağlantı güvenliği için geçici istek metaverileri işlenebilir.',
        'Web Push Bildirim Verileri: Kullanıcının tarayıcı bildirim izni vermesi ve sunucuda Web Push (VAPID) anahtarının yapılandırılmış olması hâlinde, kapalı sekme/arka plan bildirimlerinin iletilebilmesi için Firebase Cloud Messaging (FCM) cihaz tokenı, platform türü (web, desktop_web veya android_web), tarayıcı User-Agent bilgisi ve bildirim izin durumu pushTokens altında saklanır.',
        'İsteğe Bağlı Tanılama Günlüğü: Kullanıcı Ayarları içindeki Destek bölümünde yalnızca kullanıcının kendi talebiyle ürettiği "Sansürlenmiş Tanılama Günlüğü", e-posta ve oturum anahtarlarından arındırılmış şekilde (kullanıcı kimliği, kullanıcı adı, tema, dil, katılınan sunucu sayısı, tarayıcı User-Agent ve ekran çözünürlüğü) yalnızca kullanıcının cihazında oluşturulur; kullanıcı kendi isteğiyle destek ekibine iletmedikçe sunucuya otomatik olarak gönderilmez.',
      ],
    },
    {
      id: 'bolum-10',
      number: '10',
      title: 'Çerezler ve Benzeri Teknolojiler',
      paragraphs: [
        'Orbit Sohbet, üçüncü taraf reklam çerezleri, davranışsal hedefleme piksel kodları veya siteler arası pazarlama takip teknolojileri kullanmaz.',
        'Bununla birlikte uygulamanın teknik olarak çalışabilmesi ve kullanıcı tercihlerinin hatırlanabilmesi amacıyla tarayıcı yerel depolama mekanizmaları (localStorage, sessionStorage ve IndexedDB) kullanılır:',
      ],
      bullets: [
        'Kimlik Doğrulama Oturumu: Firebase Authentication SDK, aktif oturumunuzun sayfa yenilemelerinde korunması için tarayıcınızın IndexedDB / yerel depolama alanında oturum belirteçlerini saklar.',
        'Arayüz ve Tema Ön Yüklemesi: Seçtiğiniz tema, yazı tipi ve erişilebilirlik tercihlerinin hızlı uygulanabilmesi için tarayıcı localStorage alanında orbit_local_settings_preview_v1 kaydı tutulur.',
        'Sohbet Taslakları ve Etkileşim Kolaylığı: Henüz gönderilmemiş kanal/DM mesaj taslakları (orbit:draft:*), son kullanılan emojiler, cilt tonu tercihi, son çıkartmalar ve kanal yavaş mod (slowmode) bekleme bilgisi yalnızca kendi tarayıcınızın yerel depolamasında saklanır. Hesap Ayarları içindeki "Yerel Önbelleği Temizle" seçeneğiyle tarayıcı yerel önbelleğini temizleyebilirsiniz.',
        'Kayıt Akışı Geçici Verisi: Kayıt ve e-posta doğrulama adımları arasında profil taslağının korunması için sessionStorage kullanılabilir ve kayıt tamamlandığında temizlenir.',
        'Analitik Tercihi Hakkında Açıklama: Gizlilik ayarlarında yer alan "Hata Ayıklama ve Ürün Geliştirme Verisi" anahtarı varsayılan olarak kapalıdır (false) ve mevcut sürümde istemci tarafında harici bir üçüncü taraf analitik takip SDK’sı çalıştırılmamaktadır.',
      ],
    },
    {
      id: 'bolum-11',
      number: '11',
      title: 'Kişisel Verilerin İşlenme Amaçları',
      paragraphs: [
        'Toplanan kişisel verileriniz yalnızca aşağıdaki açık ve meşru amaçlarla işlenir:',
      ],
      bullets: [
        'Üyelik kaydının oluşturulması, 13+ yaş sınırı ve e-posta doğrulama kontrollerinin gerçekleştirilmesi, oturum açma ve hesap güvenliğinin sağlanması.',
        'Sunucu oluşturma, davet bağlantısı üretme, rol tabanlı yetkilendirme (RBAC), kanal mesajlaşması, DM, grup sohbeti ve gerçek zamanlı sesli/ekran paylaşımlı iletişimin yürütülmesi.',
        'Kullanıcıların gizlilik, bildirim, görünüm ve erişilebilirlik tercihlerinin cihazlar ve oturumlar arasında senkronize edilmesi.',
        'Spam, flood, yetkisiz erişim, taklit hesaplar, taciz ve topluluk ihlallerinin önlenmesi; kullanıcılarca iletilen güvenlik raporlarının (safetyReports) değerlendirilmesi.',
        'Talep edilmesi hâlinde destek e-postalarının ve sistem bildirimlerinin (hoş geldin, doğrulama kodu, sunucu daveti) iletilmesi.',
        'Yürürlükteki mevzuattan kaynaklanan yasal yükümlülüklerin yerine getirilmesi ve resmi makam taleplerinin hukuka uygunluk denetimi sonrasında karşılanması.',
      ],
    },
    {
      id: 'bolum-12',
      number: '12',
      title: 'Kişisel Verilerin İşlenmesinin Hukuki Sebepleri',
      paragraphs: [
        'Kişisel verileriniz KVKK’nın 5. maddesi ve uygulanabilir olduğu ölçüde GDPR’ın 6. maddesi uyarınca aşağıdaki hukuki sebeplere dayanılarak işlenmektedir:',
      ],
      bullets: [
        'Sözleşmenin Kurulması veya İfası (KVKK m.5/2-c / GDPR m.6/1-b): Hesabınızın oluşturulması, mesajların iletilmesi, sunucu ve sesli oda hizmetlerinin sunulması ve profil ayarlarınızın çalıştırılması.',
        'Veri Sorumlusunun Hukuki Yükümlülüğünü Yerine Getirmesi (KVKK m.5/2-ç / GDPR m.6/1-c): Mevzuattan doğan bilgi saklama, güvenlik ve yetkili kurum bildirim yükümlülüklerinin yerine getirilmesi.',
        'Bir Hakkın Tesisi, Kullanılması veya Korunması (KVKK m.5/2-e): Güvenlik raporları, kural ihlali kayıtları ve hukuki uyuşmazlıklarda ispat ve savunma haklarının kullanılması.',
        'Meşru Menfaat (KVKK m.5/2-f / GDPR m.6/1-f): Platform güvenliğinin korunması, hız sınırı/rate limit kontrolleri, spam ve kötüye kullanımın engellenmesi (temel hak ve özgürlüklerinize zarar vermemek kaydıyla).',
        'Açık Rıza (KVKK m.5/1 / GDPR m.6/1-a): İsteğe bağlı tarayıcı push bildirim izinleri, isteğe bağlı profil detaylarının paylaşılması veya gerektiğinde yurt dışı aktarım / özel tercih süreçleri.',
      ],
    },
    {
      id: 'bolum-13',
      number: '13',
      title: 'Veri Toplama Yöntemleri',
      paragraphs: [
        'Kişisel verileriniz; Orbit Sohbet web arayüzündeki kayıt, giriş ve profil düzenleme formlarını doldurmanız, Google ile giriş yapmanız, kanallarda/DM’lerde/gruplarda mesaj, görsel veya sesli not göndermeniz, sesli odalara veya aramalara katılmanız, ayar tercihlerinizi değiştirmeniz, güvenlik veya geri bildirim formu göndermeniz ve tarayıcı yerel depolama/oturum belirteçlerinin otomatik çalışması yöntemleriyle tamamen veya kısmen otomatik yollarla toplanmaktadır.',
      ],
    },
    {
      id: 'bolum-14',
      number: '14',
      title: 'Firebase ve Google Hizmetleri',
      paragraphs: [
        'Mevcut proje yapılandırmasına göre Orbit Sohbet’in kimlik doğrulama, gerçek zamanlı veri senkronizasyonu ve isteğe bağlı anlık bildirim altyapısı Google Firebase servisleri (Proje Kimliği: orbit-sohbet-d08fe) üzerinde çalışmaktadır:',
      ],
      bullets: [
        'Firebase Authentication: E-posta/şifre ve Google OAuth kimlik doğrulaması, e-posta doğrulama ve şifre sıfırlama bağlantılarının yönetimi ile oturum belirteci doğrulaması.',
        'Cloud Firestore: Kullanıcı profilleri, izole özel hesap kayıtları, uygulama ayarları, sunucu/kanal/mesaj/DM/grup belgeleri, WebRTC sinyalleşme odaları, güvenlik raporları ve bildirim kayıtlarının veritabanı kurallarına bağlı olarak saklanması.',
        'Firebase Cloud Messaging (FCM): Kullanıcının açık tarayıcı izni vermesi ve VAPID anahtarının aktif olması hâlinde kapalı sekme/web push bildirimlerinin cihazlara iletilmesi.',
        'Google STUN ve OAuth Hizmetleri: Google ile Giriş kimlik doğrulaması ve WebRTC eşler arası bağlantı kurulumunda standart STUN sunucularının (stun.l.google.com) kullanılması.',
      ],
    },
    {
      id: 'bolum-15',
      number: '15',
      title: 'Üçüncü Taraf Hizmet Sağlayıcılar',
      paragraphs: [
        'Orbit Sohbet, kişisel verilerinizi reklam ağlarına, veri simsarlarına veya pazarlama firmalarına satmaz ve kiralamaz. Hizmetin teknik olarak işletilmesi amacıyla yalnızca aşağıdaki sağlayıcılarla işlevle sınırlı etkileşim kurulur:',
      ],
      bullets: [
        'Google LLC (Firebase & Google Auth): Kimlik doğrulama, Cloud Firestore veri barındırma ve isteğe bağlı Web Push iletimi.',
        'Klipy GIF Servisi ve Yedek Canlı GIF Sağlayıcıları: Sohbet içindeki GIF arama ve trend GIF akışında kullanılır. İstekler doğrudan tarayıcıdan değil Orbit Sohbet arka uç sunucusu üzerinden geçirilir; Klipy’ye kullanıcının e-posta adresi veya gerçek UID’si gönderilmez, yalnızca sunucu tarafında HMAC-SHA256 ile türetilmiş anonimleştirilmiş bir customer_id ile arama terimi iletilir.',
        'E-posta (SMTP) Sunucu Sağlayıcısı (Yapılandırılmışsa): 6 haneli e-posta doğrulama kodu, hoş geldin iletisi veya kullanıcının başlattığı sunucu davet e-postalarının gönderilmesi için yalnızca yapılandırılan SMTP hizmeti kullanılır.',
      ],
    },
    {
      id: 'bolum-16',
      number: '16',
      title: 'Kişisel Verilerin Paylaşılması',
      paragraphs: [
        'Kişisel verileriniz yalnızca aşağıdaki sınırlı durumlarda ve gerekli olduğu ölçüde paylaşılır:',
      ],
      bullets: [
        'Diğer Orbit Sohbet Kullanıcıları ve Sunucu Üyeleri: Kamuya açık profil bilgileriniz (@kullanıcı_adı, görünen ad, avatar, durum, biyografi) diğer oturum açmış kullanıcılar tarafından görüntülenebilir; kanallarda, DM’lerde veya grup sohbetlerinde paylaştığınız mesaj ve medyalar ilgili sohbet veya sunucu katılımcılarıyla paylaşılır.',
        'Teknik Altyapı Sağlayıcıları: Yukarıda belirtilen Firebase/Google, GIF arama ve SMTP e-posta iletim hizmetlerinin sağlanması amacıyla hizmetin gerektirdiği kapsamda paylaşım yapılır.',
        'Yetkili Kamu Kurum ve Kuruluşları: Mevzuat uyarınca bağlayıcı bir mahkeme kararı, savcılık talebi veya yetkili idari makam talebi bulunması hâlinde, hukuka uygunluk denetimi sonrasında yalnızca talep kapsamıyla sınırlı bilgi paylaşılabilir.',
      ],
    },
    {
      id: 'bolum-17',
      number: '17',
      title: 'Yurt Dışına Veri Aktarımı',
      paragraphs: [
        `Orbit Sohbet’in kimlik doğrulama ve veritabanı altyapısını sağlayan Google Firebase ve ilgili bulut hizmetlerinin sunucuları yurt dışında (${ORBIT_FIRESTORE_REGION}) konumlanabilmektedir. Bu nedenle platformu kullandığınızda verileriniz teknik altyapı gereği yurt dışındaki sunuculara aktarılabilir ve buralarda işlenebilir.`,
        `Türkiye’deki 6698 sayılı KVKK’nın 9. maddesi ve uygulanabilir olduğu ölçüde GDPR Bölüm V hükümleri çerçevesinde; bu bulut altyapılarının kullanılması hizmetin teknik olarak sunulabilmesinin ayrılmaz bir parçasıdır. Kullanıcılar, Orbit Sohbet hesabı oluşturarak ve platformu kullanarak verilerinin Google Firebase altyapısı üzerinden yurt dışındaki veri merkezlerinde işlenebileceğini bilir; yurt dışı aktarım süreçleri hakkında bilgi alma veya verilerinin silinmesini talep etme haklarını ${ORBIT_KVKK_EMAIL} üzerinden her zaman kullanabilirler.`,
      ],
    },
    {
      id: 'bolum-18',
      number: '18',
      title: 'Veri Güvenliği Tedbirleri',
      paragraphs: [
        'Orbit Sohbet, kişisel verilerinizi yetkisiz erişime, kayba veya hukuka aykırı işlenmeye karşı korumak için mevcut sistemde fiilen uygulanan şu teknik ve idari tedbirleri alır:',
      ],
      bullets: [
        'Aktarım Güvenliği: Tarayıcı ile sunucu/Firebase arasındaki tüm iletişim HTTPS/TLS şifrelemesi üzerinden gerçekleştirilir.',
        'Katı Veritabanı Güvenlik Kuralları (Firestore Security Rules): Varsayılan reddetme (default-deny) ilkesi uygulanır; kullanıcının private/account, private/settings, kişisel notlar (notes), yer imleri, hatırlatıcılar ve pushTokens kayıtlarına yalnızca kimliği doğrulanmış hesap sahibinin erişmesine izin verilir.',
        'Sunucu Tarafı Doğrulama ve Hız Sınırı: API uç noktaları Firebase ID Token doğrulaması ile korunur; e-posta kodu, GIF arama ve push isteklerinde rate limiting, zaman sabitli (timing-safe) HMAC doğrulaması ve başlık enjeksiyonu kontrolleri uygulanır.',
        'İçerik ve Bağlantı Güvenliği Kontrolleri: Kullanıcılar ayarlar bölümünden hassas medya bulanıklaştırma/engelleme ve harici bağlantı güvenlik uyarısı seçeneklerini kullanabilir.',
      ],
      callout: {
        tone: 'warning',
        title: 'Şifreleme Kapsamı Hakkında Dürüst Bilgilendirme',
        body: 'Orbit Sohbet üzerinde gönderilen metin mesajları, sesli mesaj ekleri ve görseller için uçtan uca şifreleme (End-to-End Encryption / E2EE) uygulanmamaktadır. Veriler aktarım sırasında TLS ile, Google Cloud / Firestore altyapısında ise bulut sağlayıcısının standart depolama şifrelemesi ve Firestore erişim kurallarıyla korunmaktadır.',
      },
    },
    {
      id: 'bolum-19',
      number: '19',
      title: 'Saklama Süreleri',
      paragraphs: [
        'Orbit Sohbet, gerçekte uygulamadığı yapay veya otomatik bir silme takvimini varmış gibi beyan etmez. Mevcut teknik işleyişe göre veri saklama esasları şunlardır:',
      ],
      bullets: [
        'Hesap ve Profil Verileri: Hesabınız aktif olduğu sürece veya siz hesabınızı silene kadar saklanır.',
        'Mesajlar ve Sunucu İçerikleri: İlgili mesaj siz veya yetkili sunucu yöneticisi tarafından silinene yahut ilgili kanal/sunucu kaldırılana kadar sistemde tutulur.',
        'E-posta Doğrulama OTP Kodları: Sunucu belleğinde üretilen 6 haneli doğrulama kodları en fazla 10 dakika boyunca saklanır ve doğrulama tamamlandığında veya süre dolduğunda bellekten silinir.',
        'WebRTC Sinyalleşme Verileri: Sesli oda veya arama süresince geçici olarak işlenir ve ayrılma sırasında silinir.',
        'Mevzuattan Kaynaklanan Zorunlu Haller ve İnceleme Süreleri: Bir ihlal incelemesi, kötüye kullanım güvenliği veya yetkili kamu makamlarınca talep edilen hukuki bir süreç kapsamında korunması gereken kayıtlar, ilgili inceleme veya yasal zamanaşımı süresi tamamlanana kadar muhafaza edilebilir; bunun dışında otomatik bir zaman aşımı silme takvimi çalıştırılmamaktadır.',
      ],
    },
    {
      id: 'bolum-20',
      number: '20',
      title: 'Verilerin Silinmesi, Yok Edilmesi ve Anonimleştirilmesi',
      paragraphs: [
        'KVKK’nın 7. maddesi uyarınca işlenmesini gerektiren sebeplerin ortadan kalkması hâlinde kişisel veriler resen veya ilgili kişinin talebi üzerine silinir, yok edilir ya da anonim hâle getirilir.',
        'Mevcut uygulamada kullanıcılar kendi gönderdikleri kanal, DM ve grup mesajlarını tekil olarak silebilir, yer imi ve hatırlatıcılarını kaldırabilir, tarayıcı yerel önbelleğini temizleyebilir ve hesaplarını kalıcı olarak silme işlemini başlatabilirler. Sunucu tarafında geçmiş tüm topluluk verilerini kapsayan tam otomatik toplu anonimleştirme/imha iş akışı bulunmadığından, ek veri silme veya anonimleştirme talepleri doğrudan veri sorumlusuna iletilen başvurular üzerinden manuel olarak değerlendirilip sonuçlandırılır.',
      ],
    },
    {
      id: 'bolum-21',
      number: '21',
      title: 'Kullanıcı Hesabının Silinmesi',
      paragraphs: [
        'Kullanıcılar Hesap Ayarları menüsü üzerinden "Hesabı Devre Dışı Bırak" veya "Hesabı Kalıcı Olarak Sil" seçeneklerini kullanabilir. Güvenlik nedeniyle kalıcı silme işlemi öncesinde yeniden kimlik doğrulaması (mevcut şifre veya Google oturumu) istenir.',
      ],
      bullets: [
        'Anında Silinen Kayıtlar: Kalıcı hesap silme işlemi tamamlandığında Firebase Authentication kullanıcı kaydınız, herkese açık profiliniz (users/{uid}), izole özel hesap belgeniz (users/{uid}/private/account), uygulama ayarlarınız (users/{uid}/private/settings) ve @kullanıcı_adı rezervasyonunuz (usernames/{username}) sistemden silinir.',
        'Otomatik Silinmeyen Kayıtlar Hakkında Açık Bilgilendirme: Mevcut istemci silme akışı; daha önce ortak sunucu kanallarına, doğrudan mesajlara veya grup sohbetlerine gönderilmiş mesajları, iletilmiş güvenlik raporlarını veya tüm alt koleksiyon belgelerini otomatik olarak toplu şekilde silmemektedir. Bu içeriklerin de kaldırılmasını talep etmek isterseniz silme öncesinde mesajlarınızı tekil olarak silebilir veya KVKK m.11 kapsamında orbitdestek@gmail.com üzerinden bize başvurabilirsiniz.',
      ],
    },
    {
      id: 'bolum-22',
      number: '22',
      title: 'Kullanıcıların KVKK Kapsamındaki Hakları',
      paragraphs: [
        '6698 sayılı KVKK’nın 11. maddesi uyarınca veri sorumlusuna başvurarak aşağıdaki haklarınızı kullanabilirsiniz (ayrıca uygulama içindeki "Hesap Verilerini İndir (JSON)" aracı ile profil, özel hesap ve ayar verilerinizi taşınabilir JSON formatında indirebilirsiniz):',
      ],
      bullets: [
        'Kişisel verilerinizin işlenip işlenmediğini öğrenme,',
        'Kişisel verileriniz işlenmişse buna ilişkin bilgi talep etme,',
        'Kişisel verilerinizin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme,',
        'Yurt içinde veya yurt dışında kişisel verilerinizin aktarıldığı üçüncü kişileri bilme,',
        'Kişisel verilerinizin eksik veya yanlış işlenmiş olması hâlinde bunların düzeltilmesini isteme,',
        'KVKK’nın 7. maddesinde öngörülen şartlar çerçevesinde kişisel verilerinizin silinmesini veya yok edilmesini isteme,',
        'Düzeltme, silme ve yok etme işlemlerinin, kişisel verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,',
        'İşlenen verilerin münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme,',
        'Kişisel verilerinizin kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme.',
        'Uygulanabilir olduğu ölçüde GDPR kapsamındaki kullanıcılar; veri işlemeyi kısıtlama, itiraz etme, veri taşınabilirliği ve yetkili veri koruma otoritesine şikâyette bulunma haklarına da sahiptir.',
      ],
    },
    {
      id: 'bolum-23',
      number: '23',
      title: 'Veri İhlali ve Güvenlik Bildirimleri',
      paragraphs: [
        'İşlenen kişisel verilerin kanuni olmayan yollarla başkaları tarafından elde edilmesi hâlinde veri sorumlusu, durumu öğrenmesinden itibaren KVKK’nın 12/5. maddesi ve ilgili Kurul kararları uyarınca en kısa sürede (ve uygulanabilir olduğu ölçüde en geç 72 saat içinde) Kişisel Verileri Koruma Kurulu’na ve etkilenen kullanıcılara kayıtlı e-posta adresi veya platform içi duyuru yoluyla bildirimde bulunacaktır.',
        `Platformda bir güvenlik açığı veya veri ihlali şüphesi tespit etmeniz durumunda lütfen gecikmeksizin ${ORBIT_SECURITY_EMAIL} üzerinden bildirimde bulunun.`,
      ],
    },
    {
      id: 'bolum-24',
      number: '24',
      title: 'Çocukların Gizliliği',
      paragraphs: [
        'Orbit Sohbet’in mevcut uygulama mantığı ve doğrulama kuralları 13 yaş sınırını (13+) esas almaktadır; 13 yaşından küçük bireylerin hesap oluşturmasına izin verilmez ve bu yaş sınırının altında olduğu tespit edilen hesaplar kapatılır.',
        `Türkiye Cumhuriyeti mevzuatı (Türk Medeni Kanunu ve 6698 sayılı KVKK kapsamında reşit olmayanların hukuki işlem ehliyeti kuralları) gereğince 18 yaşından küçük kullanıcıların platformu veli veya vasilerinin (yasal temsilcilerinin) bilgisi ve gözetimi altında kullanması gerekmektedir. Çocuğunun veli/vasi rızası olmaksızın veya 13 yaş sınırını aşarak hesap oluşturduğunu fark eden ebeveynler ya da yasal temsilciler, ${ORBIT_KVKK_EMAIL} adresine başvurarak ilgili hesabın derhal kapatılmasını ve verilerin silinmesini talep edebilirler.`,
      ],
    },
    {
      id: 'bolum-25',
      number: '25',
      title: 'Politika Değişiklikleri',
      paragraphs: [
        'Orbit Sohbet, teknik özelliklerdeki gelişmeler, üçüncü taraf altyapı güncellemeleri veya mevzuat değişiklikleri doğrultusunda bu Gizlilik Politikası’nı güncelleyebilir. Güncellenen metin https://orbitsohbet.com/gizlilik-politikasi adresinde yayımlandığı tarihte yürürlüğe girer ve sayfa başındaki "Son Güncelleme Tarihi" yenilenir.',
        'Kullanıcıların hak ve yükümlülüklerini önemli ölçüde etkileyen değişikliklerde platform içi bildirim veya kayıtlı e-posta adresi üzerinden ayrıca bilgilendirme yapılır.',
      ],
    },
    {
      id: 'bolum-26',
      number: '26',
      title: 'Başvuru ve İletişim Yöntemleri',
      paragraphs: [
        'KVKK kapsamındaki haklarınıza ilişkin taleplerinizi, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca kimliğinizi tevsik edici bilgilerle birlikte elektronik iletişim kanalları üzerinden iletebilirsiniz. Başvurularınız talebin niteliğine göre en kısa sürede ve en geç 30 (otuz) gün içinde ücretsiz olarak sonuçlandırılır (işlemin ayrıca bir maliyet gerektirmesi hâlinde Kişisel Verileri Koruma Kurulu’nca belirlenen tarife uygulanabilir).',
      ],
      bullets: [
        `Veri Sorumlusu / Muhatap: ${RESOLVED_OPERATOR_LABEL} (orbitsohbet.com)`,
        `Resmî KVKK ve Gizlilik Başvuru E-postası: ${ORBIT_KVKK_EMAIL}`,
        `Yazılı Başvuru / Adres Bilgisi: ${ORBIT_POSTAL_ADDRESS}`,
        ...(ORBIT_KEP_ADDRESS ? [`KEP Adresi: ${ORBIT_KEP_ADDRESS}`] : []),
        'Başvuru Şekli: Konu satırında "KVKK Başvurusu" ibaresi ile birlikte kayıtlı e-posta adresinizden veya kimliğinizi doğrulayıcı bilgilerle başvuruda bulunabilirsiniz.',
      ],
    },
  ],
};

export const TERMS_OF_SERVICE_DOCUMENT: OrbitLegalDocument = {
  type: 'terms',
  code: 'ORB-HS-2026',
  path: ORBIT_TERMS_PATH,
  canonicalUrl: `https://orbitsohbet.com${ORBIT_TERMS_PATH}`,
  pageTitle: 'Hizmet Şartları ve Kullanım Koşulları',
  seoTitle: 'Orbit Hizmet Şartları | Resmî',
  seoDescription:
    'Orbit Sohbet topluluk ve iletişim platformunun resmî Hizmet Şartları ve Kullanım Koşulları: üyelik, topluluk kuralları, içerik hakları, moderasyon ve yasal hükümler.',
  badgeLabel: 'Resmî Kullanım Sözleşmesi',
  lastUpdated: ORBIT_LEGAL_UPDATED_DATE,
  effectiveDate: ORBIT_LEGAL_UPDATED_DATE,
  version: ORBIT_LEGAL_VERSION,
  leadSummary:
    'İşbu Hizmet Şartları ve Kullanım Koşulları, Orbit Sohbet platformuna erişiminizi, hesap kullanımınızı, topluluk ve iletişim kurallarını, fikrî mülkiyet haklarını, moderasyon süreçlerini ve tarafların karşılıklı hak ve sorumluluklarını düzenler. Tüketicilerin yürürlükteki kanunlardan doğan vazgeçilmez hakları saklıdır.',
  identityFacts: [
    { label: 'Platform', value: 'Orbit Sohbet (orbitsohbet.com)' },
    { label: 'Hizmet Sağlayıcı / Veri Sorumlusu', value: RESOLVED_OPERATOR_LABEL },
    { label: 'Hizmet Statüsü', value: ORBIT_SERVICE_STATUS },
    { label: 'Resmî Destek & Hukuki İletişim', value: ORBIT_LEGAL_EMAIL },
    { label: 'Uygulanacak Hukuk', value: 'Türkiye Cumhuriyeti Hukuku' },
    { label: 'Yürürlük & Sürüm', value: `${ORBIT_LEGAL_UPDATED_DATE} · Sürüm ${ORBIT_LEGAL_VERSION}` },
  ],
  sections: [
    {
      id: 'sart-1',
      number: '1',
      title: 'Sözleşmenin Amacı ve Kapsamı',
      paragraphs: [
        `İşbu Hizmet Şartları ve Kullanım Koşulları ("Şartlar"), https://orbitsohbet.com alan adı üzerinden genel yayında sunulan Orbit Sohbet topluluk ve iletişim platformunun ("Orbit Sohbet" veya "Platform") kullanımına ilişkin kuralları, kullanıcıların hak ve yükümlülüklerini ve platform işletmecisi ${RESOLVED_OPERATOR_LABEL} ("Orbit Sohbet Yönetimi") ile kullanıcı arasındaki hukuki ilişkiyi düzenler.`,
        'Bu Şartlar; platforma kayıt olan, giriş yapan veya sunulan herhangi bir iletişim, ses, görsel veya topluluk özelliğinden yararlanan tüm gerçek kişiler için geçerlidir. Kişisel verilerin işlenmesine ilişkin ayrıntılar ayrılmaz bir parça olan Orbit Sohbet Gizlilik Politikası’nda (/gizlilik-politikasi) yer alır.',
      ],
    },
    {
      id: 'sart-2',
      number: '2',
      title: 'Tanımlar',
      paragraphs: [
        'Bu sözleşmede geçen başlıca kavramlar aşağıdaki anlamları taşır:',
      ],
      bullets: [
        'Orbit Sohbet / Platform: https://orbitsohbet.com üzerinden sunulan web ve desteklenen istemci iletişim altyapısını,',
        'Kullanıcı / Üye: Şartları kabul ederek Orbit Sohbet hesabı oluşturan ve platformu kullanan gerçek kişiyi,',
        'Sunucu: Kullanıcılar tarafından oluşturulan veya yönetilen, içinde kategoriler, kanallar, roller ve etkinlikler barındıran topluluk alanını,',
        'Kanal: Sunucu içindeki metin, duyuru, kural, forum, medya veya sesli iletişim odasını,',
        'Doğrudan Mesaj (DM) ve Grup Sohbeti: Kullanıcılar arasında birebir veya çoklu katılımlı özel sohbet alanlarını,',
        'Kullanıcı İçeriği: Kullanıcılar tarafından oluşturulan veya paylaşılan mesajları, görselleri, GIF’leri, sesli notları, sunucu adlarını, özel emojileri ve profil bilgilerini,',
        'Sunucu Yöneticisi: Bir sunucunun sahibi olan veya rol izinleriyle yönetim yetkisi atanmış kullanıcıyı ifade eder.',
      ],
    },
    {
      id: 'sart-3',
      number: '3',
      title: 'Orbit Sohbet Platformunun Tanımı',
      paragraphs: [
        'Orbit Sohbet; kullanıcıların topluluk sunucuları kurabildiği veya mevcut topluluklara davet bağlantılarıyla katılabildiği, metin ve medya kanallarında iletişim kurabildiği, doğrudan mesaj ve grup sohbeti başlatabildiği, WebRTC tabanlı sesli odalara ve ekran paylaşımlı görüşmelere katılabildiği ve rol tabanlı izin yapılarıyla topluluklarını yönetebildiği bir dijital iletişim platformudur.',
        'Orbit Sohbet, genel yayın sonrasında da sürekli ürün geliştirme, güvenlik ve performans iyileştirmeleri kapsamında özellikleri güncelleyebilir, yeni modüller ekleyebilir veya mevcut teknik sınırları iyileştirebilir.',
      ],
    },
    {
      id: 'sart-4',
      number: '4',
      title: 'Şartların Kabulü ve Yürürlüğü',
      paragraphs: [
        'Orbit Sohbet’e kayıt olurken "Hizmet Koşulları’nı ve Gizlilik Politikası’nı okudum ve kabul ediyorum" onay kutusunu işaretlemenizle veya Google hesabınızla ilk oturumunuzu tamamlayarak profilinizi oluşturmanızla birlikte bu Şartlar yürürlüğe girer ve sizinle Orbit Sohbet arasında bağlayıcı hâle gelir.',
        'Bu Şartları kabul etmiyorsanız platformda hesap oluşturmamalı ve hizmetleri kullanmamalısınız.',
      ],
    },
    {
      id: 'sart-5',
      number: '5',
      title: 'Üyelik ve Hesap Oluşturma',
      paragraphs: [
        'Orbit Sohbet hizmetlerinden yararlanabilmek için geçerli bir e-posta adresiyle veya Google kimlik doğrulamasıyla hesap oluşturmanız ve e-posta adresinizi doğrulamanız gerekir.',
      ],
      bullets: [
        'Yaş Sınırı: Orbit Sohbet hesabı oluşturmak için en az 13 yaşında olmanız gerekir. Reşit olmayan (18 yaş altı) kullanıcıların platformu yasal temsilcilerinin bilgisi ve gözetimi altında kullanması gerekir.',
        'Doğru Bilgi Verme: Kayıt sırasında gerçek, güncel ve size ait bilgiler vermeyi kabul edersiniz.',
        'Tekil Kullanıcı Adı: Her hesap için benzersiz bir @kullanıcı_adı rezerve edilir. Başka kişileri, markaları veya Orbit Sohbet görevlilerini taklit eden kullanıcı adları yasaktır.',
        'E-posta Doğrulaması: Doğrulanmamış e-posta hesapları topluluk ve mesajlaşma çalışma alanına erişemez.',
      ],
    },
    {
      id: 'sart-6',
      number: '6',
      title: 'Hesap Güvenliği',
      paragraphs: [
        'Hesabınızın giriş bilgilerinin, şifrenizin ve bağlantılı Google oturum cihazlarınızın güvenliğini sağlamak sizin sorumluluğunuzdadır.',
      ],
      bullets: [
        'Kayıt sırasında güçlü bir parola (en az 8 karakter) belirlemeli ve bu parolayı üçüncü kişilerle paylaşmamalısınız.',
        'Hesabınıza yetkisiz erişim yapıldığını fark etmeniz hâlinde derhal parolanızı sıfırlamalı ve destek kanalımız üzerinden bize bilgi vermelisiniz.',
        'Kritik hesap işlemlerinde (örneğin şifre güncelleme, e-posta değişikliği, hesabı devre dışı bırakma veya kalıcı silme) güvenlik amacıyla yeniden kimlik doğrulaması istenir.',
      ],
    },
    {
      id: 'sart-7',
      number: '7',
      title: 'Kullanıcıların Hakları',
      paragraphs: [
        'Orbit Sohbet kullanıcıları platformu kullanırken aşağıdaki haklara sahiptir:',
      ],
      bullets: [
        'İçerik Mülkiyeti: Platformda oluşturduğunuz özgün metin, görsel ve sesli mesajların mülkiyeti size aittir.',
        'Gizlilik ve İletişim Kontrolü: Ayarlar menüsünden kimlerin size DM veya arkadaşlık isteği gönderebileceğini, etkinlik ve yazıyor durumunuzun görünüp görünmeyeceğini, hassas medya filtresini ve kullanıcıları engelleme/yoksayma tercihlerinizi yönetebilirsiniz.',
        'Veri Taşınabilirliği: Hesap ve gizlilik verilerinizi JSON formatında cihazınıza indirebilirsiniz.',
        'Hesap Kapatma: Dilediğiniz zaman hesabınızı geçici olarak devre dışı bırakabilir veya kalıcı hesap silme işlemini başlatabilirsiniz.',
        'Kanuni Tüketici Hakları: Yürürlükteki tüketici koruma mevzuatından ve KVKK’dan doğan vazgeçilmez haklarınız her koşulda saklıdır.',
      ],
    },
    {
      id: 'sart-8',
      number: '8',
      title: 'Kullanıcıların Sorumlulukları',
      paragraphs: [
        'Kullanıcılar Orbit Sohbet üzerinde gerçekleştirdikleri tüm eylemlerden ve paylaştıkları içeriklerden bizzat sorumludur:',
      ],
      bullets: [
        'Yürürlükteki Türkiye Cumhuriyeti kanunlarına, uluslararası hukuka ve topluluk ilkelerine uygun hareket etmek,',
        'Platformun kaynak koduna, API uç noktalarına, Firestore güvenlik kurallarına, hız sınırlarına veya kimlik doğrulama mekanizmalarına yetkisiz müdahalede bulunmamak,',
        'Diğer kullanıcıların kişisel verilerini veya özel yazışmalarını izinleri olmaksızın ifşa etmemek,',
        'Üye olunan sunucuların yerel kurallarına saygı göstermek.',
      ],
    },
    {
      id: 'sart-9',
      number: '9',
      title: 'Profil ve Kullanıcı Bilgileri',
      paragraphs: [
        'Görünen adınız, @kullanıcı_adınız, biyografiniz, zamir bilginiz, özel durum metniniz, profil fotoğrafınız ve kapak görseliniz diğer Orbit Sohbet kullanıcılarına görünür olabilir.',
        'Profil alanlarında nefret söylemi, pornografik veya müstehcen görseller, şiddet propagandası, dolandırıcılık amaçlı yönlendirmeler veya başka bir kişi ya da kurumu taklit eden ifadeler kullanmak yasaktır. İhlal tespitinde ilgili profil öğeleri kaldırılabilir veya hesap kısıtlanabilir.',
      ],
    },
    {
      id: 'sart-10',
      number: '10',
      title: 'Mesajlaşma Kuralları',
      paragraphs: [
        'Sunucu kanallarında, alt konularda (thread), doğrudan mesajlarda ve grup sohbetlerinde sağlıklı bir iletişim düzeni korunmalıdır. Sunucu yöneticileri kendi sunucuları içinde kanal izinlerini düzenleyebilir, yavaş mod (slowmode) uygulayabilir veya mesajları sabitleyip silebilir.',
        'Toplu @everyone veya @here etiketlemelerinin yetkisiz ya da rahatsız edici biçimde kullanılması, istenmeyen mesaj zincirleri oluşturulması ve karşı tarafın açıkça istemediği hâlde taciz edici DM gönderilmesi yasaktır.',
      ],
    },
    {
      id: 'sart-11',
      number: '11',
      title: 'Fotoğraf, Video ve Dosya Paylaşımı',
      paragraphs: [
        'Orbit Sohbet’in mevcut teknik yapısında kullanıcılar sohbetlerde ve profillerde desteklenen görsel formatlarını (PNG, JPG, WEBP, GIF), GIF arama entegrasyonu sonuçlarını ve en fazla 60 saniyelik sesli mesaj kayıtlarını paylaşabilirler. Canlı görüntü aktarımı ise yalnızca sesli odalar ve aramalar içindeki ekran paylaşımı üzerinden yapılır.',
        'Paylaştığınız tüm görsel, animasyon, ses kaydı ve ekran görüntülerinin hukuka uygun olması, üçüncü kişilerin telif, marka veya kişilik haklarını ihlal etmemesi ve zararlı içerik barındırmaması sizin sorumluluğunuzdadır. Hassas içeriklerin spoiler etiketiyle gizlenmesi veya ilgili kanal kurallarına uygun paylaşılması gerekir.',
      ],
    },
    {
      id: 'sart-12',
      number: '12',
      title: 'Sesli ve Görüntülü İletişim',
      paragraphs: [
        'Sesli odalarda, birebir aramalarda ve grup görüşmelerinde gerçekleştirilen tüm konuşmalar ve ekran paylaşımları gerçek zamanlı iletişim kapsamındadır.',
        'Katılımcıların açık rızası olmaksızın sesli görüşmeleri veya ekran paylaşımlarını gizlice kaydetmek, yayınlamak veya şantaj/ifşa amacıyla kullanmak kesinlikle yasaktır. Ekran paylaşımı başlatan kullanıcı, ekranında görünen özel bilgi, şifre veya üçüncü kişilere ait hassas verileri gizlemekle yükümlüdür.',
      ],
    },
    {
      id: 'sart-13',
      number: '13',
      title: 'Yasaklı İçerikler',
      paragraphs: [
        'Orbit Sohbet üzerinde aşağıdaki içeriklerin üretilmesi, paylaşılması, talep edilmesi veya teşvik edilmesi kesinlikle yasaktır:',
      ],
      bullets: [
        'Çocukların cinsel istismarı, sömürüsü veya reşit olmayan bireylere yönelik her türlü zararlı içerik (sıfır tolerans ve derhal kalıcı kapatma + yasal bildirim),',
        'Terör propagandası, şiddeti veya kendine zarar vermeyi teşvik eden içerikler,',
        'Nefret söylemi, ırk, etnik köken, din, cinsiyet, cinsel yönelim veya engellilik temelinde ayrımcılık ve hedef gösterme,',
        'Kişisel verilerin izinsiz ifşası (doxxing), özel hayatın gizliliğini ihlal eden görüntüler ve tehdit içerikleri,',
        'Kötü amaçlı yazılım, virüs, truva atı, kimlik avı (phishing) bağlantıları veya yasa dışı veri sızıntılarının paylaşımı,',
        'Yasa dışı ürün, silah, uyuşturucu madde veya suç teşkil eden hizmetlerin tanıtımı ve ticareti.',
      ],
    },
    {
      id: 'sart-14',
      number: '14',
      title: 'Taciz, Tehdit ve Zorbalık',
      paragraphs: [
        'Herhangi bir kullanıcıyı tehdit etmek, takip etmek (stalking), hakaret veya küfürle sistematik olarak rahatsız etmek, toplu baskın (raid) veya linç organize etmek, engellendikten sonra farklı hesaplar üzerinden iletişimi zorlamak kesinlikle yasaktır. Bu tür davranışlar tespit edildiğinde hesap askıya alınabilir veya kalıcı olarak kapatılabilir.',
      ],
    },
    {
      id: 'sart-15',
      number: '15',
      title: 'Spam, Dolandırıcılık ve Sahte Hesaplar',
      paragraphs: [
        'Platformun teknik kaynaklarını veya diğer kullanıcıların deneyimini bozan aşağıdaki eylemler yasaktır:',
      ],
      bullets: [
        'Otomatik betikler, self-bot’lar veya izinsiz araçlarla toplu mesaj (flood), toplu arkadaşlık isteği veya sahte hesap oluşturma,',
        'Finansal dolandırıcılık, sahte çekiliş, hesap çalma girişimi veya yanıltıcı bağlantılarla kimlik bilgisi toplama,',
        'Orbit Sohbet yetkililerini, moderatörleri veya başka kullanıcıları taklit eden sahte profiller ve sunucular açma.',
      ],
    },
    {
      id: 'sart-16',
      number: '16',
      title: 'Telif Hakları ve Fikrî Mülkiyet',
      paragraphs: [
        'Orbit Sohbet markası, logosu, tilki maskotu, arayüz tasarımları, tasarım sistemi, yazılım mimarisi ve kaynak kodları üzerindeki tüm fikrî ve sınai mülkiyet hakları Orbit Sohbet’e ve hak sahiplerine aittir. Yazılı izin olmaksızın kopyalanamaz, ticari amaçla kullanılamaz veya türev ürün oluşturulamaz.',
        'Kullanıcıların platforma yüklediği ve paylaştığı içeriklerin mülkiyeti kullanıcının kendisine aittir. Ancak Orbit Sohbet’in bu içerikleri ilgili kanallarda ve sohbetlerde iletebilmesi, gösterebilmesi ve teknik olarak barındırabilmesi için, yalnızca hizmetin sunulmasıyla sınırlı, dünya çapında, münhasır olmayan ve telifsiz bir kullanım/barındırma lisansı tanımış olursunuz. İçeriği veya hesabınızı kaldırdığınızda bu teknik lisans sona erer.',
        'Telif hakkınızın ihlal edildiğini düşünüyorsanız ihlale konu içeriğin bağlantısını ve hak sahipliği kanıtlarını orbitdestek@gmail.com adresine iletebilirsiniz.',
      ],
    },
    {
      id: 'sart-17',
      number: '17',
      title: 'Şikâyet ve Bildirim Sistemi',
      paragraphs: [
        'Kullanıcılar, kural ihlali teşkil eden mesajları, kullanıcı profillerini veya sunucuları platform içindeki Güvenlik ve Raporlama Aracı üzerinden kategori seçerek (spam, taciz, uygunsuz içerik, baskın/raid veya diğer) ve açıklama ekleyerek bildirebilirler.',
        'Raporlama sisteminin kasıtlı olarak kötüye kullanılması, rakipleri veya masum kullanıcıları hedef alan asılsız toplu şikâyetler gönderilmesi kural ihlali sayılır ve raporlama veya hesap yetkilerinin kısıtlanmasına yol açabilir.',
      ],
    },
    {
      id: 'sart-18',
      number: '18',
      title: 'Engelleme ve Moderasyon',
      paragraphs: [
        'Kullanıcılar, istemedikleri kişilerden gelen mesaj ve etkileşimleri sınırlamak için bireysel "Engelle" veya "Yoksay" araçlarını kullanabilirler. Sunucular içinde ise sunucu sahibi ve yetkili yöneticiler rol tabanlı izinler çerçevesinde mesaj silme, yavaş mod uygulama ve üyeleri sunucudan çıkarma işlemlerini gerçekleştirebilir.',
        `${RESOLVED_OPERATOR_LABEL} (Orbit Sohbet Yönetimi), Şartları veya yasaları ihlal eden içerik ve sunuculara doğrudan müdahale etme hakkını saklı tutar; ancak gerçek zamanlı tüm kullanıcı mesajlarını önceden tek tek denetleme yükümlülüğü altında değildir.`,
      ],
    },
    {
      id: 'sart-19',
      number: '19',
      title: 'Uyarı ve Hesap Kısıtlamaları',
      paragraphs: [
        'İhlalin niteliğine, ağırlığına ve tekrar durumuna göre Orbit Sohbet; ilgili içeriğin kaldırılması, kullanıcıya yazılı uyarı verilmesi, belirli özelliklere (mesaj gönderme, sunucu oluşturma, raporlama gibi) geçici erişim kısıtlaması getirilmesi veya davet bağlantılarının iptal edilmesi tedbirlerini uygulayabilir.',
      ],
    },
    {
      id: 'sart-20',
      number: '20',
      title: 'Hesabın Askıya Alınması ve Kapatılması',
      paragraphs: [
        'Ciddi veya tekrarlanan kural ihlallerinde, güvenlik risklerinde ya da yasal zorunluluk hâllerinde Orbit Sohbet hesabınızı geçici olarak askıya alabilir veya kalıcı olarak sonlandırabilir. Hatalı bir işlem yapıldığını düşünen kullanıcılar, destek kanalımız üzerinden inceleme talebinde bulunabilir.',
        'Kullanıcılar da diledikleri zaman Hesap Ayarları üzerinden hesaplarını geçici olarak devre dışı bırakabilir veya kalıcı silme işlemiyle sözleşmeyi feshedebilirler. Hesap silme işleminin teknik kapsamı Gizlilik Politikası’nın 21. bölümünde açıklanmıştır.',
      ],
    },
    {
      id: 'sart-21',
      number: '21',
      title: 'Üçüncü Taraf Hizmetler',
      paragraphs: [
        'Orbit Sohbet, hizmetin sunulması için Google Firebase altyapısı, Klipy GIF servisi ve isteğe bağlı SMTP e-posta sağlayıcıları gibi üçüncü taraf servislerden yararlanır. Ayrıca kullanıcılar sohbetlerde harici web sitelerine bağlantılar paylaşabilir.',
        'Harici bağlantılara tıkladığınızda gizlilik ayarlarınız açıksa Orbit Sohbet bağlantı güvenlik uyarısı gösterir; ancak üçüncü taraf web sitelerinin içeriklerinden, güvenliğinden veya gizlilik uygulamalarından ilgili site işletmecileri sorumludur.',
      ],
    },
    {
      id: 'sart-22',
      number: '22',
      title: 'Hizmetin Kullanılabilirliği',
      paragraphs: [
        'Orbit Sohbet, platformun kesintisiz ve yüksek performansla çalışması için makul tüm teknik özeni gösterir. Bununla birlikte internet erişimi, tarayıcı uyumluluğu, cihaz donanımı (mikrofon/ekran paylaşımı izinleri) ve üçüncü taraf bulut/altyapı sağlayıcılarının kesintileri nedeniyle hizmet erişilebilirliği dönemsel olarak etkilenebilir.',
      ],
    },
    {
      id: 'sart-23',
      number: '23',
      title: 'Bakım ve Güncellemeler',
      paragraphs: [
        'Güvenlik iyileştirmeleri, hata düzeltmeleri ve yeni özelliklerin devreye alınması amacıyla planlı veya acil bakım çalışmaları yapılabilir. Bakım modunda platform geçici olarak "Planlı Bakım" ekranı gösterebilir ve bakım tamamlandığında normal erişim yeniden sağlanır.',
      ],
    },
    {
      id: 'sart-24',
      number: '24',
      title: 'Sorumluluk ve Yasal Sınırlamalar',
      paragraphs: [
        'Orbit Sohbet, kullanıcılar tarafından oluşturulan içeriklerin doğruluğundan, hukuka uygunluğundan veya sunucu yöneticilerinin topluluk içi kararlarından doğabilecek zararlar bakımından yalnızca yürürlükteki mevzuatın (5651 sayılı Kanun ve ilgili düzenlemeler dahil) öngördüğü yer/hizmet sağlayıcı sorumluluğu sınırları içinde sorumludur.',
        'Yasaların izin verdiği ölçüde Orbit Sohbet, öngörülemeyen üçüncü taraf altyapı kesintilerinden veya kullanıcının hesap güvenliğini ihmal etmesinden kaynaklanan dolaylı zararlardan sorumlu tutulamaz. Ancak bu hüküm; Orbit Sohbet’in ağır kusuru veya kastı hâlinde doğan sorumluluğu ve 6502 sayılı Tüketicinin Korunması Hakkında Kanun ile diğer emredici hukuk kurallarından kaynaklanan vazgeçilmez tüketici haklarını hiçbir şekilde ortadan kaldırmaz veya sınırlandırmaz.',
      ],
    },
    {
      id: 'sart-25',
      number: '25',
      title: 'Mücbir Sebepler',
      paragraphs: [
        'Doğal afetler, savaş, terör olayları, salgın hastalıklar, genel elektrik veya telekomünikasyon altyapısı çöküşleri, küresel bulut sağlayıcı kesintileri, siber saldırılar ve yetkili kamu otoritelerinin bağlayıcı kararları gibi tarafların makul kontrolü dışında gelişen mücbir sebep hâllerinde, etkilenen taraf yükümlülüklerini yerine getirememesinden dolayı sorumlu tutulmaz.',
      ],
    },
    {
      id: 'sart-26',
      number: '26',
      title: 'Şartların Değiştirilmesi',
      paragraphs: [
        'Orbit Sohbet, mevzuat değişiklikleri, güvenlik gereksinimleri veya platform özelliklerindeki yenilikler sebebiyle işbu Şartları güncelleyebilir. Güncel metin https://orbitsohbet.com/hizmet-sartlari adresinde yayımlanır ve üst kısımdaki yürürlük/güncelleme tarihi yenilenir.',
        'Kullanıcıların hak ve yükümlülüklerini esaslı biçimde değiştiren güncellemeler platform içi duyuru veya kayıtlı e-posta aracılığıyla bildirilir. Değişiklikler yürürlüğe girdikten sonra platformu kullanmaya devam etmeniz güncel Şartları kabul ettiğiniz anlamına gelir; kabul etmiyorsanız hesabınızı kapatarak kullanımı sonlandırabilirsiniz.',
      ],
    },
    {
      id: 'sart-27',
      number: '27',
      title: 'Uygulanacak Hukuk ve Uyuşmazlıklar',
      paragraphs: [
        'İşbu Hizmet Şartları’nın yorumlanmasında ve uygulanmasında Türkiye Cumhuriyeti hukuku geçerlidir (yürürlükteki zorunlu tüketici koruma hükümleri saklıdır).',
        `Bu Şartlardan doğabilecek uyuşmazlıklarda öncelikle ${ORBIT_LEGAL_EMAIL} üzerinden iyi niyetli destek ve uzlaşma yoluna gidilmesi esastır. Çözüm sağlanamaması hâlinde ${ORBIT_GOVERNING_JURISDICTION} görevli ve yetkilidir; 6502 sayılı Tüketicinin Korunması Hakkında Kanun kapsamında tüketici sıfatını haiz kullanıcıların kendi yerleşim yerlerindeki veya işlemin yapıldığı yerdeki Tüketici Hakem Heyetlerine ve Tüketici Mahkemelerine başvurma hakları her hâlükârda saklıdır.`,
      ],
    },
    {
      id: 'sart-28',
      number: '28',
      title: 'İletişim',
      paragraphs: [
        'Hizmet Şartları, telif hakkı bildirimleri, moderasyon itirazları ve tüm resmî yazışmalar için aşağıdaki iletişim kanalları üzerinden bizimle iletişime geçebilirsiniz:',
      ],
      bullets: [
        `Platform / Hizmet Sağlayıcı ve Veri Sorumlusu: ${RESOLVED_OPERATOR_LABEL} (Orbit Sohbet · https://orbitsohbet.com)`,
        `Resmî Destek, Telif ve Hukuki İletişim E-postası: ${ORBIT_LEGAL_EMAIL}`,
        `Yazılı Tebligat / Adres Bilgisi: ${ORBIT_POSTAL_ADDRESS}`,
        ...(ORBIT_MERSIS_OR_TAX_ID ? [`MERSİS / Vergi No: ${ORBIT_MERSIS_OR_TAX_ID}`] : []),
        ...(ORBIT_KEP_ADDRESS ? [`Kayıtlı Elektronik Posta (KEP): ${ORBIT_KEP_ADDRESS}`] : []),
        ...(ORBIT_CONTACT_PHONE ? [`İletişim Telefonu: ${ORBIT_CONTACT_PHONE}`] : []),
      ],
    },
  ],
};
