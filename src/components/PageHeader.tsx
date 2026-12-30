import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  helperText?: string;
  icon?: React.ElementType;
  showBack?: boolean;
  backTo?: string;
  badgeText?: string;
  action?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  helperText,
  icon: Icon,
  showBack = false,
  backTo,
  badgeText,
  action,
}) => {
  const navigate = useNavigate();
  const desc = helperText || subtitle;

  const handleBack = () => {
    if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="page-header-strip mb-6 flex flex-wrap items-center justify-between gap-4 animate-page-enter">
      {/* Subtle decorative warm accent orb (non-obtrusive) */}
      <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-orange-soft/70 pointer-events-none blur-xl" />

      <div className="relative z-10 flex items-center gap-3.5">
        {showBack && (
          <button
            type="button"
            onClick={handleBack}
            className="p-2 rounded-xl bg-white border border-orange-border hover:bg-orange-soft text-ink transition-all cursor-pointer mr-1 shadow-2xs"
            title="Back to previous screen"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
          </button>
        )}

        {Icon && (
          <div className="w-11 h-11 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn shrink-0 shadow-2xs">
            <Icon className="w-5 h-5 stroke-[2.2]" />
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-bold text-[#111827] leading-tight font-heading">
              {title}
            </h1>
            {badgeText && (
              <span className="hidden sm:inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold bg-orange-soft text-orange-900 border border-orange-border">
                {badgeText}
              </span>
            )}
          </div>
          {desc && (
            <p className="text-xs sm:text-sm text-[#374151] font-medium mt-0.5 max-w-2xl">
              {desc}
            </p>
          )}
        </div>
      </div>

      {action && <div className="relative z-10 flex items-center gap-2.5">{action}</div>}
    </div>
  );
};
