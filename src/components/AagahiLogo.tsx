interface AagahiLogoProps {
  compact?: boolean;
  className?: string;
  light?: boolean;
}

export function AagahiLogo({ compact = false, className = '', light = false }: AagahiLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label="AAGAHI">
      <svg
        viewBox="0 0 48 48"
        className="h-9 w-9 shrink-0"
        role="img"
        aria-label="AAGAHI mark"
      >
        <defs>
          <linearGradient id="aagahi-mark-bg" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0B7A55" />
            <stop offset="1" stopColor="#075B43" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#aagahi-mark-bg)" />
        <path
          d="M24 9v24M15 34h18M24 12c-3.8 0-7.2 2.1-9 5.5h18C31.2 14.1 27.8 12 24 12ZM15 17.5l-4.5 9h9l-4.5-9ZM33 17.5l-4.5 9h9l-4.5-9ZM10.5 26.5c1.2 2.3 3 3.5 4.5 3.5s3.3-1.2 4.5-3.5M28.5 26.5c1.2 2.3 3 3.5 4.5 3.5s3.3-1.2 4.5-3.5"
          fill="none"
          stroke="#F1D99A"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="36.5" cy="11.5" r="3" fill="#D8B866" />
      </svg>
      {!compact && (
        <span className="leading-none">
          <span
            className={`block text-[19px] font-bold tracking-[0.14em] ${light ? 'text-white' : 'text-[#075B43]'}`}
          >
            AAGAHI
          </span>
          <span
            className={`mt-0.5 block text-[8px] font-semibold uppercase tracking-[0.16em] ${light ? 'text-[#D9E7E1]' : 'text-[#68766F]'}`}
          >
            Legal Assistance
          </span>
        </span>
      )}
    </span>
  );
}
