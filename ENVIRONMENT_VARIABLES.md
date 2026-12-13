# Orbit — Merkezî Ortam Değişkenleri ve Gizli Anahtar Yönetimi

Bu doküman Orbit projesindeki tüm ortam değişkenlerinin tek merkezî referansıdır.  
**Altın Kural:** Gerçek API anahtarları, SMTP parolaları ve HMAC gizli anahtarları **asla** GitHub deposuna, `.env.example` dosyasına veya frontend koduna yazılmaz; yalnızca sunucu tarafında (yerelde `.gitignore` içindeki `.env`, canlıda **Vercel Environment Variables**) saklanır.

---

## 1. Kanonik Ortam Değişkenleri (28 Değişken)

| İsim | Kullanım Amacı | İlgili Servis | Zorunluluk Durumu | Kullanıldığı Ortam | Güvenli Yapılandırma Yöntemi |
|---|---|---|---|---|---|
| `PORT` | Express sunucusunun dinleyeceği TCP portu (varsayılan `3000`) | Çekirdek Sunucu | İsteğe Bağlı | `server` (Development / Node) | Yerel `.env` veya çalışma zamanı (`3000`) |
| `NODE_ENV` | Uygulama çalışma modu (`development`, `production`, `test`) | Çekirdek Sunucu | İsteğe Bağlı | `server` / `build` | Vercel otomatik ayarlar; yerelde `development` |
| `DISABLE_HMR` | `true` iken Vite HMR ve dosya izlemeyi kapatır | Vite Geliştirme | İsteğe Bağlı | `build` (AI Studio) | Yalnızca AI Studio çalışma zamanı yönetir |
| `VITE_ORBIT_MAINTENANCE` | `true` olduğunda Orbit arayüzünü bakım ekranına alır | Orbit İstemci | İsteğe Bağlı | `client` (Build/Vercel) | Vercel Environment Variables (Production/Preview) |
| `VITE_API_BASE_URL` | Harici AI Studio önizlemesi/istemcinin merkezî Vercel backend URL’si | Dağıtım / Gateway | İsteğe Bağlı | `client` (Build/AI Studio) | Her AI Studio hesabında yalnızca Vercel backend URL’si yazılır (gizli değildir) |
| `CORS_ALLOWED_ORIGINS` | Merkezî backend’e erişmesine izin verilen frontend origin listesi (virgüllü, `*` yasak) | Dağıtım / Gateway | İsteğe Bağlı | `server` (Vercel Backend) | Vercel Production/Preview/Dev ortamlarına izinli origin URL’leri girilir |
| `VITE_FIREBASE_API_KEY` | Firebase Web SDK genel istemci API anahtarı | Firebase | Koşullu (`firebase-applet-config.json` yoksa zorunlu) | `client` | Vercel Environment Variables veya `firebase-applet-config.json` |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase OAuth / Auth alan adı | Firebase | Koşullu | `client` | Vercel Environment Variables veya `firebase-applet-config.json` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase proje kimliği (hem istemci hem backend token doğrulaması) | Firebase | Koşullu (Proje kimliği zorunlu) | `client` + `server` | Vercel tüm ortamlar veya `firebase-applet-config.json` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage kova adresi | Firebase | İsteğe Bağlı | `client` | Vercel tüm ortamlar veya `firebase-applet-config.json` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | FCM gönderici kimliği (sayısal) | Firebase / Push | Koşullu | `client` + `server` | Vercel tüm ortamlar veya `firebase-applet-config.json` |
| `VITE_FIREBASE_APP_ID` | Firebase Web uygulama kimliği | Firebase | Koşullu | `client` | Vercel tüm ortamlar veya `firebase-applet-config.json` |
| `VITE_FIREBASE_FIRESTORE_DATABASE_ID` | Özel Cloud Firestore veritabanı kimliği | Firebase | İsteğe Bağlı | `client` + `server` | Vercel tüm ortamlar veya `firebase-applet-config.json` |
| `FIREBASE_PROJECT_ID` | Backend Firebase Admin SDK proje kimliği (yedek/açık tanımlama) | Firebase | Koşullu | `server` (Vercel Backend) | `VITE_FIREBASE_PROJECT_ID` yoksa Vercel Backend ortamına eklenir |
| `VITE_FIREBASE_VAPID_KEY` | Tarayıcı Web Push (FCM) genel VAPID anahtarı | Web Push (FCM) | İsteğe Bağlı | `client` + `server` | Vercel Environment Variables (genel anahtar) |
| `GEMINI_API_KEY` | Sunucu tarafı `/api/gemini/assist` Google Gemini API anahtarı (**GİZLİ**) | Google Gemini | Koşullu | `server` (Yalnızca Vercel/Backend) | Vercel Environment Variables (Encrypted Secret). Asla `VITE_` ön eki koymayın. |
| `OTP_HMAC_SECRET` | 6 haneli OTP hash ve Klipy müşteri kimliği HMAC gizli anahtarı (**GİZLİ**) | SMTP / OTP & Güvenlik | Koşullu (Production’da zorunlu önerilir) | `server` (Yalnızca Vercel/Backend) | `openssl rand -hex 32` ile üretilip Vercel Secrets olarak eklenir |
| `SMTP_HOST` | Giden e-posta SMTP sunucu adresi (ör. `smtp.gmail.com`) | SMTP / OTP | Koşullu | `server` | Vercel Environment Variables |
| `SMTP_PORT` | SMTP bağlantı portu (`465` SSL veya `587` STARTTLS) | SMTP / OTP | İsteğe Bağlı | `server` | Vercel Environment Variables (`587` önerilir) |
| `SMTP_SECURE` | Doğrudan TLS kullanımı (`465` için `true`, `587` için `false`) | SMTP / OTP | İsteğe Bağlı | `server` | Vercel Environment Variables |
| `SMTP_USER` | SMTP kimlik doğrulama kullanıcı adı / e-posta adresi | SMTP / OTP | Koşullu | `server` | Vercel Environment Variables |
| `SMTP_PASS` | SMTP uygulama şifresi veya API anahtarı (**GİZLİ**) | SMTP / OTP | Koşullu | `server` (Yalnızca Vercel/Backend) | Vercel Environment Variables (Encrypted Secret) |
| `SMTP_FROM_NAME` | Giden e-postalarda görünen gönderici adı (`Orbit`) | SMTP / OTP | İsteğe Bağlı | `server` | Vercel Environment Variables |
| `SMTP_FROM_EMAIL` | Giden e-postalarda `From` e-posta adresi | SMTP / OTP | İsteğe Bağlı | `server` | Vercel Environment Variables |
| `GIPHY_API_KEY` | GIPHY GIF arama/trend proxy anahtarı (**GİZLİ**); Klipy anahtarından ayrıdır | GIPHY GIF | İsteğe Bağlı | `server` (Yalnızca Backend) | Vercel Environment Variables (Encrypted Secret). `VITE_` ön eki kullanmayın. |
| `KLIPY_API_KEY` | Klipy GIF arama/trend proxy anahtarı (**GİZLİ**) | Klipy GIF | İsteğe Bağlı | `server` (Yalnızca Vercel/Backend) | Vercel Environment Variables (Encrypted Secret). Yoksa yerleşik GIF akışı çalışır. |
| `ORBIT_PLATFORM_OWNER_EMAILS` | Platform sahibi doğrulanmış e-posta adresleri (virgüllü sunucu listesi) | Yönetim Paneli RBAC | İsteğe Bağlı | `server` (Yalnızca Backend) | Vercel Environment Variables veya `.env` |
| `ORBIT_PLATFORM_OWNER_UIDS` | Platform sahibi Firebase UID listesi (virgüllü sunucu listesi) | Yönetim Paneli RBAC | İsteğe Bağlı | `server` (Yalnızca Backend) | Vercel Environment Variables veya `.env` |

