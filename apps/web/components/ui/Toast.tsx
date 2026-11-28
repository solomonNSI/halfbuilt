"use client";

export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      className="fixed bottom-6 left-1/2 z-50 max-w-md -translate-x-1/2 rounded-lg border border-reviving/50 bg-panel px-4 py-3 text-sm text-fg shadow-lg"
      role="status"
    >
      <div className="flex items-start gap-3">
        <p className="flex-1">{message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 text-muted hover:text-fg"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}