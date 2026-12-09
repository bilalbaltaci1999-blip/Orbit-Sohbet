import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Hash,
  Layers,
  Mic,
  MoreHorizontal,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  auditThemeContrast,
  BREAKPOINTS,
  ELEVATION_SCALE,
  LAYOUT_CONSTANTS,
  MOTION_TOKENS,
  RADII_SCALE,
  SPACING_SCALE,
  TYPOGRAPHY_TOKENS,
  Z_INDEX_LAYERS,
  type OrbitTokenThemeKey,
} from './tokens';
import { Avatar, AvatarGroup } from './components/Avatar';
import { Button, IconButton } from './components/Button';
import {
  Badge,
  Card,
  Divider,
  ListItem,
  ScrollArea,
  Skeleton,
  Tabs,
  Tag,
} from './components/DisplayAndNav';
import {
  Checkbox,
  Input,
  RadioGroup,
  Select,
  Slider,
  Switch,
  Textarea,
} from './components/FormControls';
import { Icon } from './components/Icon';
import { Dropdown, Modal, Popover, Tooltip, useToast } from './components/Overlays';

export function DesignSystemCatalog({ onBack }: { onBack?: () => void }) {
  const { toast } = useToast();

  const [section, setSection] = useState<'tokens' | 'forms' | 'overlays' | 'data'>('tokens');
  const [auditTheme, setAuditTheme] = useState<OrbitTokenThemeKey>('dark');

  // Interactive form states
  const [inputVal, setInputVal] = useState('Orbit Tasarım');
  const [textareaVal, setTextareaVal] = useState(
    'Tüm bileşenler anlamsal CSS değişkenleri ve WCAG AA kontrast kurallarına bağlıdır.'
  );
  const [selectVal, setSelectVal] = useState('text');
  const [checkedA, setCheckedA] = useState(true);
  const [checkedB, setCheckedB] = useState(false);
  const [radioVal, setRadioVal] = useState('voice_activity');
  const [switchVal, setSwitchVal] = useState(true);
  const [sliderVal, setSliderVal] = useState(72);
  const [tags, setTags] = useState(['Design System', 'WCAG AA', 'Tokenized', 'Keyboard Nav']);
  const [tabMode, setTabMode] = useState('overview');
  const [segTab, setSegTab] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const contrastResults = useMemo(() => auditThemeContrast(auditTheme), [auditTheme]);
  const passingCount = contrastResults.filter((r) => r.passes).length;

  return (
    <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)]">
      {/* Sticky Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-[var(--orb-z-sticky)] bg-[var(--orb-bg-sidebar)] border-b border-[var(--orb-divider)]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && (
              <IconButton
                icon={ArrowLeft}
                label="Uygulamaya dön"
                tone="secondary"
                size="sm"
                onClick={onBack}
              />
            )}
            <span className="text-lg font-bold font-display tracking-tight whitespace-nowrap shrink-0">
              Orbit Tasarım Sistemi
            </span>
          </div>

          <nav aria-label="Katalog bölümleri" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'tokens', label: 'Tokenlar & İkon' },
                { id: 'forms', label: 'Buton & Form' },
                { id: 'overlays', label: 'Katmanlar & Modal' },
                { id: 'data', label: 'Avatar & Yapı' },
              ] as const
            ).map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                onClick={() => setSection(navItem.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  section === navItem.id
                    ? 'border-[var(--orb-accent-text)] text-[var(--orb-text-primary)] font-semibold'
                    : 'border-transparent text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                {navItem.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              leftIcon={Sparkles}
              onClick={() =>
                toast({
                  title: 'Katalog Doğrulandı',
                  description: `${passingCount}/${contrastResults.length} anlamsal çift WCAG AA uyumlu.`,
                  tone: 'success',
                })
              }
            >
              Kontrast Testi
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-8">
        {/* Mobile Section Switcher */}
        <div className="md:hidden">
          <Tabs
            variant="segmented"
            value={section}
            onChange={(id) => setSection(id as typeof section)}
            items={[
              { id: 'tokens', label: 'Tokenlar' },
              { id: 'forms', label: 'Form' },
              { id: 'overlays', label: 'Katmanlar' },
              { id: 'data', label: 'Yapı' },
            ]}
          />
        </div>

        {/* Summary Intro */}
        <section className="space-y-2">
          <h1 className="text-2xl md:text-[2rem] font-bold font-display tracking-tight">
            Aşama 1.1 Komponent ve Token Kataloğu
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--orb-text-muted)]">
            <span>İki katmanlı renk mimarisi</span>
            <span aria-hidden="true">·</span>
            <span>4px boşluk ızgarası</span>
            <span aria-hidden="true">·</span>
            <span>Tek Lucide Icon kapısı</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-mono">
              WCAG AA: {passingCount}/{contrastResults.length} Geçti
            </span>
          </div>
        </section>

        {section === 'tokens' && (
          <div className="space-y-8">
            {/* Color Contrast Auditor */}
            <Card elevation={1} padding="lg" surface="surface" className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold font-display">
                    Anlamsal Renk Token&apos;ları ve WCAG AA Kontrast Matrisi
                  </h2>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Bileşenler yalnızca anlamsal CSS değişkenlerini kullanır; ham palete doğrudan erişmez.
                  </p>
                </div>
                <Tabs
                  variant="segmented"
                  value={auditTheme}
                  onChange={(v) => setAuditTheme(v as OrbitTokenThemeKey)}
                  ariaLabel="Kontrast denetim teması"
                  items={[
                    { id: 'dark', label: 'Koyu' },
                    { id: 'midnight', label: 'OLED' },
                    { id: 'light', label: 'Açık' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {contrastResults.map((pair) => (
                  <div
                    key={pair.id}
                    className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] p-3 flex items-center justify-between gap-3"
                    style={{ backgroundColor: pair.bg, color: pair.fg }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold truncate">{pair.label}</p>
                      <p className="text-xs font-mono opacity-85 tabular-nums">
                        {pair.fg} / {pair.bg}
                      </p>
                    </div>
                    <Badge tone={pair.passes ? 'success' : 'danger'}>
                      {pair.ratio}:1
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            {/* Typography & Spacing */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card elevation={1} padding="lg" surface="surface" className="space-y-4">
                <h2 className="text-lg font-bold font-display">Tipografi Ölçeği</h2>
                <div className="divide-y divide-[var(--orb-divider)]">
                  {Object.entries(TYPOGRAPHY_TOKENS.sizes).map(([key, spec]) => (
                    <div key={key} className="py-3 flex items-baseline justify-between gap-4">
                      <span
                        className="font-display font-semibold text-[var(--orb-text-primary)] truncate"
                        style={{ fontSize: spec.size, lineHeight: spec.lineHeight }}
                      >
                        Orbit {key.toUpperCase()}
                      </span>
                      <span className="text-xs font-mono text-[var(--orb-text-muted)] shrink-0 tabular-nums">
                        {spec.size} / {spec.lineHeight}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card elevation={1} padding="lg" surface="surface" className="space-y-4">
                <h2 className="text-lg font-bold font-display">4px Boşluk ve Yükseltme Ölçeği</h2>
                <div className="space-y-2.5">
                  {Object.entries(SPACING_SCALE)
                    .filter(([k]) => k !== '0')
                    .map(([k, px]) => (
                      <div key={k} className="flex items-center gap-3 text-xs">
                        <span className="w-16 font-mono text-[var(--orb-text-muted)] tabular-nums">
                          space-{k}
                        </span>
                        <div
                          className="h-3 rounded-[var(--orb-radius-sm)] bg-[var(--orb-accent)]"
                          style={{ width: px }}
                        />
                        <span className="font-mono text-[var(--orb-text-primary)] tabular-nums">
                          {px}
                        </span>
                      </div>
                    ))}
                </div>
                <Divider />
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {Object.entries(ELEVATION_SCALE).map(([lvl, spec]) => (
                    <div
                      key={lvl}
                      style={{ boxShadow: spec.value }}
                      className="p-3 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] text-center space-y-1"
                    >
                      <p className="text-xs font-bold tabular-nums">Seviye {lvl}</p>
                      <p className="text-xs text-[var(--orb-text-muted)] truncate">{spec.name}</p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Radii, Z-Index, Layout Constants, Motion Placeholders & Icon System */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card elevation={1} padding="lg" surface="surface" className="space-y-4">
                <h2 className="text-lg font-bold font-display">
                  Köşe, Z-Index, Düzen Sabitleri ve Hareket Yer Tutucuları
                </h2>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(RADII_SCALE).map(([name, val]) => (
                    <div
                      key={name}
                      style={{ borderRadius: val }}
                      className="px-3 py-2 bg-[var(--orb-bg-dock)] border border-[var(--orb-border-strong)] text-xs font-mono tabular-nums"
                    >
                      {name}: {val}
                    </div>
                  ))}
                </div>
                <Divider />
                <div className="grid grid-cols-2 gap-2 text-xs font-mono text-[var(--orb-text-muted)] tabular-nums">
                  <span>Z-Dropdown: {Z_INDEX_LAYERS.dropdown}</span>
                  <span>Z-Modal: {Z_INDEX_LAYERS.modal}</span>
                  <span>Z-Toast: {Z_INDEX_LAYERS.toast}</span>
                  <span>Z-Tooltip: {Z_INDEX_LAYERS.tooltip}</span>
                  <span>Sunucu Rayı: {LAYOUT_CONSTANTS.serverRailWidthPx}px</span>
                  <span>Kanal Paneli: {LAYOUT_CONSTANTS.channelSidebarWidthPx}px</span>
                  <span>Üye Paneli: {LAYOUT_CONSTANTS.memberPanelWidthPx}px</span>
                  <span>Breakpoint lg: {BREAKPOINTS.lg}px</span>
                  <span>Hızlı Süre: {MOTION_TOKENS.durations.fast}</span>
                  <span>Normal Süre: {MOTION_TOKENS.durations.normal}</span>
                </div>
              </Card>

              <Card elevation={1} padding="lg" surface="surface" className="space-y-4">
                <h2 className="text-lg font-bold font-display">Tek İkon Sistemi (Icon)</h2>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Boyut ve renk anlamsal token&apos;lara bağlıdır. Etiket verilmediğinde dekoratif ikonlar
                  ekran okuyucudan gizlenir; etiket verildiğinde anlamlı rol alır.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <Icon icon={Hash} size="xs" tone="muted" />
                  <Icon icon={Hash} size="sm" tone="primary" />
                  <Icon icon={Mic} size="md" tone="success" label="Mikrofon açık" />
                  <Icon icon={Bell} size="lg" tone="warning" label="Uyarı bildirimi" />
                  <Icon icon={ShieldCheck} size="xl" tone="accent" label="Güvenlik doğrulandı" />
                  <Icon icon={Trash2} size="lg" tone="danger" label="Silme işlemi" />
                  <Icon icon={Layers} size="lg" tone="info" label="Katmanlar" />
                </div>
              </Card>
            </div>
          </div>
        )}

        {section === 'forms' && (
          <div className="space-y-6">
            {/* Buttons */}
            <Card elevation={1} padding="lg" surface="surface" className="space-y-5">
              <h2 className="text-lg font-bold font-display">Button &amp; IconButton Varyantları</h2>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="primary" leftIcon={Plus}>
                    Birincil
                  </Button>
                  <Button variant="secondary" leftIcon={Settings}>
                    İkincil
                  </Button>
                  <Button variant="ghost" leftIcon={Search}>
                    Hayalet
                  </Button>
                  <Button variant="danger" leftIcon={Trash2}>
                    Tehlike
                  </Button>
                  <IconButton icon={Palette} label="Tema seçici" tone="secondary" />
                  <IconButton icon={UserPlus} label="Arkadaş ekle" tone="primary" />
                  <IconButton icon={MoreHorizontal} label="Diğer seçenekler" />
                </div>

                <Divider label="Durumlar & Boyutlar" />

                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" variant="primary">
                    Küçük (sm)
                  </Button>
                  <Button size="md" variant="primary">
                    Orta (md)
                  </Button>
                  <Button size="lg" variant="primary">
                    Büyük (lg)
                  </Button>
                  <Button variant="secondary" active>
                    Aktif
                  </Button>
                  <Button variant="primary" loading>
                    Yükleniyor
                  </Button>
                  <Button variant="secondary" disabled>
                    Devre Dışı
                  </Button>
                </div>
              </div>
            </Card>

            {/* Form Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card elevation={1} padding="lg" surface="surface" className="space-y-4">
                <h2 className="text-lg font-bold font-display">Metin &amp; Seçim Kontrolleri</h2>
                <Input
                  label="Kanal Adı"
                  leftIcon={Hash}
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  hint="Küçük harf ve tire kullanımı önerilir."
                />
                <Input
                  label="Hatalı Girdi Durumu"
                  value="geçersiz kullanıcı@"
                  onChange={() => {}}
                  error="Kullanıcı adında yalnızca harf, rakam ve alt çizgi olabilir."
                />
                <Input label="Devre Dışı Girdi" value="Değiştirilemez alan" disabled onChange={() => {}} />
                <Textarea
                  label="Topluluk Açıklaması"
                  value={textareaVal}
                  onChange={(e) => setTextareaVal(e.target.value)}
                  hint="En fazla 240 karakter."
                />
                <Select
                  label="Kanal Türü"
                  value={selectVal}
                  onChange={(e) => setSelectVal(e.target.value)}
                  options={[
                    { value: 'text', label: 'Metin Kanalı' },
                    { value: 'voice', label: 'Sesli Sohbet Odası' },
                    { value: 'announcement', label: 'Duyuru Kanalı' },
                  ]}
                />
              </Card>

              <Card elevation={1} padding="lg" surface="surface" className="space-y-5">
                <h2 className="text-lg font-bold font-display">
                  Checkbox, Radio, Switch &amp; Slider
                </h2>
                <div className="divide-y divide-[var(--orb-divider)] rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] px-3">
                  <Checkbox
                    label="Yeni mesajlarda masaüstü bildirimi göster"
                    description="Yalnızca bahsetmeler ve DM mesajları için uyar."
                    checked={checkedA}
                    onCheckedChange={setCheckedA}
                  />
                  <Checkbox
                    label="Devre dışı onay kutusu"
                    checked={checkedB}
                    disabled
                    onCheckedChange={setCheckedB}
                  />
                </div>

                <RadioGroup
                  label="Mikrofon Giriş Modu"
                  value={radioVal}
                  onChange={setRadioVal}
                  options={[
                    {
                      value: 'voice_activity',
                      label: 'Ses Etkinliği',
                      description: 'Konuştuğunda mikrofon otomatik açılır.',
                    },
                    {
                      value: 'push_to_talk',
                      label: 'Bas-Konuş',
                      description: 'Belirlenen tuşa basılı tutulduğunda iletir.',
                    },
                  ]}
                />

                <div className="rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  <Switch
                    label="Geliştirici Modu"
                    description="Kimlik kopyalama ve denetim kısayollarını açar."
                    checked={switchVal}
                    onChange={setSwitchVal}
                  />
                  <Switch
                    label="Kilitli Tercih"
                    checked={false}
                    disabled
                    onChange={() => {}}
                  />
                </div>

                <Slider
                  label="Çıkış Ses Düzeyi"
                  value={sliderVal}
                  min={0}
                  max={100}
                  valueSuffix="%"
                  onChange={setSliderVal}
                />
              </Card>
            </div>
          </div>
        )}

        {section === 'overlays' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card elevation={2} padding="lg" surface="surface" className="space-y-5">
              <h2 className="text-lg font-bold font-display">
                Modal (Odak Tuzağı), Dropdown, Popover &amp; Tooltip
              </h2>
              <p className="text-xs text-[var(--orb-text-muted)]">
                Modal penceresi Tab odak tuzağı, ESC ile kapatma ve kapatınca odak geri yükleme desteğiyle gelir.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" onClick={() => setModalOpen(true)}>
                  Örnek Modal Aç
                </Button>

                <Dropdown
                  trigger={({ buttonProps }) => (
                    <Button variant="secondary" {...buttonProps}>
                      Dropdown Menü
                    </Button>
                  )}
                  items={[
                    {
                      id: 'edit',
                      label: 'Kanalı Düzenle',
                      icon: Settings,
                      onSelect: () => toast({ title: 'Düzenleme seçildi', tone: 'info' }),
                    },
                    {
                      id: 'verify',
                      label: 'Doğrula',
                      icon: Check,
                      onSelect: () => toast({ title: 'Doğrulandı', tone: 'success' }),
                    },
                    {
                      id: 'delete',
                      label: 'Kanalı Sil',
                      icon: Trash2,
                      tone: 'danger',
                      onSelect: () => toast({ title: 'Silme uyarısı', tone: 'danger' }),
                    },
                  ]}
                />

                <Popover
                  trigger={<Button variant="ghost">Popover Aç</Button>}
                >
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">Hızlı Önizleme</p>
                    <p className="text-xs text-[var(--orb-text-muted)]">
                      Dışarı tıklama ve ESC tuşu ile kapanır.
                    </p>
                  </div>
                </Popover>

                <Tooltip content="Odaklanıldığında ve üzerine gelindiğinde görünür">
                  <Button variant="secondary" size="sm">
                    Tooltip Testi
                  </Button>
                </Tooltip>
              </div>
            </Card>

            <Card elevation={2} padding="lg" surface="surface" className="space-y-4">
              <h2 className="text-lg font-bold font-display">Toast Bildirimleri</h2>
              <div className="flex flex-wrap gap-2.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toast({
                      title: 'Bilgilendirme',
                      description: 'Yeni kanal mesajı taslağı kaydedildi.',
                      tone: 'info',
                    })
                  }
                >
                  Bilgi Toast
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    toast({
                      title: 'Değişiklikler Kaydedildi',
                      description: 'Profil ayarların tüm cihazlara eşlendi.',
                      tone: 'success',
                    })
                  }
                >
                  Başarı Toast
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toast({
                      title: 'Bağlantı Uyarısı',
                      description: 'Ses sunucusu yeniden bağlanıyor.',
                      tone: 'warning',
                    })
                  }
                >
                  Uyarı Toast
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    toast({
                      title: 'İşlem Başarısız',
                      description: 'Bu kanala mesaj gönderme yetkin yok.',
                      tone: 'danger',
                    })
                  }
                >
                  Hata Toast
                </Button>
              </div>
            </Card>
          </div>
        )}

        {section === 'data' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card elevation={1} padding="lg" surface="surface" className="space-y-5">
              <h2 className="text-lg font-bold font-display">Avatar, Durum Rozetleri &amp; Grup</h2>
              <div className="flex flex-wrap items-end gap-4">
                <Avatar displayName="Ece Yıldız" size="xs" status="online" />
                <Avatar displayName="Mert Kaya" size="sm" status="idle" />
                <Avatar displayName="Orbit Admin" size="md" status="dnd" frame="orbit_pulse" />
                <Avatar displayName="Nova Üye" size="lg" status="invisible" frame="nova_gold" />
                <Avatar displayName="Kurucu" size="xl" status="online" frame="azure_flame" />
              </div>
              <Divider label="AvatarGroup" />
              <AvatarGroup
                max={4}
                items={[
                  { id: '1', displayName: 'Ada Lovelace' },
                  { id: '2', displayName: 'Deniz Ak' },
                  { id: '3', displayName: 'Can Demir' },
                  { id: '4', displayName: 'Selin Yurt' },
                  { id: '5', displayName: 'Kaan Öz' },
                  { id: '6', displayName: 'Elif Şen' },
                ]}
              />
              <Divider label="Badge &amp; Tag" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Varsayılan</Badge>
                <Badge tone="accent" icon={Sparkles}>
                  Kurucu Beta
                </Badge>
                <Badge tone="success">Doğrulandı</Badge>
                <Badge tone="warning">Beklemede</Badge>
                <Badge tone="danger">Engelli</Badge>
                <Badge tone="info">Bilgi</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => (
                  <Tag
                    key={t}
                    tone="accent"
                    onRemove={() => setTags((prev) => prev.filter((item) => item !== t))}
                  >
                    {t}
                  </Tag>
                ))}
              </div>
            </Card>

            <Card elevation={1} padding="lg" surface="surface" className="space-y-5">
              <h2 className="text-lg font-bold font-display">
                Tabs, ListItem, Skeleton &amp; ScrollArea
              </h2>
              <Tabs
                value={tabMode}
                onChange={setTabMode}
                items={[
                  {
                    id: 'overview',
                    label: 'Genel Bakış',
                    badge: 3,
                    content: (
                      <div className="space-y-2">
                        <ListItem
                          leading={<Avatar displayName="Orbit Resmi" size="sm" status="online" />}
                          title="Orbit Resmi Topluluğu"
                          description="Aktif sesli ve yazılı sohbet kanalları"
                          trailing={<Badge tone="success">Çevrimiçi</Badge>}
                          active
                          onClick={() => {}}
                        />
                        <ListItem
                          leading={<Avatar displayName="Geliştirici" size="sm" status="idle" />}
                          title="Tasarım Sistemi Ekibi"
                          description="Token ve bileşen standartları"
                          trailing={<Badge tone="neutral">14 Üye</Badge>}
                          onClick={() => {}}
                        />
                      </div>
                    ),
                  },
                  {
                    id: 'loading',
                    label: 'Yükleme İskeleti',
                    content: (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <Skeleton variant="circle" width={40} height={40} />
                          <div className="flex-1">
                            <Skeleton lines={2} />
                          </div>
                        </div>
                        <Skeleton variant="rect" height={56} />
                      </div>
                    ),
                  },
                  {
                    id: 'scroll',
                    label: 'ScrollArea',
                    content: (
                      <ScrollArea maxHeight="130px" className="pr-2 space-y-1.5">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <ListItem
                            key={i}
                            leading={<Icon icon={Hash} size="sm" tone="muted" />}
                            title={`kanal-${i + 1}`}
                            description="Özel kaydırma çubuğu önizlemesi"
                          />
                        ))}
                      </ScrollArea>
                    ),
                  },
                ]}
              />

              <Divider />
              <Tabs
                variant="segmented"
                value={segTab}
                onChange={setSegTab}
                items={[
                  { id: 'all', label: 'Tümü' },
                  { id: 'unread', label: 'Okunmamış', badge: 2 },
                  { id: 'archived', label: 'Arşiv', disabled: true },
                ]}
              />
            </Card>
          </div>
        )}
      </main>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Odak Tuzaklı Örnek Modal"
        description="Tab tuşu pencere içinde döner, ESC veya dış alana tıklama pencereyi kapatır."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                toast({ title: 'Modal onaylandı', tone: 'success' });
              }}
            >
              Onayla
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label="Odaklanabilir Alan" placeholder="Buraya yazabilirsiniz..." />
          <p className="text-xs text-[var(--orb-text-muted)]">
            Modal kapatıldığında odak otomatik olarak açan butona geri döner.
          </p>
        </div>
      </Modal>
    </div>
  );
}
