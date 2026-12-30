import React from 'react';
import { RefreshCw, Check } from 'lucide-react';

export interface FetchStepItem {
  label: string;
  status: 'done' | 'loading' | 'pending' | 'missing';
  detail?: string;
}

interface FetchProgressSequenceProps {
  title?: string;
  subtitle: string;
  progressPct: number;
  isRunning: boolean;
  steps: FetchStepItem[];
  className?: string;
}

export const FetchProgressSequence: React.FC<FetchProgressSequenceProps> = ({
  title = 'Fetching subscriber details...',
  subtitle,
  progressPct,
  isRunning,
  steps,
  className = '',
}) => {
  const pct = Math.max(0, Math.min(100, Math.round(progressPct)));

  return (
    <div className={`card-warm p-6 sm:p-8 bg-[#FFFFFF] space-y-5 animate-page-enter ${className}`}>
      {/* Header icon + title + subtitle */}
      <div className="text-center space-y-2 max-w-xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn mx-auto">
          <RefreshCw className={`w-6 h-6 stroke-[2.2] ${isRunning ? 'animate-spin' : ''}`} />
        </div>
        <h3 className="text-lg sm:text-xl font-bold text-[#111827] font-heading">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-[#374151] font-medium leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Progress Bar */}
      <div className="max-w-2xl mx-auto space-y-1.5">
        <div className="w-full h-2.5 rounded-full bg-[#F2E6DA] overflow-hidden">
          <div
            className="h-full rounded-full bg-orange transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-semibold text-[#374151]">
          <span>
            {pct}% &bull; {isRunning ? 'please wait' : pct === 100 ? 'all sources checked' : 'lookup complete'}
          </span>
          <span className="font-mono text-[#111827]">
            {steps.filter((s) => s.status === 'done').length} / {steps.length} verified
          </span>
        </div>
      </div>

      {/* Vertical Step List */}
      <div className="max-w-2xl mx-auto divide-y divide-[#F3E9DF] pt-1">
        {steps.map((step, idx) => {
          const isDone = step.status === 'done';
          const isLoading = step.status === 'loading';
          const isMissing = step.status === 'missing';

          return (
            <div
              key={idx}
              className="py-3 flex items-center justify-between gap-4 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isDone ? (
                  <span className="w-6 h-6 rounded-full bg-green text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  </span>
                ) : isLoading ? (
                  <span className="w-6 h-6 rounded-full bg-orange text-white flex items-center justify-center shrink-0 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </span>
                ) : (
                  <span className="w-6 h-6 rounded-full border-2 border-[#DDD0C3] bg-[#FFF8F3] shrink-0" />
                )}

                <div className="min-w-0">
                  <span className="font-semibold text-[#111827] block truncate">
                    {step.label}
                  </span>
                  {step.detail && (
                    <span className="text-[11px] font-mono text-[#374151] block truncate">
                      {step.detail}
                    </span>
                  )}
                </div>
              </div>

              <span
                className={`shrink-0 font-bold text-xs font-heading ${
                  isDone
                    ? 'text-green'
                    : isLoading
                    ? 'text-orange-btn'
                    : isMissing
                    ? 'text-[#4B5563]'
                    : 'text-[#4B5563]'
                }`}
              >
                {isDone
                  ? 'Done'
                  : isLoading
                  ? 'Loading...'
                  : isMissing
                  ? 'No record'
                  : 'Pending'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
