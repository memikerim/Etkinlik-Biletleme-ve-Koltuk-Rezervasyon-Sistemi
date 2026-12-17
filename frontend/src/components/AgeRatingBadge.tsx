export interface AgeRatingBadgeProps {
  minimumAge?: number | null;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

function getAgeRatingMeta(minimumAge?: number | null) {
  const age = typeof minimumAge === 'number' && minimumAge > 0 ? Math.floor(minimumAge) : 0;

  if (age === 0) {
    return {
      age: 0,
      label: 'Genel İzleyici (Tüm yaşlar)',
      shortLabel: 'Genel İzleyici',
      circleClass: 'border-[#137333] bg-[#E6F4EA] text-[#137333]',
    };
  }

  if (age <= 12) {
    return {
      age,
      label: `${age} yaş ve üzeri`,
      shortLabel: `${age} yaş ve üzeri`,
      circleClass: 'border-[#1A73E8] bg-[#E8F0FE] text-[#1A73E8]',
    };
  }

  if (age <= 15) {
    return {
      age,
      label: `${age} yaş ve üzeri`,
      shortLabel: `${age} yaş ve üzeri`,
      circleClass: 'border-[#B06000] bg-[#FEF7E0] text-[#B06000]',
    };
  }

  if (age <= 17) {
    return {
      age,
      label: `${age} yaş ve üzeri`,
      shortLabel: `${age} yaş ve üzeri`,
      circleClass: 'border-[#C26401] bg-[#FEF3E6] text-[#C26401]',
    };
  }

  return {
    age,
    label: `${age} yaş ve üzeri`,
    shortLabel: `${age} yaş ve üzeri`,
    circleClass: 'border-[#C5221F] bg-[#FCE8E6] text-[#C5221F]',
  };
}

export function AgeRatingBadge({ minimumAge, size = 'sm', showLabel = false }: AgeRatingBadgeProps) {
  const meta = getAgeRatingMeta(minimumAge);
  const sizeClass = size === 'md' ? 'h-8 w-8 text-[11px]' : 'h-7 w-7 text-[10px]';
  const iconClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  const circle = (
    <span
      role="img"
      title={meta.label}
      aria-label={meta.label}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full border-[1.5px] font-bold leading-none tracking-tight ${sizeClass} ${meta.circleClass}`}
    >
      {meta.age === 0 ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={iconClass}
          aria-hidden="true"
        >
          <circle cx="9" cy="7" r="2.5" />
          <path d="M4.5 18v-1.5a3.5 3.5 0 0 1 3.5-3.5h2a3.5 3.5 0 0 1 3.5 3.5V18" />
          <circle cx="16.5" cy="9" r="2" />
          <path d="M15 18v-1.2a2.8 2.8 0 0 1 2.5-2.8h.5a2.5 2.5 0 0 1 2.5 2.5V18" />
        </svg>
      ) : (
        <span>{meta.age}+</span>
      )}
    </span>
  );

  if (!showLabel) {
    return circle;
  }

  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#5F6368]" title={meta.label}>
      {circle}
      <span>{meta.shortLabel}</span>
    </span>
  );
}
