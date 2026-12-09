import React, { useEffect, useState } from 'react';
import { Check, Flag, ShieldAlert } from 'lucide-react';
import { Button, Icon, Modal, Textarea } from '../../design-system';
import { submitSafetyReport } from '../../lib/orbitFirestore';
import type {
  SafetyReportCategory,
  SafetyReportTargetType,
  UserPublicProfile,
} from '../../lib/orbitTypes';
import { validateSafetyReport } from '../../lib/orbitValidation';

export interface SafetyReportTarget {
  targetType: SafetyReportTargetType;
  targetId: string;
  targetLabel: string;
  serverId?: string;
  channelId?: string;
}

const CATEGORY_OPTIONS: {
  id: SafetyReportCategory;
  label: string;
  description: string;
}[] = [
  {
    id: 'spam',
    label: 'Spam veya Dolandırıcılık',
    description: 'İstenmeyen reklam, kimlik avı bağlantıları veya bot etkinliği',
  },
  {
    id: 'harassment',
    label: 'Taciz veya Zorbalık',
    description: 'Hedef alma, hakaret, tehdit veya ısrarlı rahatsızlık',
  },
  {
    id: 'inappropriate',
    label: 'Uygunsuz İçerik',
    description: 'Topluluk kurallarına aykırı görsel, metin veya profil öğesi',
  },
  {
    id: 'raid',
    label: 'İstila / Koordineli Saldırı',
    description: 'Sunucu düzenini bozmaya yönelik toplu spam veya saldırı',
  },
  {
    id: 'other',
    label: 'Diğer Güvenlik İhlali',
    description: 'Yukarıdakiler dışındaki topluluk ihlalleri',
  },
];

export function SafetyReportModal({
  target,
  reporter,
  onClose,
  onSubmitted,
}: {
  target: SafetyReportTarget | null;
  reporter: UserPublicProfile;
  onClose: () => void;
  onSubmitted?: (message: string) => void;
}) {
  const [category, setCategory] = useState<SafetyReportCategory>('spam');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setCategory(target.targetType === 'server' ? 'raid' : 'spam');
    setDetails('');
    setError(null);
    setSubmittedId(null);
  }, [target]);

  if (!target) return null;

  const targetTypeLabel =
    target.targetType === 'message'
      ? 'Mesaj Bildirimi'
      : target.targetType === 'user'
        ? 'Kullanıcı Bildirimi'
        : 'Sunucu Güvenlik Bildirimi';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateSafetyReport(category, details);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const id = await submitSafetyReport({
        reporter,
        targetType: target.targetType,
        targetId: target.targetId,
        targetLabel: target.targetLabel,
        serverId: target.serverId,
        channelId: target.channelId,
        category,
        details,
      });
      setSubmittedId(id);
      onSubmitted?.('Güvenlik bildirimin kaydedildi ve inceleme kuyruğuna alındı.');
    } catch {
      setError('Bildirim gönderilemedi. Bağlantını kontrol edip tekrar dene.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      size="lg"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="w-7 h-7 rounded-[var(--orb-radius-md)] bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)] flex items-center justify-center shrink-0">
            <Icon icon={Flag} size="sm" tone="danger" />
          </span>
          <span>{targetTypeLabel}</span>
        </span>
      }
      description={target.targetLabel}
    >
      {submittedId ? (
        <div className="py-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[var(--orb-success-soft)] text-[var(--orb-success-text)] flex items-center justify-center mx-auto">
            <Icon icon={Check} size="lg" tone="success" />
          </div>
          <div className="space-y-1">
            <h4 className="text-base font-bold text-[var(--orb-text-primary)]">
              Bildirimin Alındı
            </h4>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              Güvenlik kaydın (<span className="font-mono">{submittedId}</span>) inceleme
              kuyruğuna güvenle kaydedildi.
            </p>
          </div>
          <Button variant="primary" fullWidth onClick={onClose}>
            Tamam
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">İhlal Kategorisi</p>
            <div className="space-y-1.5" role="radiogroup" aria-label="İhlal Kategorisi">
              {CATEGORY_OPTIONS.map((opt) => {
                const selected = category === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setCategory(opt.id)}
                    className={`w-full px-3.5 py-2.5 rounded-[var(--orb-radius-lg)] border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--orb-danger)] bg-[var(--orb-danger-soft)]'
                        : 'border-[var(--orb-border-subtle)] orbit-surface hover:bg-[var(--orb-bg-hover)]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-[var(--orb-text-muted)] mt-0.5">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Textarea
              id="safety-report-details"
              label="Olay Detayları (en az 10 karakter)"
              rows={4}
              maxLength={600}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Ne yaşandığını kısaca ve net biçimde açıkla..."
            />
            <div className="flex justify-between text-[11px] text-[var(--orb-text-muted)]">
              <span>Bildirimlerin gizlilik içinde saklanır.</span>
              <span className="tabular-nums">{details.trim().length}/600</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)] flex items-center gap-2"
            >
              <Icon icon={ShieldAlert} size="sm" tone="danger" className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button variant="secondary" fullWidth onClick={onClose}>
              Vazgeç
            </Button>
            <Button type="submit" variant="danger" fullWidth loading={submitting}>
              {submitting ? 'Gönderiliyor...' : 'Raporu Gönder'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
