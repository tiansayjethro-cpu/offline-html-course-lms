import { useEffect } from 'react';
import { StoreProvider, useStore } from './lib/store';
import LandingPage from './components/LandingPage';
import Sidebar from './components/Sidebar';
import MobileNav from './components/MobileNav';
import LibraryView from './components/Library';
import CourseViewer from './components/CourseViewer';
import EditorView from './components/Editor';
import SettingsView from './components/SettingsView';
import DataView from './components/DataView';
import ProgressView from './components/ProgressView';
import SimpleLibrary from './components/SimpleLibrary';
import SimpleCourseViewer from './components/SimpleCourseViewer';
import Toasts from './components/Toasts';
import { Loader2 } from 'lucide-react';

function AppContent() {
  const { state, dispatch } = useStore();

  // Check for saved mode preference
  useEffect(() => {
    const savedMode = localStorage.getItem('learnvault-mode');
    if (savedMode === 'library' || savedMode === 'developer') {
      dispatch({ type: 'SET_APP_MODE', mode: savedMode });
    }
  }, [dispatch]);

  // Loading state
  if (state.loading) {
    return (
      <div className="h-full flex items-center justify-center bg-surface-0">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={24} className="text-accent animate-spin" />
          <span className="text-sm text-text-muted">Loading LearnVault...</span>
        </div>
      </div>
    );
  }

  // Mode selection landing page
  if (state.appMode === 'none') {
    return (
      <>
        <LandingPage />
        <Toasts />
      </>
    );
  }

  // Library Mode (simplified)
  if (state.appMode === 'library') {
    if (state.currentView === 'course') {
      return (
        <>
          <SimpleCourseViewer />
          <Toasts />
        </>
      );
    }
    return (
      <>
        <SimpleLibrary />
        <Toasts />
      </>
    );
  }

  // Developer Mode (full features)
  const renderView = () => {
    switch (state.currentView) {
      case 'library':
        return <LibraryView />;
      case 'course':
        return <CourseViewer />;
      case 'editor':
        return <EditorView />;
      case 'settings':
        return <SettingsView />;
      case 'data':
        return <DataView />;
      case 'progress':
        return <ProgressView />;
      default:
        return <LibraryView />;
    }
  };

  const isCourseView = state.currentView === 'course';

  return (
    <div className="h-full flex flex-col md:flex-row bg-surface-0">
      {/* Desktop sidebar - hidden on mobile and course view */}
      {!isCourseView && (
        <div className="hidden md:flex">
          <Sidebar />
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden pb-14 md:pb-0">
        {renderView()}
      </div>

      {/* Mobile bottom nav */}
      <MobileNav />

      {/* Toasts */}
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppContent />
    </StoreProvider>
  );
}
