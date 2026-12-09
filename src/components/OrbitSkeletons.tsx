import { Skeleton } from '../design-system';

export function ChannelTreeSkeleton() {
  return (
    <div className="space-y-4 px-2 py-3" aria-label="Kanallar yükleniyor">
      {[0, 1].map((cat) => (
        <div key={cat} className="space-y-2">
          <Skeleton width={96} height={10} className="mx-1.5" />
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-8 px-2 flex items-center gap-2">
              <Skeleton variant="rect" width={16} height={16} className="shrink-0" />
              <Skeleton
                width={`${55 + ((cat * 3 + row) % 3) * 14}%`}
                height={12}
                className="flex-1"
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function MessageFeedSkeleton() {
  return (
    <div className="space-y-5 px-3 sm:px-5 py-4" aria-label="Mesajlar yükleniyor">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="flex items-start gap-3">
          <Skeleton variant="circle" width={40} height={40} />
          <div className="flex-1 space-y-2 pt-0.5">
            <div className="flex items-center gap-2">
              <Skeleton width={96} height={14} />
              <Skeleton width={48} height={10} />
            </div>
            <Skeleton width={`${64 + (idx % 3) * 12}%`} height={14} />
            {idx % 2 === 0 && <Skeleton width="40%" height={14} />}
          </div>
        </div>
      ))}
    </div>
  );
}
