import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft, Maximize2, Minimize2, ChevronLeft, ChevronRight,
  List, Bookmark, MessageSquare, ZoomIn, ZoomOut,
  Clock, CheckCircle2, Play, Pause,
  Edit3, X, FileText
} from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';
import { buildSandboxHTML, getSandboxPermissions } from '../lib/sandboxUtils';
import type { CourseNote, CourseBookmark } from '../lib/db';
import { v4 as uuidv4 } from 'uuid';

export default function CourseViewer() {
  const { state, dispatch, addToast } = useStore();
  const course = useMemo(() => state.courses.find(c => c.id === state.activeCourseId), [state.courses, state.activeCourseId]);

  const [currentFile, setCurrentFile] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'files' | 'bookmarks' | 'notes'>('files');
  const [zoom, setZoom] = useState(100);
  const [noteText, setNoteText] = useState('');
  const [bookmarkTitle, setBookmarkTitle] = useState('');
  const [showAddBookmark, setShowAddBookmark] = useState(false);
  const [focusTimerActive, setFocusTimerActive] = useState(false);
  const [focusTimeLeft, setFocusTimeLeft] = useState(0);
  const [sessionStart, setSessionStart] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const focusMode = state.focusMode;
  const htmlFiles = useMemo(() => {
    if (!course) return [];
    return Object.keys(course.files).filter(f => f.endsWith('.html') || f.endsWith('.htm'));
  }, [course]);

  const currentIndex = htmlFiles.indexOf(currentFile);

  useEffect(() => {
    if (course) {
      setCurrentFile(course.readingPosition || course.entryFile);
      setSessionStart(Date.now());
    }
  }, [course]);

  // Save reading position and track time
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

  // Focus timer
  useEffect(() => {
    if (!focusTimerActive || focusTimeLeft <= 0) return;
    const interval = setInterval(() => {
      setFocusTimeLeft(prev => {
        if (prev <= 1) {
          setFocusTimerActive(false);
          addToast('Focus session complete', 'success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [focusTimerActive, focusTimeLeft, addToast]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (focusMode) dispatch({ type: 'SET_FOCUS_MODE', enabled: false });
        else goBack();
      }
      if (e.key === 'ArrowRight' && currentIndex < htmlFiles.length - 1) {
        navigateFile(htmlFiles[currentIndex + 1]);
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        navigateFile(htmlFiles[currentIndex - 1]);
      }
      if (e.key === 'f' && e.ctrlKey) {
        e.preventDefault();
        dispatch({ type: 'SET_FOCUS_MODE', enabled: !focusMode });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [focusMode, currentIndex, htmlFiles]);

  const goBack = useCallback(() => {
    dispatch({ type: 'SET_VIEW', view: 'library' });
    dispatch({ type: 'SET_ACTIVE_COURSE', id: null });
    dispatch({ type: 'SET_FOCUS_MODE', enabled: false });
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
  }, [course, currentFile, htmlFiles, dispatch]);

  const addNote = useCallback(async () => {
    if (!course || !noteText.trim()) return;
    const note: CourseNote = {
      id: uuidv4(),
      lessonId: currentFile,
      content: noteText.trim(),
      timestamp: Date.now(),
    };
    const updated = { ...course, notes: [...course.notes, note] };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
    setNoteText('');
    addToast('Note added', 'success');
  }, [course, noteText, currentFile, dispatch, addToast]);

  const addBookmark = useCallback(async () => {
    if (!course) return;
    const bm: CourseBookmark = {
      id: uuidv4(),
      lessonId: currentFile,
      title: bookmarkTitle.trim() || currentFile,
      position: '',
      timestamp: Date.now(),
    };
    const updated = { ...course, bookmarks: [...course.bookmarks, bm] };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
    setBookmarkTitle('');
    setShowAddBookmark(false);
    addToast('Bookmark added', 'success');
  }, [course, bookmarkTitle, currentFile, dispatch, addToast]);

  const deleteNote = useCallback(async (noteId: string) => {
    if (!course) return;
    const updated = { ...course, notes: course.notes.filter(n => n.id !== noteId) };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
  }, [course, dispatch]);

  const deleteBookmark = useCallback(async (bmId: string) => {
    if (!course) return;
    const updated = { ...course, bookmarks: course.bookmarks.filter(b => b.id !== bmId) };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
  }, [course, dispatch]);

  const startFocusTimer = useCallback(() => {
    setFocusTimeLeft(state.settings.focusSessionDuration * 60);
    setFocusTimerActive(true);
    dispatch({ type: 'SET_FOCUS_MODE', enabled: true });
  }, [state.settings.focusSessionDuration, dispatch]);

  const formatTimer = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  if (!course) return null;

  const sandboxHTML = buildSandboxHTML(course, currentFile);
  const isCompleted = course.completedLessons.includes(currentFile);

  return (
    <div className="flex-1 flex flex-col bg-surface-0 overflow-hidden">
      {/* Top bar */}
      {!focusMode && (
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border-default bg-surface-1 flex-shrink-0">
          <button onClick={goBack} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors">
            <ArrowLeft size={18} />
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-text-primary truncate">{course.title}</h2>
            <p className="text-[11px] text-text-muted truncate">{currentFile}</p>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Progress */}
            <div className="hidden sm:flex items-center gap-2 mr-2">
              <div className="w-20 h-1.5 bg-surface-3 rounded-full overflow-hidden">
                <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${course.progress}%` }} />
              </div>
              <span className="text-[10px] text-text-muted">{course.progress}%</span>
            </div>

            {/* Mark complete */}
            <button
              onClick={markComplete}
              className={`p-1.5 rounded-lg transition-colors ${isCompleted ? 'text-success bg-success/10' : 'text-text-muted hover:bg-surface-2'}`}
              title={isCompleted ? 'Mark incomplete' : 'Mark complete'}
            >
              <CheckCircle2 size={16} />
            </button>

            {/* Zoom */}
            <button onClick={() => setZoom(z => Math.max(50, z - 10))} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 transition-colors">
              <ZoomOut size={16} />
            </button>
            <span className="text-[10px] text-text-muted w-8 text-center">{zoom}%</span>
            <button onClick={() => setZoom(z => Math.min(200, z + 10))} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 transition-colors">
              <ZoomIn size={16} />
            </button>

            <div className="w-px h-5 bg-border-default mx-1" />

            {/* Focus timer */}
            {focusTimerActive ? (
              <div className="flex items-center gap-1.5 px-2 py-1 bg-accent-subtle rounded-lg">
                <Clock size={12} className="text-accent" />
                <span className="text-xs font-mono text-accent">{formatTimer(focusTimeLeft)}</span>
                <button onClick={() => setFocusTimerActive(false)} className="text-accent hover:text-accent-hover">
                  <Pause size={12} />
                </button>
              </div>
            ) : (
              <button onClick={startFocusTimer} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 transition-colors" title="Start focus session">
                <Play size={16} />
              </button>
            )}

            {/* Sidebar */}
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className={`p-1.5 rounded-lg transition-colors ${sidebarOpen ? 'bg-surface-2 text-text-primary' : 'text-text-muted hover:bg-surface-2'}`}>
              <List size={16} />
            </button>

            {/* Focus Mode */}
            <button
              onClick={() => dispatch({ type: 'SET_FOCUS_MODE', enabled: true })}
              className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 transition-colors"
              title="Focus Mode (Ctrl+F)"
            >
              <Maximize2 size={16} />
            </button>

            {/* Edit in Editor */}
            <button
              onClick={() => {
                dispatch({ type: 'SET_EDITOR_CODE', code: course.files[currentFile] || '' });
                dispatch({ type: 'SET_VIEW', view: 'editor' });
              }}
              className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 transition-colors"
              title="Edit in Editor"
            >
              <Edit3 size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Focus mode minimal bar */}
      {focusMode && (
        <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 py-2 bg-surface-0/80 backdrop-blur-sm opacity-0 hover:opacity-100 transition-opacity">
          <span className="text-xs text-text-muted">{course.title} — {currentFile}</span>
          <div className="flex items-center gap-2">
            {focusTimerActive && (
              <span className="text-xs font-mono text-accent">{formatTimer(focusTimeLeft)}</span>
            )}
            <button onClick={() => dispatch({ type: 'SET_FOCUS_MODE', enabled: false })} className="p-1 rounded text-text-muted hover:text-text-primary">
              <Minimize2 size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          <iframe
            ref={iframeRef}
            srcDoc={sandboxHTML}
            sandbox={getSandboxPermissions()}
            className="flex-1 w-full border-0 bg-white"
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left', width: `${10000 / zoom}%`, height: `${10000 / zoom}%` }}
            title="Course Content"
          />

          {/* Navigation buttons */}
          {htmlFiles.length > 1 && (
            <div className="flex items-center justify-between px-4 py-2 border-t border-border-default bg-surface-1 flex-shrink-0">
              <button
                onClick={() => currentIndex > 0 && navigateFile(htmlFiles[currentIndex - 1])}
                disabled={currentIndex <= 0}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-text-secondary hover:bg-surface-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <span className="text-[11px] text-text-muted">
                {currentIndex + 1} / {htmlFiles.length}
              </span>
              <button
                onClick={() => currentIndex < htmlFiles.length - 1 && navigateFile(htmlFiles[currentIndex + 1])}
                disabled={currentIndex >= htmlFiles.length - 1}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-text-secondary hover:bg-surface-2 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>

        {/* Sidebar */}
        {sidebarOpen && !focusMode && (
          <div className="w-72 border-l border-border-default bg-surface-1 flex flex-col overflow-hidden flex-shrink-0 animate-slide-in">
            {/* Tabs */}
            <div className="flex border-b border-border-subtle">
              {[
                { id: 'files' as const, icon: FileText, label: 'Files' },
                { id: 'bookmarks' as const, icon: Bookmark, label: 'Bookmarks' },
                { id: 'notes' as const, icon: MessageSquare, label: 'Notes' },
              ].map(tab => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSidebarTab(tab.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs transition-colors ${
                      sidebarTab === tab.id ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    <Icon size={13} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {/* Files */}
              {sidebarTab === 'files' && (
                <div className="space-y-0.5">
                  {htmlFiles.map((file, i) => {
                    const isActive = file === currentFile;
                    const isComplete = course.completedLessons.includes(file);
                    return (
                      <button
                        key={file}
                        onClick={() => navigateFile(file)}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors text-left ${
                          isActive ? 'bg-accent-subtle text-accent' : 'text-text-secondary hover:bg-surface-2'
                        }`}
                      >
                        {isComplete ? (
                          <CheckCircle2 size={13} className="text-success flex-shrink-0" />
                        ) : (
                          <span className="w-[13px] h-[13px] rounded-full border border-border-default flex-shrink-0 text-[9px] flex items-center justify-center text-text-muted">{i + 1}</span>
                        )}
                        <span className="truncate">{file.split('/').pop()}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bookmarks */}
              {sidebarTab === 'bookmarks' && (
                <div>
                  {showAddBookmark ? (
                    <div className="mb-3 p-2 bg-surface-2 rounded-lg">
                      <input
                        type="text"
                        value={bookmarkTitle}
                        onChange={e => setBookmarkTitle(e.target.value)}
                        placeholder="Bookmark title"
                        className="w-full px-2 py-1.5 text-xs bg-surface-0 border border-border-default rounded text-text-primary placeholder:text-text-muted focus:outline-none mb-2"
                        autoFocus
                        onKeyDown={e => e.key === 'Enter' && addBookmark()}
                      />
                      <div className="flex gap-1">
                        <button onClick={addBookmark} className="px-2 py-1 text-[10px] bg-accent text-white rounded hover:bg-accent-hover">Add</button>
                        <button onClick={() => setShowAddBookmark(false)} className="px-2 py-1 text-[10px] text-text-muted hover:bg-surface-3 rounded">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => setShowAddBookmark(true)} className="w-full flex items-center gap-2 px-2 py-2 mb-2 text-xs text-accent hover:bg-accent-subtle rounded-lg transition-colors">
                      <Bookmark size={13} /> Add Bookmark
                    </button>
                  )}
                  <div className="space-y-1">
                    {course.bookmarks.map(bm => (
                      <div key={bm.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-surface-2 group">
                        <button
                          onClick={() => navigateFile(bm.lessonId)}
                          className="flex-1 text-left text-xs text-text-secondary truncate"
                        >
                          {bm.title}
                        </button>
                        <button onClick={() => deleteBookmark(bm.id)} className="text-text-muted opacity-0 group-hover:opacity-100 hover:text-danger">
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {course.bookmarks.length === 0 && (
                      <p className="text-[11px] text-text-muted text-center py-4">No bookmarks yet</p>
                    )}
                  </div>
                </div>
              )}

              {/* Notes */}
              {sidebarTab === 'notes' && (
                <div>
                  <div className="mb-3">
                    <textarea
                      value={noteText}
                      onChange={e => setNoteText(e.target.value)}
                      placeholder="Write a note..."
                      rows={3}
                      className="w-full px-2.5 py-2 text-xs bg-surface-0 border border-border-default rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-accent/30 resize-none mb-1.5"
                    />
                    <button
                      onClick={addNote}
                      disabled={!noteText.trim()}
                      className="px-3 py-1 text-[10px] bg-accent text-white rounded-md hover:bg-accent-hover disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      Add Note
                    </button>
                  </div>
                  <div className="space-y-2">
                    {course.notes.filter(n => n.lessonId === currentFile).map(note => (
                      <div key={note.id} className="p-2.5 bg-surface-2 rounded-lg group relative">
                        <p className="text-xs text-text-primary whitespace-pre-wrap">{note.content}</p>
                        <p className="text-[10px] text-text-muted mt-1.5">{new Date(note.timestamp).toLocaleString()}</p>
                        <button
                          onClick={() => deleteNote(note.id)}
                          className="absolute top-1.5 right-1.5 text-text-muted opacity-0 group-hover:opacity-100 hover:text-danger"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                    {course.notes.filter(n => n.lessonId === currentFile).length === 0 && (
                      <p className="text-[11px] text-text-muted text-center py-4">No notes for this file</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
