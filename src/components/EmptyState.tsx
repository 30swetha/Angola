import React from 'react';
import { LucideIcon } from 'lucide-react';
import { SpotEmptyState } from './Illustrations';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`card-base p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto my-6 animate-page-enter ${className}`}
    >
      <SpotEmptyState className="mb-3" />
      <h3 className="text-base font-bold text-[#111827] mb-1 font-heading">{title}</h3>
      {description && <p className="text-sm text-[#374151] mb-4 max-w-sm leading-relaxed">{description}</p>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="btn-orange text-sm"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
