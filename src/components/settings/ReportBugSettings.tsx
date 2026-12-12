import React from 'react';
import { Badge, Button, Card, Icon, IconButton, Input, Select, Switch, Textarea } from '../../design-system';
import { AlertCircle, Bug, CheckCircle2, Layout, Send, Sparkles, Trash2, Trophy } from 'lucide-react';
import { OrbitBadgePill } from '../OrbitBadges';
import { ORBIT_LIMITS } from '../../lib/orbitValidation';
import { deleteBetaFeedback } from '../../lib/orbitFirestore';
import { type BetaFeedbackCategory, type BetaFeedbackItem } from '../../lib/orbitTypes';
import { type SettingsPage } from '../SettingsModal';

const REPORT_AREAS = [
  'Genel Orbit',
  'Ses ve Görüntü',
  'Kanallar ve Roller',
  'Sohbet ve DM',
  'Bildirimler',
  'Profil ve Rozetler',
] as const;

interface ReportBugSettingsProps {
  setPage: (page: SettingsPage) => void;
  reportNotice: { type: 'success' | 'error'; text: string } | null;
  handleSubmitReportBug: (e: React.FormEvent) => Promise<void>;
  reportCategory: BetaFeedbackCategory;
  setReportCategory: React.Dispatch<React.SetStateAction<BetaFeedbackCategory>>;
  reportArea: string;
  setReportArea: React.Dispatch<React.SetStateAction<string>>;
  reportTitle: string;
  setReportTitle: React.Dispatch<React.SetStateAction<string>>;
  reportDetails: string;
  setReportDetails: React.Dispatch<React.SetStateAction<string>>;
  reportIncludeDiag: boolean;
  setReportIncludeDiag: React.Dispatch<React.SetStateAction<boolean>>;
  reportSubmitting: boolean;
  myFeedbackList: BetaFeedbackItem[];
}

export function ReportBugSettings({
  setPage,
  reportNotice,
  handleSubmitReportBug,
  reportCategory,
  setReportCategory,
  reportArea,
  setReportArea,
  reportTitle,
  setReportTitle,
  reportDetails,
  setReportDetails,
  reportIncludeDiag,
  setReportIncludeDiag,
  reportSubmitting,
  myFeedbackList,
}: ReportBugSettingsProps) {
  return (
    <div className="space-y-5">
      <Card padding="md" surface="dock" className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-2 text-[var(--orb-accent-text)] text-xs font-bold uppercase tracking-wider">
            <Icon icon={Bug} size="sm" tone="accent" />
            <span>Orbit Sorun &amp; Öneri Bildirim Merkezi</span>
          </div>
          <OrbitBadgePill
            badgeId="bug_hunter_silver"
            compact
            onClick={() => setPage('credits')}
          />
        </div>
        <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
          Karşılaştığın teknik sorunları, arayüz iyileştirme fikirlerini veya yeni
          özellik önerilerini doğrudan Orbit ekibine iletebilirsin. Onaylanıp Orbit&apos;e
          eklenen tüm katkılar Teşekkürler sicilinde adınla yayınlanır.
        </p>
      </Card>

      {reportNotice && (
        <div
          role="status"
          className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            reportNotice.type === 'success'
              ? 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
              : 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Icon
              icon={reportNotice.type === 'success' ? CheckCircle2 : AlertCircle}
              size="sm"
              tone={reportNotice.type === 'success' ? 'success' : 'danger'}
              className="shrink-0"
            />
            <span>{reportNotice.text}</span>
          </div>
          {reportNotice.type === 'success' && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Trophy}
              onClick={() => setPage('credits')}
              className="shrink-0"
            >
              Teşekkürler Sicilini Gör
            </Button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmitReportBug}>
        <Card padding="md" surface="dock" className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--orb-text-primary)]">
              Bildirim Türü
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'bug', label: 'Hata / Sorun', icon: Bug },
                  { id: 'feature', label: 'Özellik Önerisi', icon: Sparkles },
                  { id: 'ui', label: 'Arayüz Fikri', icon: Layout },
                ] as const
              ).map((cat) => (
                <Button
                  key={cat.id}
                  type="button"
                  variant={reportCategory === cat.id ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={cat.icon}
                  onClick={() => setReportCategory(cat.id)}
                >
                  {cat.label}
                </Button>
              ))}
            </div>
          </div>

          <Select
            label="İlgili Alan"
            size="sm"
            value={reportArea}
            onChange={(e) => setReportArea(e.target.value)}
            options={REPORT_AREAS.map((area) => ({ value: area, label: area }))}
          />

          <Input
            label="Kısa Başlık *"
            type="text"
            maxLength={ORBIT_LIMITS.FEEDBACK_TITLE_MAX}
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="Örn. Ses odası ayrılma ses seviyesi ayrı ayarlanabilir"
            hint={`${reportTitle.trim().length}/${ORBIT_LIMITS.FEEDBACK_TITLE_MAX} karakter`}
          />

          <Textarea
            label="Detaylı Açıklama *"
            rows={4}
            maxLength={ORBIT_LIMITS.FEEDBACK_DETAILS_MAX}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Hatanın nasıl tekrarlandığını veya önerdiğin özelliğin Orbit'e ne katacağını açıkla..."
            hint={`${reportDetails.trim().length}/${ORBIT_LIMITS.FEEDBACK_DETAILS_MAX} karakter (en az 10)`}
          />

          <div className="border-t border-[var(--orb-divider)] pt-2">
            <Switch
              label="Sansürlenmiş sistem bilgisi ekle"
              description="Aktif tema ve ekran boyutu dışında kişisel bilgi içermez."
              checked={reportIncludeDiag}
              onChange={setReportIncludeDiag}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={Trophy}
              onClick={() => setPage('credits')}
            >
              Teşekkürler Sicili
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={reportSubmitting}
              leftIcon={Send}
            >
              {reportSubmitting ? 'Gönderiliyor...' : 'Bildirimi Gönder'}
            </Button>
          </div>
        </Card>
      </form>

      {myFeedbackList.length > 0 && (
        <div className="space-y-2">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Gönderdiğin Bildirimler ({myFeedbackList.length})
          </p>
          <Card
            padding="none"
            surface="dock"
            className="divide-y divide-[var(--orb-divider)] overflow-hidden"
          >
            {myFeedbackList.map((fb) => (
              <div key={fb.id} className="p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                      {fb.title}
                    </p>
                    <Badge
                      tone={fb.status === 'reviewed' ? 'success' : 'accent'}
                      size="sm"
                    >
                      {fb.status === 'reviewed' ? "Orbit'e Eklendi" : 'İnceleniyor'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
                    {fb.details}
                  </p>
                </div>
                <IconButton
                  icon={Trash2}
                  label="Bildirimi sil"
                  tone="danger"
                  size="sm"
                  onClick={() => void deleteBetaFeedback(fb.id)}
                />
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
