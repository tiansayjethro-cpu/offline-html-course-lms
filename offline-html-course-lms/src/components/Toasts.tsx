import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { useStore } from '../lib/store';

export default function Toasts() {
  const { state, dispatch } = useStore();

  if (state.toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {state.toasts.map(toast => {
        const icons = {
          success: <CheckCircle2 size={16} className="text-success flex-shrink-0" />,
          error: <XCircle size={16} className="text-danger flex-shrink-0" />,
          info: <Info size={16} className="text-accent flex-shrink-0" />,
        };
        const bgColors = {
          success: 'bg-success/5 border-success/20',
          error: 'bg-danger/5 border-danger/20',
          info: 'bg-accent-subtle border-accent/20',
        };
        return (
          <div
            key={toast.id}
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg animate-toast ${bgColors[toast.type]} bg-surface-0`}
          >
            {icons[toast.type]}
            <span className="text-sm text-text-primary flex-1">{toast.message}</span>
            <button
              onClick={() => dispatch({ type: 'REMOVE_TOAST', id: toast.id })}
              className="text-text-muted hover:text-text-primary flex-shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