---

## 2. Vercel Merkezî Değişken Yönetimi (Production / Preview / Development)

Tüm gerçek gizli anahtarlar Vercel proje ayarlarındaki **Settings → Environment Variables** bölümünde tutulur:

1. **Production**
   - Gizli anahtarlar: `GEMINI_API_KEY`, `OTP_HMAC_SECRET`, `SMTP_PASS`, `GIPHY_API_KEY`, `KLIPY_API_KEY`
   - Sunucu yapılandırması: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`, `CORS_ALLOWED_ORIGINS` (canlı frontend domainleri), `FIREBASE_PROJECT_ID`
   - İstemci yapılandırması (isteğe bağlı / `firebase-applet-config.json` yedeği): `VITE_FIREBASE_*`, `VITE_FIREBASE_VAPID_KEY`, `VITE_ORBIT_MAINTENANCE`
2. **Preview**
   - Production ile aynı değişken isimlerini ayrı/test değerleriyle eşleyin (`NODE_ENV=production` veya Preview bağlamı, test SMTP, `CORS_ALLOWED_ORIGINS` içine önizleme URL’leri).
3. **Development**
   - Vercel CLI (`vercel env pull .env.local` — `.gitignore` tarafından dışarıda bırakılır) veya yerel `.env` ile geliştirme anahtarları eşlenir.
   - Vercel üzerindeki gizli anahtarları asla GitHub’a veya AI Studio Secrets ekranına kopyalamayın.

---

## 3. Google AI Studio Hesaplarından Bağımsızlık Mimarisi

Orbit’in çalışması tek bir Google AI Studio hesabının Secrets paneline bağlı değildir:

1. **Gizli Anahtarlar Yalnızca Backend’de:** `GEMINI_API_KEY`, `OTP_HMAC_SECRET`, `SMTP_PASS`, `GIPHY_API_KEY` ve `KLIPY_API_KEY` asla Vite frontend paketine (`import.meta.env`) dâhil edilmez; tüm çağrılar `/api/gemini/assist`, `/api/auth/*`, `/api/smtp/*`, `/api/gifs/*` üzerinden sunucuda çalışır.
2. **Yetkilendirme ve Hız Sınırlaması:** Tüm hassas backend uç noktaları Firebase ID Token (`Authorization: Bearer <idToken>`) doğrular, kullanıcı başına rate limit uygular (`checkRateLimit`) ve CORS tarafında yalnızca `CORS_ALLOWED_ORIGINS` içindeki açık domainlere izin verir (wildcard `*` kesinlikle reddedilir).
3. **İkinci AI Studio Hesabından Bağlantı:**
   - İkinci AI Studio hesabında projeyi açtığınızda gizli anahtar girmeniz **gerekmez**.
   - İsterseniz o ortamda yalnızca `VITE_API_BASE_URL=https://<merkezi-vercel-backend>.vercel.app` tanımlayıp, merkezî Vercel backend’in `CORS_ALLOWED_ORIGINS` listesine ikinci hesabın frontend origin adresini eklemeniz yeterlidir.
   - `VITE_API_BASE_URL` boş bırakılırsa tüm `/api/*` istekleri aynı origin üzerinden çalışır.

---

## 4. GitHub Gizli Anahtar Koruması ve Sızıntı Müdahale Planı

- `.gitignore` dosyası `.env`, `.env.*`, `.env*.local`, `.env.production`, `.env.development.local`, `.vercel/`, `*.pem`, `*.key` ve hizmet hesabı JSON dosyalarını kalıcı olarak dışarıda bırakır; yalnızca `!.env.example` GitHub’da izlenir.
- **Yanlışlıkla Git’e gizli anahtar gönderildiyse yapılacak güvenli kurtarma adımları:**
  1. Önce sızan anahtarları sağlayıcı panellerinden **derhal iptal edip yenileyin** (Google AI Studio / Cloud Console, SMTP uygulama şifresi, Klipy, ve `OTP_HMAC_SECRET` için yeni `openssl rand -hex 32`).
  2. Yeni değerleri yalnızca **Vercel Environment Variables** içine ekleyin.
  3. Git geçmişinden temizlemek için yedek aldıktan sonra şu güvenli planı uygulayın:
     ```bash
     # 1. Yedek dal oluştur
     git branch backup-before-secret-clean
     # 2. Dosyayı çalışma kopyasını bozmadan indeksten çıkar
     git rm --cached .env .env.local .env.production 2>/dev/null || true
     # 3. Geçmişten sil (git-filter-repo kuruluysa)
     git filter-repo --invert-paths --path .env --path .env.local --path .env.production
     # 4. Doğrula ve zorla gönder (ekip koordinesiyle)
     git push --force-with-lease
     ```

---

## 5. Otomatik Değişken Kontrolü ve Dokümantasyon Senkronizasyonu

- **Sunucu Başlatma Denetimi:** `server.ts` her başlangıçta `validateOrbitEnvironment()` çalıştırır; eksik veya hatalı biçimli değişkenleri ve etkilenen servisleri gizli değer yazdırmadan konsola raporlar.
- **Sağlık Uç Noktası:** `GET /api/health/env` (değer döndürmez, yalnızca servis hazırlık durumlarını ve eksik/hatalı anahtar adlarını verir) ve `GET /api/gemini/status`.
- **Kontrollü Devre Dışı Bırakma:** İsteğe bağlı veya koşullu bir anahtar (`GEMINI_API_KEY`, `SMTP_*`, `KLIPY_API_KEY`, `VITE_FIREBASE_VAPID_KEY`) eksik olduğunda Orbit çökmez; yalnızca ilgili servis kontrollü şekilde devre dışı kalır veya yedek akışa geçer.
- **Tek Merkezli Kod Mimarisi:**
  - Tüm ortam değişkeni kataloğu ve sunucu anahtar listesi (`ORBIT_ENV_KEYS`) yalnızca `src/lib/orbitEnv.ts` içinde tanımlanır; `server.ts` bu listeyi doğrudan kullanır.
  - Tüm istemci değişkenleri (`VITE_*` ve `firebase-applet-config.json` varsayılanları) yalnızca `src/lib/orbitConfig.ts` üzerinden okunur; `App.tsx`, `firebase.ts`, `apiBase.ts` ve `orbitPush.ts` bu tek merkezi kullanır.
- **GitHub Yayın Doğrulaması (`.github/workflows/orbit-verify.yml`):** GitHub’a her push ve pull request işleminde otomatik olarak `npm run env:check`, `npm run lint`, `npm test` ve `npm run build` çalıştırılır.
- **CLI Doğrulama Komutu:** Yeni bir değişken eklendiğinde aşağıdaki komutu çalıştırarak `.env.example`, `ENVIRONMENT_VARIABLES.md`, `.gitignore`, merkezî erişim kuralını ve kaynak kod taramasını doğrulayın:
  ```bash
  npm run env:check
  ```
