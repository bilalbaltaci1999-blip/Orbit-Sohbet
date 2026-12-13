export type EmojiCategoryId =
  | 'all'
  | 'recent'
  | 'faces'
  | 'gestures'
  | 'hearts'
  | 'nature'
  | 'food'
  | 'cosmic'
  | 'activities'
  | 'objects';

export type EmojiSkinToneId =
  | 'default'
  | 'light'
  | 'medium_light'
  | 'medium'
  | 'medium_dark'
  | 'dark';

export interface EmojiSkinToneOption {
  id: EmojiSkinToneId;
  label: string;
  swatch: string;
  modifier: string;
}

export const EMOJI_SKIN_TONES: EmojiSkinToneOption[] = [
  { id: 'default', label: 'Varsayılan Sarı', swatch: '#FBBF24', modifier: '' },
  { id: 'light', label: 'Açık Ten', swatch: '#FDE6C4', modifier: '\u{1F3FB}' },
  { id: 'medium_light', label: 'Orta Açık Ten', swatch: '#E7B98A', modifier: '\u{1F3FC}' },
  { id: 'medium', label: 'Orta Ten', swatch: '#C68B59', modifier: '\u{1F3FD}' },
  { id: 'medium_dark', label: 'Koyu Orta Ten', swatch: '#9A633C', modifier: '\u{1F3FE}' },
  { id: 'dark', label: 'Koyu Ten', swatch: '#5C3A24', modifier: '\u{1F3FF}' },
];

export interface OrbitEmojiEntry {
  emoji: string;
  name: string;
  shortcode: string;
  tags: string[];
  category: Exclude<EmojiCategoryId, 'all' | 'recent'>;
  supportsSkinTone?: boolean;
}

export const EMOJI_CATEGORIES: {
  id: EmojiCategoryId;
  label: string;
  icon: string;
}[] = [
  { id: 'all', label: 'Tümü', icon: '✨' },
  { id: 'faces', label: 'İfadeler', icon: '😀' },
  { id: 'gestures', label: 'Jestler & Kişiler', icon: '👋' },
  { id: 'hearts', label: 'Kalpler & Tepkiler', icon: '❤️' },
  { id: 'nature', label: 'Hayvanlar & Doğa', icon: '🦊' },
  { id: 'food', label: 'Yiyecek & İçecek', icon: '☕' },
  { id: 'cosmic', label: 'Uzay & Bilim', icon: '🪐' },
  { id: 'activities', label: 'Oyun & Aktivite', icon: '🎮' },
  { id: 'objects', label: 'Nesneler & Semboller', icon: '📌' },
];

