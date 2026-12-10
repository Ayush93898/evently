import { AlertTriangle } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load content',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      className="rounded-lg bg-surface-container-low border border-error/40 p-8 md:p-10 text-center flex flex-col items-center gap-4"
    >
      <div className="w-12 h-12 rounded-full bg-error-container/50 flex items-center justify-center text-error">
        <AlertTriangle className="w-6 h-6" aria-hidden="true" />
      </div>
      <h2 className="font-headline text-headline-sm text-on-surface">{title}</h2>
      <p className="font-body text-body-md text-on-surface-variant max-w-md">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 px-5 py-2.5 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change"
        >
          Try Again
        </button>
      )}
    </section>
  );
}
