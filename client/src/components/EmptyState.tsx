import React from 'react';
import { SearchX } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  action,
  icon,
}: EmptyStateProps) {
  return (
    <section className="rounded-lg bg-surface-container-low border border-outline-variant p-10 md:p-12 text-center flex flex-col items-center gap-4">
      <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant">
        {icon ?? <SearchX className="w-6 h-6" aria-hidden="true" />}
      </div>
      <h2 className="font-headline text-headline-md text-on-surface">{title}</h2>
      <p className="font-body text-body-md text-on-surface-variant max-w-md">{description}</p>
      {action ? (
        <div className="mt-2">{action}</div>
      ) : (
        actionLabel &&
        onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-2 px-5 py-2.5 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change"
          >
            {actionLabel}
          </button>
        )
      )}
    </section>
  );
}
