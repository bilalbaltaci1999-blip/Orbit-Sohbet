import { useState } from 'react';
import { AlertCircle, BadgeCheck, Loader2 } from 'lucide-react';
import { resolveMediaUrl } from '../client/api.ts';
import type { InvitePreviewInfo } from '../shared/invites.ts';
import { ServerOfficialBadgeChip } from './BotBadge.tsx';

interface InvitePreviewCardProps {
  invite: InvitePreviewInfo | null;
  loading?: boolean;
  error?: string;
  accepting?: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onRetry?: () => void;
  retryLabel?: string;
  declineLabel?: string;
}

export function InvitePreviewCard({
  invite,
  loading = false,
  error = '',
  accepting = false,
  onAccept,
  onDecline,
  onRetry,
  retryLabel = 'Farklı Davet Dene',
  declineLabel = 'Hayır, teşekkürler',
}: InvitePreviewCardProps) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  if (loading) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/15 text-[#C084FC] flex items-center justify-center mx-auto">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <p className="text-sm font-medium text-[#F8FAFC]">Davet bilgileri getiriliyor...</p>
        <p className="text-xs text-[#A1A1B5]">Sunucu önizlemesi hazırlanıyor.</p>
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className="p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold font-display text-[#F8FAFC]">Davet Geçersiz veya Süresi Dolmuş</h3>
          <p className="text-sm text-[#A1A1B5] leading-relaxed">
            {error || 'Girdiğiniz davet bağlantısı geçersiz, süresi dolmuş veya kullanım sınırına ulaşmış olabilir.'}
          </p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={onDecline}
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-[#29293D] bg-[#19192A] hover:bg-[#222238] text-[#F8FAFC] text-sm font-medium transition-colors"
          >
            {declineLabel}
          </button>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-colors"
            >
              {retryLabel}
            </button>
          )}
        </div>
      </div>
    );
  }

  const resolvedBanner = !bannerFailed && invite.bannerUrl ? resolveMediaUrl(invite.bannerUrl) || invite.bannerUrl : null;
  const resolvedIcon = !iconFailed && invite.iconUrl ? resolveMediaUrl(invite.iconUrl) || invite.iconUrl : null;
  const accent = invite.accentColor || '#7C3AED';
  const showOfficialChip = invite.officialBadgeKey && invite.officialBadgeKey !== 'none';

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#151522] text-[#F8FAFC]">
      {/* Server visual backdrop */}
      <div className="relative h-36 sm:h-40 w-full overflow-hidden">
        {resolvedBanner ? (
          <img
            src={resolvedBanner}
            alt={`${invite.serverName} görseli`}
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : resolvedIcon ? (
          <img
            src={resolvedIcon}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setIconFailed(true)}
            className="w-full h-full object-cover scale-125 blur-xl opacity-65"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 20% 20%, ${accent}88, transparent 55%), radial-gradient(circle at 80% 30%, #A855F766, transparent 55%), linear-gradient(135deg, #1E1B3A 0%, #11111D 100%)`,
            }}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#151522] via-[#151522]/45 to-black/25"
        />
      </div>

      {/* Centered server icon overlapping backdrop */}
      <div className="relative px-6 pb-6 -mt-10 text-center space-y-4">
        <div className="w-20 h-20 rounded-2xl border-4 border-[#151522] bg-[#19192A] shadow-xl mx-auto overflow-hidden flex items-center justify-center">
          {resolvedIcon ? (
            <img
              src={resolvedIcon}
              alt={invite.serverName}
              referrerPolicy="no-referrer"
              onError={() => setIconFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center text-2xl font-bold text-white"
              style={{
                background: `linear-gradient(135deg, ${accent}, #7C3AED)`,
              }}
            >
              {invite.serverName.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#A1A1B5]">Şuraya katılmak için davet edildin</p>

          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {invite.isVerified && (
              <span
                title="Doğrulanmış Sunucu"
                className="inline-flex items-center justify-center text-[#22C55E] shrink-0"
              >
                <BadgeCheck className="w-5 h-5" />
              </span>
            )}
            <h3 className="text-xl font-bold font-display text-[#F8FAFC] break-words">{invite.serverName}</h3>
            {showOfficialChip && <ServerOfficialBadgeChip badgeKey={invite.officialBadgeKey} compact />}
          </div>

          {invite.serverDescription && (
            <p className="text-xs text-[#A1A1B5] line-clamp-2 max-w-sm mx-auto leading-relaxed">
              {invite.serverDescription}
            </p>
          )}
        </div>

        {/* Online & Member counts */}
        <div className="flex items-center justify-center gap-5 text-xs font-medium text-[#CBD5E1] tabular-nums">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shrink-0" aria-hidden="true" />
            <span>{invite.onlineCount} Çevrim İçi</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] shrink-0" aria-hidden="true" />
            <span>{invite.memberCount} Üye</span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            disabled={accepting}
            onClick={onAccept}
            className="w-full min-h-[44px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
          >
            {accepting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{accepting ? 'Katılınıyor...' : 'Daveti Kabul Et'}</span>
          </button>
          <button
            type="button"
            disabled={accepting}
            onClick={onDecline}
            className="w-full min-h-[44px] px-5 rounded-xl border border-[#29293D] bg-[#19192A] hover:bg-[#222238] disabled:opacity-60 text-[#CBD5E1] hover:text-white text-sm font-medium transition-colors"
          >
            {declineLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
