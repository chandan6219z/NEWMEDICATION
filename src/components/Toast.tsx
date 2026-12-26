import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role="status"
      aria-live={isError ? 'assertive' : 'polite'}
      className="fixed bottom-5 right-5 z-50 max-w-sm animate-slide-up"
    >
      <div
        className={`flex items-start gap-3 rounded-2xl px-4 py-3.5 shadow-lg border ${
          isError
            ? 'bg-white border-red-200 text-[#142322]'
            : 'bg-[#142322] border-[#142322] text-white'
        }`}
      >
        {isError ? (
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <p className="text-sm leading-snug font-medium pr-2">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={`p-1 -m-1 rounded-lg transition-colors shrink-0 ${
            isError
              ? 'text-[#526664] hover:bg-red-50 hover:text-red-700'
              : 'text-white/70 hover:text-white hover:bg-white/10'
          }`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
