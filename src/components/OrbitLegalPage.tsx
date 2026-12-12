import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  Calendar,
  FileText,
  Home,
  Info,
  ListOrdered,
  Mail,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Card, Divider, Icon } from '../design-system';
import {
  ORBIT_PRIVACY_PATH,
  ORBIT_SUPPORT_EMAIL,
  ORBIT_TERMS_PATH,
  PRIVACY_POLICY_DOCUMENT,
  TERMS_OF_SERVICE_DOCUMENT,
  type OrbitLegalDocType,
} from '../lib/orbitLegalContent';
import { OrbitWordmark } from './OrbitBrand';

interface OrbitLegalPageProps {
  docType: OrbitLegalDocType;
  onNavigatePath: (path: string) => void;
}

const CURRENT_YEAR = new Date().getFullYear();

function isUnmodifiedPrimaryClick(event: React.MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function OrbitLegalPage({ docType, onNavigatePath }: OrbitLegalPageProps) {
  const doc = docType === 'privacy' ? PRIVACY_POLICY_DOCUMENT : TERMS_OF_SERVICE_DOCUMENT;
  const siblingDoc = docType === 'privacy' ? TERMS_OF_SERVICE_DOCUMENT : PRIVACY_POLICY_DOCUMENT;
  const isPrivacy = docType === 'privacy';

  const handleSpaLink = (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isUnmodifiedPrimaryClick(event)) return;
    event.preventDefault();
    onNavigatePath(path);
  };

  const handleScrollToTop = () => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen orbit-bg text-[var(--orb-text-primary)] flex flex-col">
      {/* Üst Kurumsal Gezinti Çubuğu */}
      <header className="sticky top-0 z-30 border-b border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="/"
              onClick={handleSpaLink('/')}
              aria-label="Orbit Ana Sayfasına Dön"
              className="inline-flex items-center rounded-[var(--orb-radius-md)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--orb-focus-ring)]"
            >
              <OrbitWordmark size="sm" />
            </a>
            <span
              aria-hidden="true"
              className="hidden sm:inline-block h-4 w-px bg-[var(--orb-divider)]"
            />
            <span className="hidden sm:inline-block text-xs font-medium text-[var(--orb-text-muted)] truncate">
              Resmî Hukuk &amp; Uyum Merkezi
            </span>
          </div>

          <nav aria-label="Yasal sayfalar gezintisi" className="flex items-center gap-2 sm:gap-3">
            <a
              href={ORBIT_PRIVACY_PATH}
              onClick={handleSpaLink(ORBIT_PRIVACY_PATH)}
              aria-current={isPrivacy ? 'page' : undefined}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold transition-colors ${
                isPrivacy
                  ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border border-[var(--orb-border-subtle)]'
                  : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
              }`}
            >
              <Icon icon={ShieldCheck} size="xs" />
              <span>Gizlilik Politikası</span>
            </a>

            <a
              href={ORBIT_TERMS_PATH}
              onClick={handleSpaLink(ORBIT_TERMS_PATH)}
              aria-current={!isPrivacy ? 'page' : undefined}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold transition-colors ${
                !isPrivacy
                  ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border border-[var(--orb-border-subtle)]'
                  : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
              }`}
            >
              <Icon icon={Scale} size="xs" />
              <span>Hizmet Şartları</span>
            </a>

            <a
              href="/"
              onClick={handleSpaLink('/')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold bg-[var(--orb-bg-surface)] text-[var(--orb-text-primary)] border border-[var(--orb-border-strong)] hover:bg-[var(--orb-bg-hover)] transition-colors whitespace-nowrap"
            >
              <Icon icon={ArrowLeft} size="xs" />
              <span>Orbit Ana Sayfa</span>
            </a>
          </nav>
        </div>
      </header>

      {/* Ana Belge Konteyneri */}
      <main id="belge-basi" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Belge Başlık Kartı */}
        <Card
          surface="surface"
          padding="lg"
          elevation={2}
          className="border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent" size="md" icon={isPrivacy ? ShieldCheck : Scale}>
                {doc.badgeLabel}
              </Badge>
              <Badge tone="neutral" size="md" icon={FileText}>
                <span className="font-mono">{doc.code}</span>
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--orb-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Icon icon={Calendar} size="xs" tone="muted" />
                <span>
                  Son Güncelleme:{' '}
                  <strong className="font-semibold text-[var(--orb-text-primary)]">
                    {doc.lastUpdated}
                  </strong>
                </span>
              </span>
              <span className="font-mono">Sürüm {doc.version}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--orb-text-primary)]">
              {doc.pageTitle}
            </h1>
            <p className="text-sm sm:text-base text-[var(--orb-text-muted)] leading-[1.75] max-w-4xl">
              {doc.leadSummary}
            </p>
          </div>

          {/* Kurumsal & Yayımlama Öncesi Hukuki Doğrulama Notu */}
          <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-warning-soft)] p-4 flex items-start gap-3">
            <div className="pt-0.5 shrink-0">
              <Icon icon={AlertTriangle} size="sm" tone="warning" />
            </div>
            <p className="text-xs sm:text-sm text-[var(--orb-text-primary)] leading-relaxed">
              {doc.reviewNotice}
            </p>
          </div>

          {/* Veri Sorumlusu / Hizmet Sağlayıcı Özet Tablosu */}
          <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-4 sm:p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--orb-text-muted)] mb-3">
              Belge ve Taraf Kimlik Özeti
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
              {doc.identityFacts.map((row) => (
                <div key={row.label} className="space-y-0.5 min-w-0">
                  <dt className="text-xs text-[var(--orb-text-muted)]">{row.label}</dt>
                  <dd
                    className={`text-xs sm:text-sm break-words ${
                      row.isPlaceholder
                        ? 'font-mono font-medium text-[var(--orb-warning-text)]'
                        : 'font-medium text-[var(--orb-text-primary)]'
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Mobil Belge Geçişi */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 md:hidden">
            <span className="text-xs text-[var(--orb-text-muted)]">Diğer resmî belge:</span>
            <a
              href={siblingDoc.path}
              onClick={handleSpaLink(siblingDoc.path)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--orb-accent-text)] hover:underline underline-offset-4"
            >
              <Icon icon={isPrivacy ? Scale : ShieldCheck} size="xs" />
              <span>{siblingDoc.pageTitle}</span>
            </a>
          </div>
        </Card>

        {/* Mobil ve Tablet İçin İçindekiler */}
        <section aria-label="İçindekiler" className="mt-6 lg:hidden">
          <details
            open
            className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-5"
          >
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-sm font-bold text-[var(--orb-text-primary)]">
              <span className="inline-flex items-center gap-2">
                <Icon icon={ListOrdered} size="sm" tone="accent" />
                <span>İçindekiler ({doc.sections.length} Bölüm)</span>
              </span>
              <span className="text-xs font-normal text-[var(--orb-text-muted)]">
                Hızlı Geçiş
              </span>
            </summary>
            <nav aria-label="Bölümlere hızlı geçiş" className="mt-4">
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {doc.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="flex items-baseline gap-2 px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-xs text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors"
                    >
                      <span className="font-mono font-semibold text-[var(--orb-accent-text)] w-5 shrink-0">
                        {section.number}.
                      </span>
                      <span className="leading-snug">{section.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
        </section>

        {/* Masaüstü: Sol Yapışkan İçindekiler + Sağ Belge İçeriği */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-8 items-start">
          <aside
            aria-label="İçindekiler kenar çubuğu"
            className="hidden lg:block sticky top-22 rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-4 max-h-[calc(100vh-7rem)] overflow-y-auto"
          >
            <div className="flex items-center gap-2 pb-3 mb-3 border-b border-[var(--orb-divider)]">
              <Icon icon={ListOrdered} size="sm" tone="accent" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-primary)]">
                İçindekiler ({doc.sections.length})
              </h2>
            </div>

            <nav aria-label="Bölüm listesi">
              <ol className="space-y-1">
                {doc.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="flex items-baseline gap-2 px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-xs text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors"
                    >
                      <span className="font-mono font-semibold text-[var(--orb-accent-text)] w-5 shrink-0">
                        {section.number}.
                      </span>
                      <span className="leading-snug">{section.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <Divider className="my-4" />

            <div className="space-y-2 text-xs">
              <a
                href={siblingDoc.path}
                onClick={handleSpaLink(siblingDoc.path)}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors font-medium"
              >
                <span>{siblingDoc.pageTitle}</span>
                <Icon icon={isPrivacy ? Scale : ShieldCheck} size="xs" tone="accent" />
              </a>
              <button
                type="button"
                onClick={handleScrollToTop}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors cursor-pointer"
              >
                <Icon icon={ArrowUp} size="xs" />
                <span>Sayfa Başına Dön</span>
              </button>
            </div>
          </aside>

          {/* Resmî Belge Maddeleri */}
          <article className="space-y-6 min-w-0">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                className="scroll-mt-24 rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-6 sm:p-7 space-y-4"
              >
                <div className="flex items-baseline gap-3 pb-3 border-b border-[var(--orb-divider)]">
                  <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] font-mono text-xs font-bold shrink-0">
                    {section.number}
                  </span>
                  <h2
                    id={`${section.id}-title`}
                    className="font-display text-lg sm:text-xl font-bold text-[var(--orb-text-primary)] tracking-tight"
                  >
                    {section.title}
                  </h2>
                </div>

                <div className="space-y-3.5 max-w-[76ch]">
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className="text-sm sm:text-[15px] text-[var(--orb-text-primary)]/90 leading-[1.8]"
                    >
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="space-y-2 pt-1 pl-5 list-disc marker:text-[var(--orb-accent-text)] text-sm sm:text-[15px] text-[var(--orb-text-primary)]/85 leading-[1.75]">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{bullet}</li>
                      ))}
                    </ul>
                  )}

                  {section.subsections && section.subsections.length > 0 && (
                    <div className="space-y-4 pt-2">
                      {section.subsections.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] p-4 space-y-2"
                        >
                          <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                            {sub.heading}
                          </h3>
                          {sub.paragraphs?.map((p, spIdx) => (
                            <p
                              key={spIdx}
                              className="text-xs sm:text-sm text-[var(--orb-text-primary)]/85 leading-[1.75]"
                            >
                              {p}
                            </p>
                          ))}
                          {sub.bullets && sub.bullets.length > 0 && (
                            <ul className="space-y-1.5 pl-4 list-disc marker:text-[var(--orb-accent-text)] text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
                              {sub.bullets.map((sb, sbIdx) => (
                                <li key={sbIdx}>{sb}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {section.callout && (
                    <div
                      className={`mt-2 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] p-4 flex items-start gap-3 ${
                        section.callout.tone === 'warning'
                          ? 'bg-[var(--orb-warning-soft)]'
                          : 'bg-[var(--orb-info-soft)]'
                      }`}
                    >
                      <div className="pt-0.5 shrink-0">
                        <Icon
                          icon={section.callout.tone === 'warning' ? AlertTriangle : Info}
                          size="sm"
                          tone={section.callout.tone === 'warning' ? 'warning' : 'info'}
                        />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-[var(--orb-text-primary)]">
                          {section.callout.title}
                        </p>
                        <p className="text-xs sm:text-sm text-[var(--orb-text-primary)]/85 leading-relaxed">
                          {section.callout.body}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            ))}

            {/* Belge Sonu Dönüş ve Geçiş Kartı */}
            <Card
              surface="dock"
              padding="lg"
              className="border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                  {doc.pageTitle} ({doc.code})
                </p>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Son güncelleme: {doc.lastUpdated} · Yürürlük tarihi: {doc.effectiveDate}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={siblingDoc.path}
                  onClick={handleSpaLink(siblingDoc.path)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[var(--orb-radius-md)] text-xs sm:text-sm font-semibold bg-[var(--orb-bg-surface)] text-[var(--orb-text-primary)] border border-[var(--orb-border-strong)] hover:bg-[var(--orb-bg-hover)] transition-colors"
                >
                  <Icon icon={isPrivacy ? Scale : ShieldCheck} size="sm" />
                  <span>{siblingDoc.pageTitle}</span>
                </a>
                <a
                  href="/"
                  onClick={handleSpaLink('/')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[var(--orb-radius-md)] text-xs sm:text-sm font-semibold bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] hover:bg-[var(--orb-accent-hover)] transition-colors"
                >
                  <Icon icon={Home} size="sm" />
                  <span>Orbit Ana Sayfasına Dön</span>
                </a>
              </div>
            </Card>
          </article>
        </div>
      </main>

      {/* Kurumsal Alt Bilgi (Footer) */}
      <footer className="border-t border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)] py-8 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--orb-text-muted)]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
            <span>© {CURRENT_YEAR} Orbit (orbitsohbet.com)</span>
            <span aria-hidden="true">·</span>
            <a
              href={`mailto:${ORBIT_SUPPORT_EMAIL}`}
              className="inline-flex items-center gap-1 hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4"
            >
              <Icon icon={Mail} size="xs" />
              <span>{ORBIT_SUPPORT_EMAIL}</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <a
              href="/"
              onClick={handleSpaLink('/')}
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4"
            >
              Ana Sayfa
            </a>
            <a
              href={ORBIT_PRIVACY_PATH}
              onClick={handleSpaLink(ORBIT_PRIVACY_PATH)}
              className={`hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 ${
                isPrivacy ? 'font-semibold text-[var(--orb-text-primary)]' : ''
              }`}
            >
              Gizlilik Politikası
            </a>
            <a
              href={ORBIT_TERMS_PATH}
              onClick={handleSpaLink(ORBIT_TERMS_PATH)}
              className={`hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 ${
                !isPrivacy ? 'font-semibold text-[var(--orb-text-primary)]' : ''
              }`}
            >
              Hizmet Şartları
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
