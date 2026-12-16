import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function CardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Yükleniyor">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse overflow-hidden rounded-lg border border-[#DADCE0] bg-white p-4"
        >
          <div className="mb-3 h-32 rounded-md bg-[#E8EAED]" />
          <div className="mb-2 h-4 w-3/4 rounded bg-[#E8EAED]" />
          <div className="mb-3 h-3.5 w-1/2 rounded bg-[#E8EAED]" />
          <div className="flex justify-between">
            <div className="h-5 w-16 rounded bg-[#E8EAED]" />
            <div className="h-7 w-20 rounded-md bg-[#E8EAED]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-3" aria-label="Yükleniyor">
      <div className="h-6 w-1/3 rounded bg-[#E8EAED]" />
      <div className="h-28 rounded-lg bg-[#E8EAED]" />
      <div className="h-48 rounded-lg bg-[#E8EAED]" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[#DADCE0] bg-white px-5 py-10 text-center">
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#F1F3F4] text-[#5F6368]">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#202124]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[#5F6368]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-[#FAD2CF] bg-[#FCE8E6] px-5 py-8 text-center"
    >
      <AlertCircle className="mb-2 h-6 w-6 text-[#C5221F]" />
      <h3 className="text-sm font-semibold text-[#202124]">Veri yüklenemedi</h3>
      <p className="mt-1 max-w-md text-xs text-[#C5221F]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#1A73E8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tekrar Dene
        </button>
      )}
    </div>
  );
}
