import { Library, Code2, BarChart3, Database, Settings } from 'lucide-react';
import { useStore, type View } from '../lib/store';

export default function MobileNav() {
  const { state, dispatch } = useStore();

  const items: { id: View; label: string; icon: typeof Library }[] = [
    { id: 'library', label: 'Library', icon: Library },
    { id: 'editor', label: 'Editor', icon: Code2 },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'data', label: 'Data', icon: Database },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  if (state.currentView === 'course') return null;

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-1 border-t border-border-default flex items-center">
      {items.map(item => {
        const Icon = item.icon;
        const active = state.currentView === item.id;
        return (
          <button
            key={item.id}
            onClick={() => dispatch({ type: 'SET_VIEW', view: item.id })}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 transition-colors ${
              active ? 'text-accent' : 'text-text-muted'
            }`}
          >
            <Icon size={18} />
            <span className="text-[10px]">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
