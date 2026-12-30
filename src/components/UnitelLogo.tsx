import React from 'react';

export interface UnitelLogoProps {
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  onDark?: boolean;
  className?: string;
}

/**
 * Custom UNITEL brand emblem combining telecom signal arcs, rising credit bars,
 * and a subtle smartphone silhouette matching the warm orange & peach wave theme.
 */
export const UnitelLogo: React.FC<UnitelLogoProps> = ({
  subtitle = 'Equipment Financing',
  size = 'md',
  showText = true,
  onDark = false,
  className = '',
}) => {
  const iconDim =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-10 h-10';

  const titleClass =
    size === 'sm'
      ? 'text-xs'
      : size === 'lg'
      ? 'text-lg sm:text-xl'
      : 'text-sm sm:text-base';

  const subClass =
    size === 'sm' ? 'text-[9px]' : size === 'lg' ? 'text-xs' : 'text-[10px]';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0 drop-shadow-[0_3px_8px_rgba(143,42,3,0.28)] transition-transform group-hover:scale-105`}
        role="img"
        aria-label="UNITEL Symbol"
      >
        <defs>
          <linearGradient id={onDark ? 'unitelBoxWhite' : 'unitelBoxOrange'} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={onDark ? '#FFFFFF' : '#EA580C'} />
            <stop offset="100%" stopColor={onDark ? '#FFF8F3' : '#B93A06'} />
          </linearGradient>
        </defs>

        {/* Squircle badge: pure white on dark orange header, orange gradient on light surfaces */}
        <rect x="2" y="2" width="36" height="36" rx="11" fill={onDark ? 'url(#unitelBoxWhite)' : 'url(#unitelBoxOrange)'} />
        <rect
          x="2.75"
          y="2.75"
          width="34.5"
          height="34.5"
          rx="10.25"
          stroke={onDark ? '#FFFFFF' : '#FFF8F3'}
          strokeOpacity={onDark ? '0.9' : '0.35'}
          strokeWidth="1.2"
        />

        {/* Ascending Telecom Signal / Credit Score Bars */}
        <rect x="10.5" y="23.5" width="3.5" height="6" rx="1.6" fill={onDark ? '#B93A06' : '#FFFFFF'} fillOpacity="0.92" />
        <rect x="16" y="19" width="3.5" height="10.5" rx="1.6" fill={onDark ? '#EA580C' : '#FFFFFF'} fillOpacity="0.96" />
        <rect x="21.5" y="14.5" width="3.5" height="15" rx="1.6" fill={onDark ? '#B93A06' : '#FFFFFF'} />

        {/* Stylized Mobile / Wireless Arc over Signal Peak */}
        <path
          d="M25.5 11.2C27.9 12.1 29.7 14 30.5 16.4"
          stroke={onDark ? '#EA580C' : '#FFFFFF'}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M25.6 7.8C29.5 9.1 32.4 12.1 33.6 16"
          stroke={onDark ? '#EA580C' : '#FFFFFF'}
          strokeOpacity="0.7"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Signal Origin Beacon Dot */}
        <circle cx="12.25" cy="14.5" r="2.2" fill={onDark ? '#EA580C' : '#FFFFFF'} />
      </svg>

      {showText && (
        <div className="flex flex-col min-w-0 leading-none">
          <span
            className={`font-heading font-extrabold tracking-[0.08em] uppercase transition-colors ${
              onDark ? 'text-white group-hover:text-[#FFE7D1]' : 'text-[#111827] group-hover:text-[#B93A06]'
            } ${titleClass}`}
          >
            UNITEL
          </span>
          {subtitle && (
            <span
              className={`${subClass} font-bold tracking-wide mt-1 truncate ${
                onDark ? 'text-white/90' : 'text-[#B93A06]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
