import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft, ChevronLeft, ChevronRight, List, CheckCircle2,
  ZoomIn, ZoomOut, Maximize2, Minimize2, X
} from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';
import { buildSandboxHTML, getSandboxPermissions } from '../lib/sandboxUtils';
import { v4 as uuidv4 } from 'uuid';

export default function SimpleCourseViewer() {
  const { state, dispatch, addToast } = useStore();
  const course = useMemo(() => state.courses.find(c => c.id === state.activeCourseId), [state.courses, state.activeCourseId]);

  const [currentFile, setCurrentFile] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);
  const [sessionStart] = useState(Date.now());
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const htmlFiles = useMemo(() => {
    if (!course) return [];
    return Object.keys(course.files).filter(f => f.endsWith('.html') || f.endsWith('.htm'));
  }, [course]);

  const currentIndex = htmlFiles.indexOf(currentFile);

  useEffect(() => {
    if (course) {
      setCurrentFile(course.readingPosition || course.entryFile);
    }
  }, [course]);

  // Save reading position
  useEffect(() => {
    if (!course || !currentFile) return;
    const savePosition = async () => {
      const updated = { ...course, readingPosition: currentFile };
      await db.saveCourse(updated);
      dispatch({ type: 'UPDATE_COURSE', course: updated });
    };
    savePosition();
  }, [currentFile]);

  // Track reading time on unmount
  useEffect(() => {
    return () => {
      if (course && sessionStart > 0) {
        const duration = Math.floor((Date.now() - sessionStart) / 1000);
        if (duration > 5) {
          const updated = { ...course, totalReadingTime: course.totalReadingTime + duration };
          db.saveCourse(updated);
          db.saveLearningSession({
            id: uuidv4(),
            courseId: course.id,
            startTime: sessionStart,
            endTime: Date.now(),
            duration,
          });
        }
      }
    };
  }, [course, sessionStart]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreen) setFullscreen(false);
        else goBack();
      }
      if (e.key === 'ArrowRight' && currentIndex < htmlFiles.length - 1) {
        navigateFile(htmlFiles[currentIndex + 1]);
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        navigateFile(htmlFiles[currentIndex - 1]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fullscreen, currentIndex, htmlFiles]);

  const goBack = useCallback(() => {
    dispatch({ type: 'SET_VIEW', view: 'library' });
    dispatch({ type: 'SET_ACTIVE_COURSE', id: null });
  }, [dispatch]);

  const navigateFile = useCallback((file: string) => {
    setCurrentFile(file);
  }, []);

  const markComplete = useCallback(async () => {
    if (!course) return;
    const completed = course.completedLessons.includes(currentFile)
      ? course.completedLessons.filter(f => f !== currentFile)
      : [...course.completedLessons, currentFile];
    const progress = htmlFiles.length > 0 ? Math.round((completed.length / htmlFiles.length) * 100) : 0;
    const updated = { ...course, completedLessons: completed, progress };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
    
    if (!course.completedLessons.includes(currentFile)) {
      addToast('Lesson marked as complete', 'success');
    }
  }, [course, currentFile, htmlFiles, dispatch, addToast]);

  if (!course) return null;

  const sandboxHTML = buildSandboxHTML(course, currentFile);
  const isCompleted = course.completedLessons.includes(currentFile);

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-white flex flex-col">
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2 opacity-0 hover:opacity-100 transition-opacity">
          <button
            onClick={() => setFullscreen(false)}
            className="p-2 rounded-lg bg-black/10 text-gray-700 hover:bg-black/20 transition-colors"
          >
            <Minimize2 size={18} />
          </button>
        </div>
        <iframe
          srcDoc={sandboxHTML}
          sandbox={getSandboxPermissions()}
          className="flex-1 w-full border-0"
          title="Course Content"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-0 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-surface-0 border-b border-border-default">
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            onClick={goBack}
            className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="flex-1 min-w-0">
            <h1 className="font-semibold text-text-primary truncate">{course.title}</h1>
            {htmlFiles.length > 1 && (
              <p className="text-xs text-text-muted">
                Lesson {currentIndex + 1} of {htmlFiles.length}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Progress indicator */}
            <div className="hidden sm:flex items-center gap-2 mr-3">
              <div className="w-20 h-2 bg-surface-2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${course.progress}%` }}
                />
              </div>
              <span className="text-xs text-text-muted">{course.progress}%</span>
            </div>

            {/* Mark complete */}
            <button
              onClick={markComplete}
              className={`p-2 rounded-lg transition-colors ${
                isCompleted
                  ? 'text-success bg-success/10'
                  : 'text-text-muted hover:bg-surface-1'
              }`}
              title={isCompleted ? 'Completed' : 'Mark as complete'}
            >
              <CheckCircle2 size={20} />
            </button>

            {/* Zoom */}
            <button
              onClick={() => setZoom(z => Math.max(50, z - 10))}
              className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
            >
              <ZoomOut size={18} />
            </button>
            <span className="text-xs text-text-muted w-10 text-center">{zoom}%</span>
            <button
              onClick={() => setZoom(z => Math.min(200, z + 10))}
              className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
            >
              <ZoomIn size={18} />
            </button>

            {/* Fullscreen */}
            <button
              onClick={() => setFullscreen(true)}
              className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
            >
              <Maximize2 size={18} />
            </button>

            {/* Lessons sidebar toggle */}
            {htmlFiles.length > 1 && (
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className={`p-2 rounded-lg transition-colors ${
                  sidebarOpen ? 'bg-surface-2 text-text-primary' : 'text-text-muted hover:bg-surface-1'
                }`}
              >
                <List size={18} />
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <iframe
            ref={iframeRef}
            srcDoc={sandboxHTML}
            sandbox={getSandboxPermissions()}
            className="flex-1 w-full border-0 bg-white"
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top left',
              width: `${10000 / zoom}%`,
              height: `${10000 / zoom}%`,
            }}
            title="Course Content"
          />

          {/* Navigation */}
          {htmlFiles.length > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border-default bg-surface-1">
              <button
                onClick={() => currentIndex > 0 && navigateFile(htmlFiles[currentIndex - 1])}
                disabled={currentIndex <= 0}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed bg-surface-2 text-text-secondary hover:bg-surface-3"
              >
                <ChevronLeft size={16} /> Previous
              </button>

              <div className="flex items-center gap-1">
                {htmlFiles.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => navigateFile(htmlFiles[i])}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      i === currentIndex ? 'bg-accent' : 'bg-surface-3 hover:bg-surface-3'
                    }`}
                  />
                ))}
              </div>

              <button
                onClick={() => currentIndex < htmlFiles.length - 1 && navigateFile(htmlFiles[currentIndex + 1])}
                disabled={currentIndex >= htmlFiles.length - 1}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed bg-accent text-white hover:bg-accent-hover"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>

        {/* Lessons Sidebar */}
        {sidebarOpen && htmlFiles.length > 1 && (
          <div className="w-72 border-l border-border-default bg-surface-1 flex flex-col overflow-hidden animate-slide-in">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
              <h3 className="font-semibold text-sm text-text-primary">Lessons</h3>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1 rounded text-text-muted hover:text-text-primary"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {htmlFiles.map((file, i) => {
                const isActive = file === currentFile;
                const isComplete = course.completedLessons.includes(file);
                const fileName = file.split('/').pop()?.replace(/\.(html|htm)$/, '') || `Lesson ${i + 1}`;
                return (
                  <button
                    key={file}
                    onClick={() => navigateFile(file)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                      isActive
                        ? 'bg-accent text-white'
                        : 'text-text-secondary hover:bg-surface-2'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-medium ${
                        isComplete
                          ? isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-success/10 text-success'
                          : isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-2 text-text-muted'
                      }`}
                    >
                      {isComplete ? <CheckCircle2 size={14} /> : i + 1}
                    </div>
                    <span className="truncate text-sm">{fileName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