const RAW_EMOJI_CATALOG: OrbitEmojiEntry[] = [
  // ==================== İFADELER (FACES) ====================
  { emoji: '😀', name: 'Sırıtma', shortcode: ':siritma:', tags: ['mutlu', 'gülümseme', 'smile', 'happy'], category: 'faces' },
  { emoji: '😃', name: 'Büyük Gülümseme', shortcode: ':buyuk_gulus:', tags: ['neşeli', 'mutlu', 'grin', 'joy'], category: 'faces' },
  { emoji: '😄', name: 'Neşeli Gülüş', shortcode: ':neseli_gulus:', tags: ['gülmek', 'sevinç', 'grin', 'laugh'], category: 'faces' },
  { emoji: '😁', name: 'Işıl Işıl Gülüş', shortcode: ':isiltili_gulus:', tags: ['diş', 'mutlu', 'beam'], category: 'faces' },
  { emoji: '😆', name: 'Gözleri Kısık Kahkaha', shortcode: ':kisik_kahkaha:', tags: ['komik', 'haha', 'xd'], category: 'faces' },
  { emoji: '😅', name: 'Terli Gülümseme', shortcode: ':terli_gulus:', tags: ['rahatlama', 'eyvah', 'phew'], category: 'faces' },
  { emoji: '🤣', name: 'Yerlere Yatan Kahkaha', shortcode: ':yerlere_yatan:', tags: ['rofl', 'çok komik', 'kahkaha', 'laugh'], category: 'faces' },
  { emoji: '😂', name: 'Sevinç Gözyaşı', shortcode: ':sevinc_gozyasi:', tags: ['kahkaha', 'komik', 'lol', 'joy'], category: 'faces' },
  { emoji: '🙂', name: 'Hafif Gülüş', shortcode: ':hafif_gulus:', tags: ['tamam', 'normal', 'slight'], category: 'faces' },
  { emoji: '🙃', name: 'Ters Yüz', shortcode: ':ters_yuz:', tags: ['ironi', 'şaka', 'upside'], category: 'faces' },
  { emoji: '🫠', name: 'Eriyen Yüz', shortcode: ':eriyen_yuz:', tags: ['utanma', 'sıcak', 'melt'], category: 'faces' },
  { emoji: '😉', name: 'Göz Kırpma', shortcode: ':goz_kirpma:', tags: ['wink', 'gizli', 'şaka'], category: 'faces' },
  { emoji: '😊', name: 'Utangaç Gülüş', shortcode: ':utangac_gulus:', tags: ['tatlı', 'sıcak', 'blush'], category: 'faces' },
  { emoji: '😇', name: 'Melek Yüzü', shortcode: ':melek:', tags: ['masum', 'angel', 'iyi'], category: 'faces' },
  { emoji: '🥰', name: 'Sevgi Dolu Yüz', shortcode: ':sevgi_dolu:', tags: ['sevgi', 'tatlı', 'hearts', 'love'], category: 'faces' },
  { emoji: '😍', name: 'Kalpli Gözler', shortcode: ':kalpli_gozler:', tags: ['aşk', 'beğeni', 'love', 'heart'], category: 'faces' },
  { emoji: '🤩', name: 'Yıldızlı Gözler', shortcode: ':yildizli_gozler:', tags: ['hayran', 'harika', 'star', 'wow'], category: 'faces' },
  { emoji: '😘', name: 'Öpücük Gönderen', shortcode: ':opucuk:', tags: ['kiss', 'sevgi', 'muah'], category: 'faces' },
  { emoji: '😗', name: 'Tatlı Öpücük', shortcode: ':tatli_opucuk:', tags: ['kiss', 'öpücük'], category: 'faces' },
  { emoji: '😚', name: 'Kızarmış Öpücük', shortcode: ':kizarmis_opucuk:', tags: ['utanma', 'öpücük'], category: 'faces' },
  { emoji: '😋', name: 'Lezzetli Yüz', shortcode: ':lezzetli:', tags: ['yemek', 'yum', 'nefis'], category: 'faces' },
  { emoji: '😛', name: 'Dil Çıkaran', shortcode: ':dil_cikaran:', tags: ['şaka', 'eğlence'], category: 'faces' },
  { emoji: '😜', name: 'Göz Kırpıp Dil Çıkaran', shortcode: ':sakaci:', tags: ['dil', 'şaka', 'wink'], category: 'faces' },
  { emoji: '🤪', name: 'Çılgın Yüz', shortcode: ':cilgin:', tags: ['zany', 'eğlence', 'deli'], category: 'faces' },
  { emoji: '😝', name: 'Şakacı Kahkaha', shortcode: ':sakaci_kahkaha:', tags: ['komik', 'oyunbaz'], category: 'faces' },
  { emoji: '🤑', name: 'Para Gözlü', shortcode: ':para_gozlu:', tags: ['zengin', 'ödül', 'orbs', 'money'], category: 'faces' },
  { emoji: '🤗', name: 'Sarılan Yüz', shortcode: ':sarilan_yuz:', tags: ['kucaklama', 'hug', 'sıcak'], category: 'faces' },
  { emoji: '🤭', name: 'Elini Ağzına Kapatan', shortcode: ':kikirdama:', tags: ['gizli gülüş', 'tatlı', 'oops'], category: 'faces' },
  { emoji: '🫢', name: 'Şaşkın Kıkırdama', shortcode: ':saskin_kikirdama:', tags: ['şaşırma', 'gizli', 'gasp'], category: 'faces' },
  { emoji: '🫣', name: 'Parmak Arasından Bakan', shortcode: ':gizlice_bakan:', tags: ['merak', 'sürpriz', 'peek'], category: 'faces' },
  { emoji: '🤫', name: 'Sessizlik İşareti', shortcode: ':sessiz:', tags: ['sus', 'sır', 'shush'], category: 'faces' },
  { emoji: '🤔', name: 'Derin Düşünen', shortcode: ':dusunen:', tags: ['think', 'merak', 'soru'], category: 'faces' },
  { emoji: '🫡', name: 'Selam Veren Yüz', shortcode: ':selam_yuzu:', tags: ['salute', 'emredersin', 'saygı'], category: 'faces' },
  { emoji: '🤐', name: 'Fermuar Ağız', shortcode: ':fermuar_agiz:', tags: ['sır', 'sessiz', 'zipper'], category: 'faces' },
  { emoji: '🤨', name: 'Tek Kaşı Kalkık', shortcode: ':tek_kas:', tags: ['şüphe', 'ilginç', 'sus'], category: 'faces' },
  { emoji: '😐', name: 'İfadesiz Yüz', shortcode: ':ifadesiz:', tags: ['ciddi', 'nötr', 'neutral'], category: 'faces' },
  { emoji: '😑', name: 'Duygusuz Yüz', shortcode: ':duygusuz:', tags: ['bıkkın', 'yorum yok'], category: 'faces' },
  { emoji: '😶', name: 'Ağızsız Yüz', shortcode: ':agizsiz:', tags: ['sözsüz', 'sessiz'], category: 'faces' },
  { emoji: '🫥', name: 'Görünmez Yüz', shortcode: ':gorunmez:', tags: ['gizli', 'sessiz', 'dotted'], category: 'faces' },
  { emoji: '😶‍🌫️', name: 'Bulutlar İçinde', shortcode: ':bulutlu_kafa:', tags: ['sis', 'dalgın', 'fog'], category: 'faces' },
  { emoji: '😏', name: 'Kendinden Emin', shortcode: ':kendinden_emin:', tags: ['smirk', 'ima', 'havalı'], category: 'faces' },
  { emoji: '😒', name: 'Memnuniyetsiz', shortcode: ':memnuniyetsiz:', tags: ['yan bakış', 'sıkılmış'], category: 'faces' },
  { emoji: '🙄', name: 'Göz Deviren', shortcode: ':goz_deviren:', tags: ['off', 'cidden mi', 'eyeroll'], category: 'faces' },
  { emoji: '😬', name: 'Gergin Sırıtma', shortcode: ':gergin:', tags: ['eyvah', 'garip', 'yikes'], category: 'faces' },
  { emoji: '😮‍💨', name: 'Derin Nefes', shortcode: ':derin_nefes:', tags: ['oh be', 'yorgun', 'sigh'], category: 'faces' },
  { emoji: '😌', name: 'Huzurlu Yüz', shortcode: ':huzurlu:', tags: ['rahat', 'sakin', 'relieved'], category: 'faces' },
  { emoji: '😔', name: 'Dalgın Yüz', shortcode: ':dalgin:', tags: ['üzgün', 'düşünceli'], category: 'faces' },
  { emoji: '😪', name: 'Uykusu Gelmiş', shortcode: ':uykusu_gelmis:', tags: ['uyku', 'dinlen'], category: 'faces' },
  { emoji: '🤤', name: 'Ağzı Sulanan', shortcode: ':agzi_sulanan:', tags: ['lezzet', 'iştah'], category: 'faces' },
  { emoji: '😴', name: 'Uyuyan Yüz', shortcode: ':uyuyan:', tags: ['uyku', 'sleep', 'gece', 'zzz'], category: 'faces' },
  { emoji: '😷', name: 'Maskeli Yüz', shortcode: ':maskeli:', tags: ['sağlık', 'hasta', 'mask'], category: 'faces' },
  { emoji: '🤒', name: 'Ateşli Yüz', shortcode: ':atesli:', tags: ['hasta', 'geçmiş olsun'], category: 'faces' },
  { emoji: '🤕', name: 'Sargılı Yüz', shortcode: ':sargili:', tags: ['kaza', 'yara', 'oof'], category: 'faces' },
  { emoji: '🤢', name: 'Midesi Bulanan', shortcode: ':bulanti:', tags: ['iğrenme', 'hasta'], category: 'faces' },
  { emoji: '🤧', name: 'Hapşıran Yüz', shortcode: ':hapsiran:', tags: ['çok yaşa', 'soğuk algınlığı'], category: 'faces' },
  { emoji: '🥵', name: 'Çok Sıcaklamış', shortcode: ':sicaklamis:', tags: ['sıcak', 'ter', 'hot'], category: 'faces' },
  { emoji: '🥶', name: 'Donmuş Yüz', shortcode: ':donmus:', tags: ['soğuk', 'buz', 'cold'], category: 'faces' },
  { emoji: '🥴', name: 'Başı Dönmüş', shortcode: ':basi_donmus:', tags: ['sersem', 'woozy'], category: 'faces' },
  { emoji: '😵‍💫', name: 'Spiral Gözler', shortcode: ':spiral_gozler:', tags: ['hipnoz', 'karmaşık', 'dizzy'], category: 'faces' },
  { emoji: '🤯', name: 'Beyni Patlayan', shortcode: ':beyni_patlayan:', tags: ['mindblown', 'bomba', 'vay'], category: 'faces' },
  { emoji: '🤠', name: 'Kovboy Şapkalı', shortcode: ':kovboy:', tags: ['yeehaw', 'şapka'], category: 'faces' },
  { emoji: '🥳', name: 'Parti Yüzü', shortcode: ':parti_yuzu:', tags: ['kutlama', 'doğum günü', 'party', 'konfeti'], category: 'faces' },
  { emoji: '🥸', name: 'Kılık Değiştirmiş', shortcode: ':kilik_degistirmis:', tags: ['gizli', 'bıyık', 'gözlük'], category: 'faces' },
  { emoji: '😎', name: 'Güneş Gözlüklü Havalı', shortcode: ':havali:', tags: ['gözlük', 'cool', 'karizma'], category: 'faces' },
  { emoji: '🤓', name: 'Meraklı Gözlüklü', shortcode: ':merakli:', tags: ['kod', 'gözlük', 'nerd', 'bilgi'], category: 'faces' },
  { emoji: '🧐', name: 'İnceleyen Monokl', shortcode: ':inceleyen:', tags: ['monokl', 'araştırma', 'merak', 'inspect'], category: 'faces' },
  { emoji: '😕', name: 'Kafası Karışık', shortcode: ':kafasi_karisik:', tags: ['emin değil', 'karmaşık'], category: 'faces' },
  { emoji: '🫤', name: 'Kararsız Yüz', shortcode: ':kararsiz:', tags: ['eh', 'kararsız'], category: 'faces' },
  { emoji: '😟', name: 'Endişeli Yüz', shortcode: ':endiseli:', tags: ['kaygı', 'merak'], category: 'faces' },
  { emoji: '😮', name: 'Hayretle Açılmış Ağız', shortcode: ':hayret:', tags: ['şaşırma', 'wow', 'omg'], category: 'faces' },
  { emoji: '😲', name: 'Şok Olmuş Yüz', shortcode: ':sok:', tags: ['şaşkın', 'inanılmaz'], category: 'faces' },
  { emoji: '😳', name: 'Kızarmış Şaşkın', shortcode: ':utanc:', tags: ['flushed', 'şaşırma'], category: 'faces' },
  { emoji: '🥺', name: 'Masum Bakış', shortcode: ':masum_bakis:', tags: ['lütfen', 'pleading', 'tatlı'], category: 'faces' },
  { emoji: '🥹', name: 'Duygulanmış Gözyaşı', shortcode: ':duygulanmis:', tags: ['mutlu gözyaşı', 'minnet', 'tears'], category: 'faces' },
  { emoji: '😢', name: 'Üzgün Gözyaşı', shortcode: ':uzgun:', tags: ['hüzün', 'sad'], category: 'faces' },
  { emoji: '😭', name: 'Hıçkırarak Ağlayan', shortcode: ':aglayan:', tags: ['üzgün', 'cry', 'dram'], category: 'faces' },
  { emoji: '😱', name: 'Dehşete Düşmüş', shortcode: ':dehset:', tags: ['korku', 'çığlık', 'scream'], category: 'faces' },
  { emoji: '😤', name: 'Kararlı ve Hırslı', shortcode: ':kararli:', tags: ['öfke', 'azim', 'huff'], category: 'faces' },
  { emoji: '😠', name: 'Sinirli Yüz', shortcode: ':sinirli:', tags: ['kızgın', 'angry'], category: 'faces' },
  { emoji: '😡', name: 'Çok Kızgın', shortcode: ':cok_kizgin:', tags: ['sinir', 'angry', 'rage'], category: 'faces' },
  { emoji: '🤬', name: 'Sembollerle Öfkeli', shortcode: ':ofkeli_sansur:', tags: ['küfür sansür', 'öfke'], category: 'faces' },
  { emoji: '😈', name: 'Yaramaz Gülüş', shortcode: ':yaramaz:', tags: ['şeytan', 'şaka', 'mor'], category: 'faces' },
  { emoji: '🤡', name: 'Palyaço', shortcode: ':palyaco:', tags: ['şaka', 'komik', 'clown'], category: 'faces' },

  // ==================== JESTLER & KİŞİLER (GESTURES) ====================
  { emoji: '👋', name: 'El Sallama', shortcode: ':el_sallama:', tags: ['merhaba', 'selam', 'hoşçakal', 'wave', 'hi'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤚', name: 'Kaldırılmış El', shortcode: ':kaldirilmis_el:', tags: ['dur', 'selam', 'el'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🖐️', name: 'Açık Beş Parmak', shortcode: ':acik_el:', tags: ['beşlik', 'merhaba', 'dur'], category: 'gestures', supportsSkinTone: true },
  { emoji: '✋', name: 'Dur Eli', shortcode: ':dur_eli:', tags: ['beşlik', 'dur', 'stop'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👌', name: 'Mükemmel İşareti', shortcode: ':mukemmel:', tags: ['tamam', 'ok', 'harika'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤌', name: 'Şef Öpücüğü', shortcode: ':sef_opucugu:', tags: ['kusursuz', 'chef', 'nefis'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤏', name: 'Azıcık İşareti', shortcode: ':azicik:', tags: ['küçük', 'biraz', 'minik'], category: 'gestures', supportsSkinTone: true },
  { emoji: '✌️', name: 'Zafer ve Barış', shortcode: ':zafer:', tags: ['peace', 'victory', 'selam'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤞', name: 'Şans Dileme', shortcode: ':sans_dile:', tags: ['şans', 'luck', 'umut'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🫰', name: 'Parmak Kalp', shortcode: ':parmak_kalp:', tags: ['sevgi', 'para', 'pop'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤟', name: 'Seni Seviyorum Eli', shortcode: ':seni_seviyorum_eli:', tags: ['love', 'rock', 'sevgi'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤘', name: 'Rock İşareti', shortcode: ':rock_on:', tags: ['müzik', 'konser', 'metal'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤙', name: 'Ara Beni İşareti', shortcode: ':ara_beni:', tags: ['shaka', 'rahat', 'chill'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👈', name: 'Sola İşaret', shortcode: ':sola_isaret:', tags: ['sol', 'yön', 'bak'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👉', name: 'Sağa İşaret', shortcode: ':saga_isaret:', tags: ['sağ', 'yön', 'bak'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👆', name: 'Yukarı İşaret', shortcode: ':yukari_isaret:', tags: ['yukarı', 'mesaj'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👇', name: 'Aşağı İşaret', shortcode: ':asagi_isaret:', tags: ['aşağı', 'buraya bak'], category: 'gestures', supportsSkinTone: true },
  { emoji: '☝️', name: 'Bir Dakika / Haklı', shortcode: ':bir_dakika:', tags: ['not', 'uyarı', 'işaret'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🫵', name: 'Seni Gösteren Parmak', shortcode: ':sen:', tags: ['you', 'hedef', 'seçim'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👍', name: 'Beğendim', shortcode: ':begendim:', tags: ['onay', 'evet', 'like', 'thumbsup'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👎', name: 'Beğenmedim', shortcode: ':begenmedim:', tags: ['hayır', 'dislike', 'thumbsdown'], category: 'gestures', supportsSkinTone: true },
  { emoji: '✊', name: 'Dayanışma Yumruğu', shortcode: ':yumruk:', tags: ['dayanışma', 'fist', 'güç'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👊', name: 'Yumruk Tokuşturma', shortcode: ':bro_fist:', tags: ['selam', 'dost', 'güç'], category: 'gestures', supportsSkinTone: true },
  { emoji: '👏', name: 'Alkış', shortcode: ':alkis:', tags: ['tebrik', 'bravo', 'clap'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🙌', name: 'Kutlama Elleri', shortcode: ':kutlama_elleri:', tags: ['harika', 'yaşasın', 'celebrate'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🫶', name: 'Kalp Yapan Eller', shortcode: ':kalp_elleri:', tags: ['sevgi', 'teşekkür', 'heart', 'thanks'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤝', name: 'El Sıkışma', shortcode: ':anlastik:', tags: ['el sıkışma', 'handshake', 'ortak'], category: 'gestures' },
  { emoji: '🙏', name: 'Teşekkür ve Rica', shortcode: ':tesekkur:', tags: ['sağol', 'lütfen', 'thanks', 'pray'], category: 'gestures', supportsSkinTone: true },
  { emoji: '✍️', name: 'Not Alan El', shortcode: ':yazan_el:', tags: ['not', 'yazı', 'imza'], category: 'gestures', supportsSkinTone: true },
  { emoji: '💪', name: 'Güçlü Kol', shortcode: ':guc:', tags: ['kas', 'güçlü', 'devam', 'strong'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🧠', name: 'Beyin', shortcode: ':beyin:', tags: ['zeka', 'fikir', 'smart', 'brain'], category: 'gestures' },
  { emoji: '👀', name: 'İzleyen Gözler', shortcode: ':gozler:', tags: ['bak', 'dikkat', 'izle', 'eyes'], category: 'gestures' },
  { emoji: '🫂', name: 'Sıcak Sarılma', shortcode: ':sarilma:', tags: ['destek', 'dostluk', 'hug'], category: 'gestures' },
  { emoji: '🙋', name: 'Söz İsteyen', shortcode: ':el_kaldiran:', tags: ['ben', 'soru', 'gönüllü'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤦', name: 'Eyvah / Facepalm', shortcode: ':eyvah:', tags: ['hata', 'facepalm', 'inanamıyorum'], category: 'gestures', supportsSkinTone: true },
  { emoji: '🤷', name: 'Omuz Silkme', shortcode: ':bilmem:', tags: ['belki', 'shrug', 'kim bilir'], category: 'gestures', supportsSkinTone: true },
  { emoji: '💃', name: 'Dans Eden', shortcode: ':dans:', tags: ['parti', 'müzik', 'kutlama'], category: 'gestures', supportsSkinTone: true },

  // ==================== KALPLER & TEPKİLER (HEARTS) ====================
  { emoji: '❤️', name: 'Kırmızı Kalp', shortcode: ':kirmizi_kalp:', tags: ['aşk', 'kalp', 'sevgi', 'heart'], category: 'hearts' },
  { emoji: '🧡', name: 'Turuncu Kalp', shortcode: ':turuncu_kalp:', tags: ['tilki', 'sıcak', 'kalp'], category: 'hearts' },
  { emoji: '💛', name: 'Sarı Kalp', shortcode: ':sari_kalp:', tags: ['altın', 'kalp', 'sarı'], category: 'hearts' },
  { emoji: '💚', name: 'Yeşil Kalp', shortcode: ':yesil_kalp:', tags: ['yeşil', 'kalp', 'doğa'], category: 'hearts' },
  { emoji: '🩵', name: 'Açık Mavi Kalp', shortcode: ':acik_mavi_kalp:', tags: ['gökyüzü', 'buz', 'kalp'], category: 'hearts' },
  { emoji: '💙', name: 'Mavi Kalp', shortcode: ':mavi_kalp:', tags: ['mavi', 'kalp', 'blue'], category: 'hearts' },
  { emoji: '💜', name: 'Mor Kalp', shortcode: ':mor_kalp:', tags: ['indigo', 'kalp', 'mor', 'purple'], category: 'hearts' },
  { emoji: '🖤', name: 'Siyah Kalp', shortcode: ':siyah_kalp:', tags: ['siyah', 'kalp', 'gece'], category: 'hearts' },
  { emoji: '🤍', name: 'Beyaz Kalp', shortcode: ':beyaz_kalp:', tags: ['saf', 'temiz', 'kalp'], category: 'hearts' },
  { emoji: '🩷', name: 'Pembe Kalp', shortcode: ':pembe_kalp:', tags: ['tatlı', 'pembe', 'kalp'], category: 'hearts' },
  { emoji: '💖', name: 'Parlayan Kalp', shortcode: ':parlayan_kalp:', tags: ['ışıltı', 'sevgi', 'sparkling'], category: 'hearts' },
  { emoji: '💗', name: 'Büyüyen Kalp', shortcode: ':buyuyen_kalp:', tags: ['heyecan', 'nabız', 'sevgi'], category: 'hearts' },
  { emoji: '💓', name: 'Çarpan Kalp', shortcode: ':carpan_kalp:', tags: ['heyecan', 'kalp atışı'], category: 'hearts' },
  { emoji: '💞', name: 'Dönen Kalpler', shortcode: ':donen_kalpler:', tags: ['uyum', 'sevgi', 'bağ'], category: 'hearts' },
  { emoji: '💘', name: 'Ok Saplanmış Kalp', shortcode: ':oklu_kalp:', tags: ['aşk', 'cupid'], category: 'hearts' },
  { emoji: '💝', name: 'Kurdeleli Kalp', shortcode: ':hediye_kalp:', tags: ['hediye', 'özel'], category: 'hearts' },
  { emoji: '❤️‍🔥', name: 'Ateşli Kalp', shortcode: ':atesli_kalp:', tags: ['tutku', 'efsane', 'sevgi'], category: 'hearts' },
  { emoji: '💔', name: 'Kırık Kalp', shortcode: ':kirik_kalp:', tags: ['üzüntü', 'ayrılık'], category: 'hearts' },
  { emoji: '💯', name: 'Tam Yüz Puan', shortcode: ':yuz_puan:', tags: ['tam', 'mükemmel', '100'], category: 'hearts' },
  { emoji: '💢', name: 'Öfke Simgesi', shortcode: ':ofke_simgesi:', tags: ['anime', 'sinir'], category: 'hearts' },
  { emoji: '💥', name: 'Patlama Efekti', shortcode: ':patlama:', tags: ['boom', 'etki', 'patlama'], category: 'hearts' },
  { emoji: '💫', name: 'Parlayan Yıldız İzi', shortcode: ':yildiz_izi:', tags: ['yıldız', 'parıltı', 'dizzy'], category: 'hearts' },
  { emoji: '💦', name: 'Su Damlaları', shortcode: ':su_damlasi:', tags: ['ter', 'emek', 'su'], category: 'hearts' },
  { emoji: '💨', name: 'Hızlı Rüzgar', shortcode: ':hizli:', tags: ['koş', 'hız', 'dash'], category: 'hearts' },
  { emoji: '💬', name: 'Konuşma Balonu', shortcode: ':konusma_balonu:', tags: ['sohbet', 'mesaj', 'chat'], category: 'hearts' },
  { emoji: '💭', name: 'Düşünce Balonu', shortcode: ':dusunce_balonu:', tags: ['hayal', 'fikir'], category: 'hearts' },

  // ==================== HAYVANLAR & DOĞA (NATURE) ====================
  { emoji: '🦊', name: 'Tilki', shortcode: ':tilki:', tags: ['tilki', 'fox', 'kurnaz'], category: 'nature' },
  { emoji: '🐱', name: 'Kedi', shortcode: ':kedi:', tags: ['kedi', 'cat', 'tatlı'], category: 'nature' },
  { emoji: '🐶', name: 'Köpek', shortcode: ':kopek:', tags: ['köpek', 'dog', 'dost'], category: 'nature' },
  { emoji: '🐺', name: 'Kurt', shortcode: ':kurt:', tags: ['wolf', 'sürü', 'gece'], category: 'nature' },
  { emoji: '🦁', name: 'Aslan', shortcode: ':aslan:', tags: ['kral', 'cesur', 'lion'], category: 'nature' },
  { emoji: '🐯', name: 'Kaplan', shortcode: ':kaplan:', tags: ['güç', 'tiger'], category: 'nature' },
  { emoji: '🐼', name: 'Panda', shortcode: ':panda:', tags: ['tatlı', 'bambu'], category: 'nature' },
  { emoji: '🐨', name: 'Koala', shortcode: ':koala:', tags: ['uyku', 'sevimli'], category: 'nature' },
  { emoji: '🐸', name: 'Kurbağa', shortcode: ':kurbaga:', tags: ['pepe', 'frog', 'mem'], category: 'nature' },
  { emoji: '🐰', name: 'Tavşan', shortcode: ':tavsan:', tags: ['hızlı', 'tatlı', 'bunny'], category: 'nature' },
  { emoji: '🐻', name: 'Ayı', shortcode: ':ayi:', tags: ['güçlü', 'bear'], category: 'nature' },
  { emoji: '🦉', name: 'Baykuş', shortcode: ':baykus:', tags: ['gece', 'bilge', 'owl'], category: 'nature' },
  { emoji: '🦅', name: 'Kartal', shortcode: ':kartal:', tags: ['yüksek', 'keskin'], category: 'nature' },
  { emoji: '🐧', name: 'Penguen', shortcode: ':penguen:', tags: ['linux', 'kış', 'sevimli'], category: 'nature' },
  { emoji: '🦆', name: 'Ördek', shortcode: ':ordek:', tags: ['debug', 'duck'], category: 'nature' },
  { emoji: '🦄', name: 'Tekboynuz', shortcode: ':tekboynuz:', tags: ['nadir', 'unicorn', 'sihir'], category: 'nature' },
  { emoji: '🐝', name: 'Arı', shortcode: ':ari:', tags: ['çalışkan', 'bal'], category: 'nature' },
  { emoji: '🦋', name: 'Kelebek', shortcode: ':kelebek:', tags: ['hafif', 'doğa', 'butterfly'], category: 'nature' },
  { emoji: '🐢', name: 'Kaplumbağa', shortcode: ':kaplumbaga:', tags: ['yavaş mod', 'sabır', 'turtle'], category: 'nature' },
  { emoji: '🐙', name: 'Ahtapot', shortcode: ':ahtapot:', tags: ['deniz', 'çoklu', 'github'], category: 'nature' },
  { emoji: '🐳', name: 'Balina', shortcode: ':balina:', tags: ['okyanus', 'docker'], category: 'nature' },
  { emoji: '🦈', name: 'Köpekbalığı', shortcode: ':kopekbaligi:', tags: ['deniz', 'hızlı'], category: 'nature' },
  { emoji: '🐉', name: 'Ejderha', shortcode: ':ejderha:', tags: ['efsane', 'oyun', 'dragon'], category: 'nature' },
  { emoji: '🌸', name: 'Kiraz Çiçeği', shortcode: ':kiraz_cicegi:', tags: ['bahar', 'çiçek', 'sakura'], category: 'nature' },
  { emoji: '🌹', name: 'Kırmızı Gül', shortcode: ':gul:', tags: ['çiçek', 'sevgi'], category: 'nature' },
  { emoji: '🌻', name: 'Ayçiçeği', shortcode: ':aycicegi:', tags: ['güneş', 'yaz'], category: 'nature' },
  { emoji: '🍀', name: 'Dört Yapraklı Yonca', shortcode: ':yonca:', tags: ['şans', 'doğa', 'luck'], category: 'nature' },
  { emoji: '🌲', name: 'Çam Ağacı', shortcode: ':cam_agaci:', tags: ['orman', 'doğa'], category: 'nature' },
  { emoji: '🌊', name: 'Okyanus Dalgası', shortcode: ':dalga:', tags: ['deniz', 'sörf', 'wave'], category: 'nature' },
  { emoji: '🌈', name: 'Gökkuşağı', shortcode: ':gokkusagi:', tags: ['renkli', 'rainbow'], category: 'nature' },
  { emoji: '☀️', name: 'Parlak Güneş', shortcode: ':gunes:', tags: ['günaydın', 'sabah', 'sun'], category: 'nature' },
  { emoji: '❄️', name: 'Kar Tanesi', shortcode: ':kar_tanesi:', tags: ['soğuk', 'kış', 'buz'], category: 'nature' },
  { emoji: '⛈️', name: 'Fırtına Bulutu', shortcode: ':firtina:', tags: ['yağmur', 'şimşek', 'hava'], category: 'nature' },

  // ==================== YİYECEK & İÇECEK (FOOD) ====================
  { emoji: '☕', name: 'Sıcak Kahve', shortcode: ':kahve:', tags: ['mola', 'sabah', 'coffee'], category: 'food' },
  { emoji: '🍵', name: 'Yeşil Çay', shortcode: ':cay:', tags: ['çay', 'mola', 'tea'], category: 'food' },
  { emoji: '🧋', name: 'Bubble Tea', shortcode: ':bubble_tea:', tags: ['içecek', 'boba'], category: 'food' },
  { emoji: '🧃', name: 'Meyve Suyu', shortcode: ':meyve_suyu:', tags: ['ferah', 'içecek'], category: 'food' },
  { emoji: '🥤', name: 'Soğuk İçecek', shortcode: ':soguk_icecek:', tags: ['kola', 'sinema'], category: 'food' },
  { emoji: '🍕', name: 'Pizza Dilimi', shortcode: ':pizza:', tags: ['yemek', 'parti', 'dilim'], category: 'food' },
  { emoji: '🍔', name: 'Hamburger', shortcode: ':burger:', tags: ['yemek', 'fastfood'], category: 'food' },
  { emoji: '🍟', name: 'Patates Kızartması', shortcode: ':patates:', tags: ['atıştırmalık', 'fries'], category: 'food' },
  { emoji: '🌮', name: 'Taco', shortcode: ':taco:', tags: ['meksika', 'yemek'], category: 'food' },
  { emoji: '🥪', name: 'Sandviç', shortcode: ':sandvic:', tags: ['öğle yemeği', 'atıştırmalık'], category: 'food' },
  { emoji: '🍜', name: 'Sıcak Ramen', shortcode: ':ramen:', tags: ['noodle', 'gece yemeği'], category: 'food' },
  { emoji: '🍣', name: 'Suşi', shortcode: ':susi:', tags: ['japon', 'sushi'], category: 'food' },
  { emoji: '🥐', name: 'Kruvasan', shortcode: ':kruvasan:', tags: ['kahvaltı', 'ekmek'], category: 'food' },
  { emoji: '🍩', name: 'Donut', shortcode: ':donut:', tags: ['tatlı', 'kahve yanı'], category: 'food' },
  { emoji: '🍪', name: 'Kurabiye', shortcode: ':kurabiye:', tags: ['çerez', 'cookie'], category: 'food' },
  { emoji: '🎂', name: 'Doğum Günü Pastası', shortcode: ':pasta:', tags: ['doğum günü', 'kutlama', 'cake'], category: 'food' },
  { emoji: '🍰', name: 'Pasta Dilimi', shortcode: ':pasta_dilimi:', tags: ['tatlı', 'kutlama'], category: 'food' },
  { emoji: '🍫', name: 'Çikolata', shortcode: ':cikolata:', tags: ['tatlı', 'enerji'], category: 'food' },
  { emoji: '🍿', name: 'Patlamış Mısır', shortcode: ':misir:', tags: ['film', 'yayın', 'drama'], category: 'food' },
  { emoji: '🍎', name: 'Kırmızı Elma', shortcode: ':elma:', tags: ['meyve', 'sağlıklı'], category: 'food' },
  { emoji: '🍓', name: 'Çilek', shortcode: ':cilek:', tags: ['meyve', 'tatlı'], category: 'food' },
  { emoji: '🍉', name: 'Karpuz', shortcode: ':karpuz:', tags: ['yaz', 'meyve'], category: 'food' },
  { emoji: '🍋', name: 'Limon', shortcode: ':limon:', tags: ['ekşi', 'ferah'], category: 'food' },
  { emoji: '🥑', name: 'Avokado', shortcode: ':avokado:', tags: ['kahvaltı', 'yeşil'], category: 'food' },

  // ==================== UZAY & BİLİM (COSMIC) ====================
  { emoji: '🪐', name: 'Halkalı Gezegen', shortcode: ':gezegen:', tags: ['uzay', 'gezegen', 'satürn', 'planet'], category: 'cosmic' },
  { emoji: '🚀', name: 'Fırlatma Roketi', shortcode: ':roket:', tags: ['hız', 'yayın', 'launch', 'rocket'], category: 'cosmic' },
  { emoji: '🛸', name: 'Uzay Gemisi (UFO)', shortcode: ':ufo:', tags: ['uzaylı', 'ufo', 'gizem'], category: 'cosmic' },
  { emoji: '🌌', name: 'Samanyolu Galaksisi', shortcode: ':galaksi:', tags: ['galaksi', 'uzay', 'galaxy', 'gece'], category: 'cosmic' },
  { emoji: '🌠', name: 'Kayan Yıldız', shortcode: ':kayan_yildiz:', tags: ['dilek', 'uzay', 'gece'], category: 'cosmic' },
  { emoji: '☄️', name: 'Kuyruklu Yıldız', shortcode: ':kuyruklu_yildiz:', tags: ['meteor', 'uzay', 'comet'], category: 'cosmic' },
  { emoji: '🌟', name: 'Parlayan Yıldız', shortcode: ':parlayan_yildiz:', tags: ['yıldız', 'özel', 'star'], category: 'cosmic' },
  { emoji: '⭐', name: 'Altın Yıldız', shortcode: ':yildiz:', tags: ['favori', 'star', 'puan'], category: 'cosmic' },
  { emoji: '🌙', name: 'Hilal Ay', shortcode: ':hilal_ay:', tags: ['gece', 'ay', 'moon'], category: 'cosmic' },
  { emoji: '🌕', name: 'Dolunay', shortcode: ':dolunay:', tags: ['gece', 'ay', 'fullmoon'], category: 'cosmic' },
  { emoji: '🌍', name: 'Dünya Küresi', shortcode: ':dunya:', tags: ['küresel', 'topluluk', 'earth'], category: 'cosmic' },
  { emoji: '✨', name: 'Parıltılar', shortcode: ':parilti:', tags: ['yeni', 'sihir', 'sparkles', 'parlak'], category: 'cosmic' },
  { emoji: '⚡', name: 'Yüksek Voltaj Şimşek', shortcode: ':simsek:', tags: ['hızlı', 'enerji', 'bolt', 'flash'], category: 'cosmic' },
  { emoji: '🔥', name: 'Alev', shortcode: ':ates:', tags: ['efsane', 'harika', 'fire', 'lit'], category: 'cosmic' },
  { emoji: '💎', name: 'Değerli Elmas', shortcode: ':elmas:', tags: ['değerli', 'nadir', 'diamond', 'gem'], category: 'cosmic' },
  { emoji: '🔮', name: 'Kristal Küre', shortcode: ':kristal_kure:', tags: ['gelecek', 'tahmin', 'magic'], category: 'cosmic' },
  { emoji: '🔭', name: 'Teleskop', shortcode: ':teleskop:', tags: ['keşif', 'gözlem', 'uzay'], category: 'cosmic' },
  { emoji: '🔬', name: 'Mikroskop', shortcode: ':mikroskop:', tags: ['bilim', 'analiz', 'incele'], category: 'cosmic' },
  { emoji: '🛰️', name: 'Uydu İstasyonu', shortcode: ':uydu:', tags: ['bağlantı', 'uzay', 'sinyal'], category: 'cosmic' },
  { emoji: '📡', name: 'Uydu Anteni', shortcode: ':anten:', tags: ['yayın', 'sinyal', 'radar'], category: 'cosmic' },
  { emoji: '🤖', name: 'Yapay Zeka / Bot', shortcode: ':robot:', tags: ['bot', 'otomasyon', 'robot'], category: 'cosmic' },
  { emoji: '👾', name: 'Piksel Uzaylı', shortcode: ':piksel_uzayli:', tags: ['oyun', 'pixel', 'bug', 'monster'], category: 'cosmic' },
  { emoji: '🐛', name: 'Yazılım Hatası (Bug)', shortcode: ':bocek:', tags: ['bug', 'hata', 'rapor', 'fix'], category: 'cosmic' },
  { emoji: '🧪', name: 'Deney Tüpü', shortcode: ':deney_tupu:', tags: ['beta', 'test', 'lab'], category: 'cosmic' },
  { emoji: '🧬', name: 'DNA Sarmalı', shortcode: ':dna:', tags: ['bilim', 'gen', 'yapı'], category: 'cosmic' },
  { emoji: '⚛️', name: 'Atom Simgesi', shortcode: ':atom:', tags: ['fizik', 'react', 'bilim'], category: 'cosmic' },
  { emoji: '👻', name: 'Sevimli Hayalet', shortcode: ':hayalet:', tags: ['boo', 'sürpriz', 'ghost'], category: 'cosmic' },
  { emoji: '💀', name: 'Kuru Kafa', shortcode: ':kuru_kafa:', tags: ['öldüm gülmekten', 'skull', 'lol'], category: 'cosmic' },

  // ==================== OYUN & AKTİVİTE (ACTIVITIES) ====================
  { emoji: '🎮', name: 'Oyun Kumandası', shortcode: ':oyun_kolu:', tags: ['oyun', 'gaming', 'controller'], category: 'activities' },
  { emoji: '🕹️', name: 'Arcade Kolu', shortcode: ':arcade:', tags: ['oyun', 'retro', 'joystick'], category: 'activities' },
  { emoji: '🎲', name: 'Oyun Zarı', shortcode: ':zar:', tags: ['şans', 'masa oyunu', 'dnd'], category: 'activities' },
  { emoji: '♟️', name: 'Satranç Piyonu', shortcode: ':satranc:', tags: ['strateji', 'oyun', 'chess'], category: 'activities' },
  { emoji: '🧩', name: 'Yapboz Parçası', shortcode: ':yapboz:', tags: ['eklenti', 'çözüm', 'puzzle'], category: 'activities' },
  { emoji: '🏆', name: 'Şampiyonluk Kupası', shortcode: ':kupa:', tags: ['kazanan', 'şampiyon', 'trophy', 'ödül'], category: 'activities' },
  { emoji: '🥇', name: 'Birincilik Madalyası', shortcode: ':birinci_madalya:', tags: ['lider', 'altın', 'gold', '1'], category: 'activities' },
  { emoji: '🥈', name: 'İkincilik Madalyası', shortcode: ':ikinci_madalya:', tags: ['gümüş', 'silver', '2'], category: 'activities' },
  { emoji: '🥉', name: 'Üçüncülük Madalyası', shortcode: ':ucuncu_madalya:', tags: ['bronz', 'bronze', '3'], category: 'activities' },
  { emoji: '🎖️', name: 'Onur Nişanı', shortcode: ':onur_nisani:', tags: ['rozet', 'madalya', 'badge'], category: 'activities' },
  { emoji: '🏅', name: 'Spor Madalyası', shortcode: ':spor_madalyasi:', tags: ['başarı', 'ödül'], category: 'activities' },
  { emoji: '🎯', name: 'Tam İsabet Hedef', shortcode: ':hedef:', tags: ['tam isabet', 'target', 'odak'], category: 'activities' },
  { emoji: '⚔️', name: 'Çapraz Kılıçlar', shortcode: ':kiliclar:', tags: ['savaş', 'düello', 'vs'], category: 'activities' },
  { emoji: '🛡️', name: 'Savunma Kalkanı', shortcode: ':kalkan:', tags: ['güvenlik', 'koruma', 'shield', 'mod'], category: 'activities' },
  { emoji: '👑', name: 'Kraliyet Tacı', shortcode: ':tac:', tags: ['kral', 'kurucu', 'crown', 'vip'], category: 'activities' },
  { emoji: '🎉', name: 'Konfeti Patlaması', shortcode: ':konfeti:', tags: ['kutlama', 'parti', 'party', 'tebrik'], category: 'activities' },
  { emoji: '🎊', name: 'Konfeti Topu', shortcode: ':parti_topu:', tags: ['kutlama', 'şölen'], category: 'activities' },
  { emoji: '🎈', name: 'Parti Balonu', shortcode: ':balon:', tags: ['doğum günü', 'parti'], category: 'activities' },
  { emoji: '🎁', name: 'Hediye Paketi', shortcode: ':hediye:', tags: ['sürpriz', 'paket', 'gift'], category: 'activities' },
  { emoji: '🪩', name: 'Disko Topu', shortcode: ':disko:', tags: ['parti', 'dans', 'parıltı'], category: 'activities' },
  { emoji: '🎨', name: 'Boya Paleti', shortcode: ':palet:', tags: ['tasarım', 'sanat', 'tema', 'art'], category: 'activities' },
  { emoji: '🎬', name: 'Sinema Klaketi', shortcode: ':klaket:', tags: ['video', 'film', 'sahne'], category: 'activities' },
  { emoji: '🎤', name: 'Sahne Mikrofonu', shortcode: ':sahne_mikrofonu:', tags: ['karaoke', 'konser', 'şarkı'], category: 'activities' },
  { emoji: '🎧', name: 'Stüdyo Kulaklık', shortcode: ':kulaklik:', tags: ['müzik', 'ses', 'audio', 'headphones'], category: 'activities' },
  { emoji: '🎵', name: 'Müzik Notası', shortcode: ':nota:', tags: ['şarkı', 'melodi', 'music'], category: 'activities' },
  { emoji: '🎸', name: 'Elektro Gitar', shortcode: ':gitar:', tags: ['rock', 'müzik'], category: 'activities' },
  { emoji: '⚽', name: 'Futbol Topu', shortcode: ':futbol:', tags: ['maç', 'spor'], category: 'activities' },
  { emoji: '🏀', name: 'Basketbol Topu', shortcode: ':basketbol:', tags: ['potaya', 'spor'], category: 'activities' },

  // ==================== NESNELER & SEMBOLLER (OBJECTS) ====================
  { emoji: '🎙️', name: 'Yayıncı Mikrofonu', shortcode: ':studyo_mikrofon:', tags: ['sesli', 'podcast', 'mic', 'kayıt'], category: 'objects' },
  { emoji: '🔊', name: 'Yüksek Ses Hoparlörü', shortcode: ':hoparlor:', tags: ['ses', 'müzik', 'speaker'], category: 'objects' },
  { emoji: '🔇', name: 'Sessiz Hoparlör', shortcode: ':sessiz_hoparlor:', tags: ['sustur', 'mute'], category: 'objects' },
  { emoji: '📸', name: 'Flaşlı Kamera', shortcode: ':kamera:', tags: ['fotoğraf', 'çekim', 'photo'], category: 'objects' },
  { emoji: '💻', name: 'Dizüstü Bilgisayar', shortcode: ':dizustu:', tags: ['kod', 'yazılım', 'laptop', 'dev'], category: 'objects' },
  { emoji: '⌨️', name: 'Mekanik Klavye', shortcode: ':klavye:', tags: ['yazı', 'mekanik', 'keyboard'], category: 'objects' },
  { emoji: '🖥️', name: 'Masaüstü Ekran', shortcode: ':ekran:', tags: ['monitör', 'ekran paylaşımı'], category: 'objects' },
  { emoji: '📱', name: 'Akıllı Telefon', shortcode: ':telefon:', tags: ['mobil', 'uygulama'], category: 'objects' },
  { emoji: '🔔', name: 'Bildirim Zili', shortcode: ':zil:', tags: ['bildirim', 'duyuru', 'bell'], category: 'objects' },
  { emoji: '🔕', name: 'Kapalı Bildirim', shortcode: ':sessiz_zil:', tags: ['rahatsız etme', 'sessiz'], category: 'objects' },
  { emoji: '📣', name: 'Duyuru Megafonu', shortcode: ':megafon:', tags: ['duyuru', 'haber'], category: 'objects' },
  { emoji: '📌', name: 'Sabitleme Raptiyesi', shortcode: ':raptiye:', tags: ['sabitle', 'önemli', 'pin'], category: 'objects' },
  { emoji: '🔖', name: 'Yer İmi', shortcode: ':yer_imi:', tags: ['kaydet', 'bookmark'], category: 'objects' },
  { emoji: '📝', name: 'Not Defteri', shortcode: ':not_defteri:', tags: ['not', 'yazı', 'rapor'], category: 'objects' },
  { emoji: '📅', name: 'Etkinlik Takvimi', shortcode: ':takvim:', tags: ['tarih', 'plan', 'etkinlik'], category: 'objects' },
  { emoji: '⏰', name: 'Çalar Saat', shortcode: ':alarm:', tags: ['hatırlatıcı', 'zaman', 'clock'], category: 'objects' },
  { emoji: '🧭', name: 'Keşif Pusulası', shortcode: ':pusula:', tags: ['keşfet', 'yön', 'compass'], category: 'objects' },
  { emoji: '🔒', name: 'Kapalı Kilit', shortcode: ':kilit:', tags: ['gizli', 'güvenli', 'lock'], category: 'objects' },
  { emoji: '🔓', name: 'Açık Kilit', shortcode: ':acik_kilit:', tags: ['açık', 'erişim'], category: 'objects' },
  { emoji: '🔑', name: 'Erişim Anahtarı', shortcode: ':anahtar:', tags: ['erişim', 'şifre', 'key'], category: 'objects' },
  { emoji: '🛠️', name: 'Çekiç ve Anahtar', shortcode: ':aletler:', tags: ['düzeltme', 'onarım', 'fix', 'ayar'], category: 'objects' },
  { emoji: '⚙️', name: 'Ayar Dişlisi', shortcode: ':ayar_dislisi:', tags: ['ayarlar', 'sistem', 'gear'], category: 'objects' },
  { emoji: '🔗', name: 'Bağlantı Zinciri', shortcode: ':baglanti:', tags: ['link', 'davet', 'url'], category: 'objects' },
  { emoji: '📎', name: 'Ataç', shortcode: ':atac:', tags: ['dosya', 'ek', 'attach'], category: 'objects' },
  { emoji: '🏷️', name: 'Etiket', shortcode: ':etiket:', tags: ['tag', 'rol', 'rozet'], category: 'objects' },
  { emoji: '💡', name: 'Fikir Ampulü', shortcode: ':ampul:', tags: ['fikir', 'öneri', 'idea'], category: 'objects' },
  { emoji: '📜', name: 'Kurallar Parşömeni', shortcode: ':parsomen:', tags: ['kural', 'belge', 'rules'], category: 'objects' },
  { emoji: '🔍', name: 'Büyüteç', shortcode: ':buyutec:', tags: ['ara', 'incele', 'search'], category: 'objects' },
  { emoji: '✅', name: 'Yeşil Onay İşareti', shortcode: ':onay:', tags: ['tamam', 'doğru', 'check', 'ok'], category: 'objects' },
  { emoji: '❌', name: 'Kırmızı Çarpı', shortcode: ':carpi:', tags: ['iptal', 'yanlış', 'hata', 'cross'], category: 'objects' },
  { emoji: '⚠️', name: 'Dikkat Uyarısı', shortcode: ':uyari:', tags: ['dikkat', 'uyarı', 'warning'], category: 'objects' },
  { emoji: '🚫', name: 'Yasak İşareti', shortcode: ':yasak:', tags: ['engel', 'kural dışı'], category: 'objects' },
  { emoji: '❓', name: 'Soru İşareti', shortcode: ':soru:', tags: ['destek', 'merak', 'question'], category: 'objects' },
  { emoji: '❗', name: 'Ünlem İşareti', shortcode: ':unlem:', tags: ['önemli', 'dikkat'], category: 'objects' },
  { emoji: '🚩', name: 'Kırmızı Bayrak', shortcode: ':bayrak:', tags: ['rapor', 'uyarı', 'flag'], category: 'objects' },
  { emoji: '🆕', name: 'Yeni Rozeti', shortcode: ':yeni:', tags: ['güncelleme', 'new'], category: 'objects' },
];

export const ORBIT_EMOJI_CATALOG: OrbitEmojiEntry[] = (() => {
  const seen = new Set<string>();
  const deduped: OrbitEmojiEntry[] = [];
  for (const item of RAW_EMOJI_CATALOG) {
    if (!seen.has(item.emoji)) {
      seen.add(item.emoji);
      deduped.push(item);
    }
  }
  return deduped;
})();

const RECENT_STORAGE_KEY = 'orbit_recent_emojis_v1';
const SKIN_TONE_STORAGE_KEY = 'orbit_emoji_skin_tone_v1';

export function loadEmojiSkinTone(): EmojiSkinToneId {
  try {
    const raw = localStorage.getItem(SKIN_TONE_STORAGE_KEY);
    if (
      raw === 'default' ||
      raw === 'light' ||
      raw === 'medium_light' ||
      raw === 'medium' ||
      raw === 'medium_dark' ||
      raw === 'dark'
    ) {
      return raw;
    }
    return 'default';
  } catch {
    return 'default';
  }
}

export function saveEmojiSkinTone(tone: EmojiSkinToneId): void {
  try {
    localStorage.setItem(SKIN_TONE_STORAGE_KEY, tone);
  } catch {
    // ignore storage errors
  }
}

export function applyEmojiSkinTone(
  emoji: string,
  tone: EmojiSkinToneId,
  supportsSkinTone?: boolean
): string {
  if (!supportsSkinTone || tone === 'default') return emoji;
  const opt = EMOJI_SKIN_TONES.find((t) => t.id === tone);
  if (!opt || !opt.modifier) return emoji;
  // Strip trailing variation selector-16 (U+FE0F) before appending Fitzpatrick modifier
  return `${emoji.replace(/\uFE0F$/, '')}${opt.modifier}`;
}

export function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return ['🪐', '🔥', '❤️', '😂', '👏', '✨', '🚀', '👍'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return Array.from(
        new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0))
      ).slice(0, 16);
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

  let pool = ORBIT_EMOJI_CATALOG;
  if (category === 'recent') {
    const map = new Map(ORBIT_EMOJI_CATALOG.map((item) => [item.emoji, item]));
    pool = recentList.map((glyph) => map.get(glyph)).filter((x): x is OrbitEmojiEntry => Boolean(x));
    if (pool.length === 0) {
      const recentSet = new Set(recentList);
      pool = ORBIT_EMOJI_CATALOG.filter((item) => recentSet.has(item.emoji));
    }
  } else if (category !== 'all') {
    pool = ORBIT_EMOJI_CATALOG.filter((item) => item.category === category);
  }

  if (!cleanQuery) return pool;

  const normalizedQuery = cleanQuery.replace(/^:/, '').replace(/:$/, '');
  return pool.filter(
    (item) =>
      item.emoji.includes(cleanQuery) ||
      item.name.toLowerCase().includes(cleanQuery) ||
      item.shortcode.toLowerCase().includes(normalizedQuery) ||
      item.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
  );
}
