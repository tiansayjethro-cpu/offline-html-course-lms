import { Sun, Moon, BookOpen } from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';

export default function SettingsView() {
  const { state, dispatch } = useStore();
  const settings = state.settings;

  const updateSetting = async <K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) => {
    const updated = { ...settings, [key]: value };
    dispatch({ type: 'SET_SETTINGS', settings: updated });
    await db.saveSettings(updated);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-surface-0">
      <div className="max-w-2xl mx-auto px-6 py-8">
        <h1 className="text-2xl font-bold text-text-primary tracking-tight mb-1">Settings</h1>
        <p className="text-sm text-text-muted mb-8">Customize your learning environment</p>

        {/* Theme */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Appearance</h2>
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'light' as const, label: 'Light', icon: Sun, colors: 'bg-white border-gray-200 text-gray-700' },
              { id: 'dark' as const, label: 'Dark', icon: Moon, colors: 'bg-gray-900 border-gray-700 text-gray-200' },
              { id: 'sepia' as const, label: 'Sepia', icon: BookOpen, colors: 'bg-amber-50 border-amber-200 text-amber-900' },
            ].map(theme => {
              const Icon = theme.icon;
              const active = settings.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  onClick={() => updateSetting('theme', theme.id)}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                    active ? 'border-accent ring-2 ring-accent/20' : 'border-border-default hover:border-border-default'
                  } ${theme.colors}`}
                >
                  <Icon size={20} />
                  <span className="text-xs font-medium">{theme.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Font Size */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Typography</h2>
          <div className="bg-surface-1 border border-border-default rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-text-primary">Font Size</label>
              <span className="text-sm font-mono text-text-muted">{settings.fontSize}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={24}
              step={1}
              value={settings.fontSize}
              onChange={e => updateSetting('fontSize', Number(e.target.value))}
              className="w-full accent-accent"
            />
            <div className="flex justify-between text-[10px] text-text-muted mt-1">
              <span>Small</span>
              <span>Default</span>
              <span>Large</span>
            </div>
          </div>
        </section>

        {/* Reading Width */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Reading</h2>
          <div className="bg-surface-1 border border-border-default rounded-xl p-4 space-y-4">
            <div>
              <label className="text-sm text-text-primary mb-2 block">Reading Width</label>
              <div className="grid grid-cols-4 gap-2">
                {(['narrow', 'medium', 'wide', 'full'] as const).map(w => (
                  <button
                    key={w}
                    onClick={() => updateSetting('readingWidth', w)}
                    className={`px-3 py-2 text-xs rounded-lg border transition-all ${
                      settings.readingWidth === w ? 'border-accent bg-accent-subtle text-accent' : 'border-border-default text-text-secondary hover:bg-surface-2'
                    }`}
                  >
                    {w.charAt(0).toUpperCase() + w.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-sm text-text-primary">Focus Session Duration</label>
                <span className="text-sm font-mono text-text-muted">{settings.focusSessionDuration} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={settings.focusSessionDuration}
                onChange={e => updateSetting('focusSessionDuration', Number(e.target.value))}
                className="w-full mt-2 accent-accent"
              />
            </div>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Keyboard Shortcuts</h2>
          <div className="bg-surface-1 border border-border-default rounded-xl divide-y divide-border-subtle">
            {[
              { keys: 'Ctrl + F', desc: 'Toggle focus mode' },
              { keys: 'Esc', desc: 'Exit focus mode / Go back' },
              { keys: 'Arrow Left/Right', desc: 'Navigate between lessons' },
            ].map(shortcut => (
              <div key={shortcut.keys} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm text-text-secondary">{shortcut.desc}</span>
                <kbd className="px-2 py-1 text-[10px] font-mono bg-surface-2 border border-border-default rounded text-text-muted">{shortcut.keys}</kbd>
              </div>
            ))}
          </div>
        </section>

        {/* Switch Mode */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">Mode</h2>
          <div className="space-y-3">
            <div className="bg-surface-1 border border-border-default rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-text-primary font-medium">Developer Mode</p>
                  <p className="text-xs text-text-muted mt-0.5">You're using the full-featured version</p>
                </div>
                <button
                  onClick={() => {
                    localStorage.setItem('learnvault-mode', 'library');
                    dispatch({ type: 'SET_APP_MODE', mode: 'library' });
                  }}
                  className="px-4 py-2 text-xs bg-surface-2 text-text-secondary rounded-lg hover:bg-surface-3 transition-colors"
                >
                  Switch to Library Mode
                </button>
              </div>
            </div>
            <button
              onClick={() => {
                localStorage.removeItem('learnvault-mode');
                dispatch({ type: 'SET_APP_MODE', mode: 'none' });
              }}
              className="w-full text-left bg-surface-1 border border-border-default rounded-xl p-4 hover:bg-surface-2 transition-colors"
            >
              <p className="text-sm text-text-primary font-medium">Show Mode Selection</p>
              <p className="text-xs text-text-muted mt-0.5">Go back to the welcome screen to choose a different mode</p>
            </button>
          </div>
        </section>

        {/* About */}
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4">About</h2>
          <div className="bg-surface-1 border border-border-default rounded-xl p-4">
            <p className="text-sm text-text-primary font-medium">LearnVault</p>
            <p className="text-xs text-text-muted mt-1">Offline Learning Management System</p>
            <p className="text-xs text-text-muted mt-1">All data stored locally in your browser. No server. No tracking.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
