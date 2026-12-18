import type { ReactNode } from 'react';

export interface ErrorBannerProps {
  children: ReactNode;
  onDismiss?: () => void;
}

/** Inline error alert used by the demo samples. */
export function ErrorBanner({ children, onDismiss }: ErrorBannerProps) {
  return (
    <div className="alert" role="alert">
      <span aria-hidden="true">⚠️</span>
      <div>
        <strong>Something went wrong. </strong>
        {children}
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="alert-dismiss"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
