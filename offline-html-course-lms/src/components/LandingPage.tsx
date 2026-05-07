import { BookOpen, Code2, ArrowRight, FolderOpen, Play, Shield } from 'lucide-react';
import { useStore } from '../lib/store';

export default function LandingPage() {
  const { dispatch } = useStore();

  const selectMode = (mode: 'library' | 'developer') => {
    // Save preference to localStorage
    localStorage.setItem('learnvault-mode', mode);
    dispatch({ type: 'SET_APP_MODE', mode });
  };

  return (
    <div className="min-h-screen bg-surface-0 flex flex-col">
      {/* Header */}
      <header className="px-6 py-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-accent mb-6">
          <BookOpen size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-bold text-text-primary tracking-tight">Welcome to LearnVault</h1>
        <p className="text-text-secondary mt-2 max-w-md mx-auto">
          Your offline learning library for HTML courses and educational content
        </p>
      </header>

      {/* Mode Selection */}
      <main className="flex-1 flex items-center justify-center px-6 pb-12">
        <div className="w-full max-w-3xl">
          <p className="text-center text-sm text-text-muted mb-8">Choose how you want to use LearnVault</p>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Library Mode */}
            <button
              onClick={() => selectMode('library')}
              className="group relative bg-surface-1 border-2 border-border-default rounded-2xl p-8 text-left hover:border-accent hover:shadow-lg transition-all duration-200"
            >
              <div className="absolute top-4 right-4 bg-success/10 text-success text-[10px] font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider">
                Recommended
              </div>

              <div className="w-14 h-14 rounded-xl bg-accent/10 flex items-center justify-center mb-5 group-hover:bg-accent/20 transition-colors">
                <FolderOpen size={26} className="text-accent" />
              </div>

              <h2 className="text-xl font-bold text-text-primary mb-2">Library Mode</h2>
              <p className="text-sm text-text-secondary mb-6 leading-relaxed">
                Simple and easy to use. Perfect for reading and studying HTML courses sent to you.
              </p>

              <ul className="space-y-3 mb-6">
                {[
                  'Drag and drop to import courses',
                  'Easy navigation and reading',
                  'Track your learning progress',
                  'Works completely offline',
                ].map((feature, i) => (
                  <li key={i} className="flex items-center gap-2.5 text-sm text-text-secondary">
                    <div className="w-5 h-5 rounded-full bg-success/10 flex items-center justify-center flex-shrink-0">
                      <Play size={10} className="text-success" />
                    </div>
                    {feature}
                  </li>
                ))}
              </ul>

              <div className="flex items-center gap-2 text-accent font-medium text-sm group-hover:gap-3 transition-all">
                Start Learning <ArrowRight size={16} />
              </div>
            </button>

            {/* Developer Mode */}
            <button
              onClick={() => selectMode('developer')}
              className="group bg-surface-1 border-2 border-border-default rounded-2xl p-8 text-left hover:border-text-muted hover:shadow-lg transition-all duration-200"
            >
              <div className="w-14 h-14 rounded-xl bg-surface-2 flex items-center justify-center mb-5 group-hover:bg-surface-3 transition-colors">
                <Code2 size={26} className="text-text-secondary" />
              </div>

              <h2 className="text-xl font-bold text-text-primary mb-2">Developer Mode</h2>
              <p className="text-sm text-text-secondary mb-6 leading-relaxed">
                Full-featured with advanced tools. For creating, editing, and managing course content.
              </p>

              <ul className="space-y-3 mb-6">
                {[
                  'Built-in HTML code editor',
                  'Advanced course organization',
                  'Data export and backup tools',
                  'Detailed analytics and stats',
                ].map((feature, i) => (
                  <li key={i} className="flex items-center gap-2.5 text-sm text-text-secondary">
                    <div className="w-5 h-5 rounded-full bg-surface-2 flex items-center justify-center flex-shrink-0">
                      <Code2 size={10} className="text-text-muted" />
                    </div>
                    {feature}
                  </li>
                ))}
              </ul>

              <div className="flex items-center gap-2 text-text-secondary font-medium text-sm group-hover:gap-3 transition-all">
                Open Advanced Mode <ArrowRight size={16} />
              </div>
            </button>
          </div>

          {/* Info */}
          <div className="mt-10 flex items-center justify-center gap-2 text-xs text-text-muted">
            <Shield size={14} />
            <span>All data stays on your device. No account required.</span>
          </div>
        </div>
      </main>
    </div>
  );
}
