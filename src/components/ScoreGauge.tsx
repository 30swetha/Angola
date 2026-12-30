import React from 'react';

interface ScoreGaugeProps {
  score: number; // ML Anomaly Score in [0.0, 1.0]
  bandLabel?: string;
  size?: number;
  className?: string;
  fraudFlag?: boolean;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  bandLabel,
  size = 210,
  className = '',
  fraudFlag,
}) => {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(score) ? score : 0));
  const strokeWidth = 14;
  const radius = (size - strokeWidth * 2) / 2;
  const arcLength = Math.PI * radius;
  const strokeDashoffset = arcLength - clamped * arcLength;

  const isCritical = fraudFlag || clamped >= 0.6;
  const isElevated = !isCritical && clamped >= 0.35;

  const color = isCritical ? '#DC2626' : isElevated ? '#EA580C' : '#15803D';
  const badgeTextColor = '#FFFFFF';
  const label = bandLabel || (isCritical ? 'High Anomaly' : isElevated ? 'Elevated Risk' : 'Normal Profile');

  return (
    <div className={`flex flex-col items-center justify-center ${className}`}>
      <div className="relative" style={{ width: size, height: size / 2 + strokeWidth + 8 }}>
        <svg
          width={size}
          height={size / 2 + strokeWidth}
          viewBox={`0 0 ${size} ${size / 2 + strokeWidth}`}
          className="overflow-visible"
        >
          <path
            d={`M ${strokeWidth} ${size / 2} A ${radius} ${radius} 0 0 1 ${size - strokeWidth} ${size / 2}`}
            fill="none"
            stroke="#EFE6DD"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d={`M ${strokeWidth} ${size / 2} A ${radius} ${radius} 0 0 1 ${size - strokeWidth} ${size / 2}`}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={arcLength}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>

        <div className="absolute inset-x-0 top-5 flex flex-col items-center justify-start text-center pointer-events-none">
          <span className="text-2xl font-black font-mono tracking-tight" style={{ color }}>
            {clamped.toFixed(3)}
          </span>
          <span
            className="mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs"
            style={{ backgroundColor: color, color: badgeTextColor }}
          >
            {label}
          </span>
        </div>
      </div>

      <div className="w-full flex flex-col items-center gap-1 mt-1">
        <span className="text-[11px] font-bold text-[#111827] uppercase tracking-wider">
          ML Anomaly Score
        </span>
        <div className="w-full flex justify-between px-3 text-[11px] font-mono font-semibold text-[#374151]">
          <span>0.00 (Safe)</span>
          <span>0.50</span>
          <span>1.00 (Flag)</span>
        </div>
      </div>
    </div>
  );
};
