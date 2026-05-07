import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import {
  Upload, BookOpen, Play, Search, X, MoreVertical, Trash2,
  Clock, CheckCircle2, ChevronRight, Settings, ChevronDown,
  FileUp, FolderUp, HelpCircle, FileText, Download, ArrowUpDown,
  SlidersHorizontal, Star, Pin, Archive, Edit3, User, Palette
} from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';
import { importFromZip, importFromHTML, importFromFolder, createCourseFromHTML } from '../lib/courseImporter';
import type { Course } from '../lib/db';

type SortOption = 'lastOpened' | 'importDate' | 'title' | 'author' | 'progress' | 'rating';

interface LibrarySettings {
  libraryName: string;
  ownerName: string;
  accentColor: string;
  showWelcomeMessage: boolean;
  welcomeMessage: string;
}

const DEFAULT_LIBRARY_SETTINGS: LibrarySettings = {
  libraryName: 'My Library',
  ownerName: '',
  accentColor: '#364fc7',
  showWelcomeMessage: true,
  welcomeMessage: 'Welcome back! Ready to learn something new?',
};

const ACCENT_COLORS = [
  '#364fc7', '#1864ab', '#0b7285', '#2b8a3e',
  '#5c940d', '#e67700', '#c92a2a', '#862e9c',
  '#5f3dc4', '#495057',
];

function formatDate(ts: number): string {
  const now = Date.now();
  const diff = now - ts;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} hours ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} days ago`;
  return new Date(ts).toLocaleDateString();
}

function getLibrarySettings(): LibrarySettings {
  try {
    const stored = localStorage.getItem('learnvault-library-settings');
    if (stored) return { ...DEFAULT_LIBRARY_SETTINGS, ...JSON.parse(stored) };
  } catch { /* ignore */ }
  return DEFAULT_LIBRARY_SETTINGS;
}

function saveLibrarySettings(settings: LibrarySettings) {
  localStorage.setItem('learnvault-library-settings', JSON.stringify(settings));
}

export default function SimpleLibrary() {
  const { state, dispatch, addToast, loadData } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [showHelp, setShowHelp] = useState(() => {
    const hasSeenHelp = localStorage.getItem('learnvault-seen-help');
    return !hasSeenHelp && state.courses.length === 0;
  });
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'personalize' | 'data'>('general');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteContent, setPasteContent] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('lastOpened');
  const [sortAsc, setSortAsc] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filterPinned, setFilterPinned] = useState(false);
  const [filterCompleted, setFilterCompleted] = useState(false);
  const [filterInProgress, setFilterInProgress] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ course: Course; x: number; y: number } | null>(null);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [librarySettings, setLibrarySettings] = useState<LibrarySettings>(getLibrarySettings);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  // Save library settings when changed
  useEffect(() => {
    saveLibrarySettings(librarySettings);
  }, [librarySettings]);

  const closeHelp = () => {
    setShowHelp(false);
    localStorage.setItem('learnvault-seen-help', 'true');
  };

  // Continue learning - courses with progress
  const continueLearning = useMemo(() => {
    return state.courses
      .filter(c => c.progress > 0 && c.progress < 100 && !c.archived)
      .sort((a, b) => b.lastOpened - a.lastOpened)
      .slice(0, 3);
  }, [state.courses]);

  // All courses filtered and sorted
  const filteredCourses = useMemo(() => {
    let courses = state.courses.filter(c => !c.archived);
    
    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      courses = courses.filter(c =>
        c.title.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.tags.some(t => t.toLowerCase().includes(q))
      );
    }

    // Additional filters
    if (filterPinned) courses = courses.filter(c => c.pinned);
    if (filterCompleted) courses = courses.filter(c => c.progress === 100);
    if (filterInProgress) courses = courses.filter(c => c.progress > 0 && c.progress < 100);

    // Sort
    courses.sort((a, b) => {
      // Pinned always first
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

      let cmp = 0;
      switch (sortBy) {
        case 'lastOpened': cmp = a.lastOpened - b.lastOpened; break;
        case 'importDate': cmp = a.importDate - b.importDate; break;
        case 'title': cmp = a.title.localeCompare(b.title); break;
        case 'author': cmp = a.author.localeCompare(b.author); break;
        case 'progress': cmp = a.progress - b.progress; break;
        case 'rating': cmp = a.rating - b.rating; break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return courses;
  }, [state.courses, searchQuery, sortBy, sortAsc, filterPinned, filterCompleted, filterInProgress]);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);

    try {
      for (const file of files) {
        if (file.name.endsWith('.zip')) {
          const course = await importFromZip(file);
          await db.saveCourse(course);
          addToast(`"${course.title}" added to your library`, 'success');
        } else if (file.name.endsWith('.html') || file.name.endsWith('.htm')) {
          const course = await importFromHTML(file);
          await db.saveCourse(course);
          addToast(`"${course.title}" added to your library`, 'success');
        }
      }
      await loadData();
    } catch (err) {
      addToast('Could not import file. Please try again.', 'error');
      console.error(err);
    }
  }, [addToast, loadData]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const file = files[0];
      let course;
      if (file.name.endsWith('.zip')) {
        course = await importFromZip(file);
      } else {
        course = await importFromHTML(file);
      }
      await db.saveCourse(course);
      await loadData();
      addToast(`"${course.title}" added to your library`, 'success');
      setShowImportModal(false);
    } catch {
      addToast('Could not import file. Please try again.', 'error');
    }
    e.target.value = '';
  };

  const handleFolderImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const course = await importFromFolder(files);
      await db.saveCourse(course);
      await loadData();
      addToast(`"${course.title}" added to your library`, 'success');
      setShowImportModal(false);
    } catch {
      addToast('Could not import folder. Please try again.', 'error');
    }
    e.target.value = '';
  };

  const handlePasteImport = async () => {
    if (!pasteContent.trim()) {
      addToast('Please paste some HTML content', 'error');
      return;
    }
    try {
      const course = createCourseFromHTML(pasteContent, pasteTitle || 'Pasted Course');
      await db.saveCourse(course);
      await loadData();
      addToast(`"${course.title}" added to your library`, 'success');
      setPasteContent('');
      setPasteTitle('');
      setShowPasteModal(false);
      setShowImportModal(false);
    } catch {
      addToast('Could not create course from HTML', 'error');
    }
  };

  const openCourse = async (course: Course) => {
    const updated = { ...course, lastOpened: Date.now() };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
    dispatch({ type: 'SET_ACTIVE_COURSE', id: course.id });
    dispatch({ type: 'SET_VIEW', view: 'course' });
  };

  const handleContextAction = async (action: string, course: Course) => {
    setContextMenu(null);
    switch (action) {
      case 'open':
        openCourse(course);
        break;
      case 'pin': {
        const updated = { ...course, pinned: !course.pinned };
        await db.saveCourse(updated);
        dispatch({ type: 'UPDATE_COURSE', course: updated });
        addToast(updated.pinned ? 'Course pinned' : 'Course unpinned', 'info');
        break;
      }
      case 'archive': {
        const updated = { ...course, archived: true };
        await db.saveCourse(updated);
        dispatch({ type: 'UPDATE_COURSE', course: updated });
        addToast('Course archived', 'info');
        break;
      }
      case 'edit':
        setEditingCourse({ ...course });
        break;
      case 'delete':
        if (confirm(`Remove "${course.title}" from your library?`)) {
          await db.deleteCourse(course.id);
          await loadData();
          addToast('Course removed', 'info');
        }
        break;
    }
  };

  const handleEditSave = async () => {
    if (!editingCourse) return;
    await db.saveCourse(editingCourse);
    dispatch({ type: 'UPDATE_COURSE', course: editingCourse });
    setEditingCourse(null);
    addToast('Course updated', 'success');
  };

  const handleRating = async (course: Course, rating: number) => {
    const updated = { ...course, rating: course.rating === rating ? 0 : rating };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
  };

  // Data export/import
  const handleExport = async () => {
    try {
      const data = await db.exportAllData();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `learnvault-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Backup downloaded successfully', 'success');
    } catch {
      addToast('Export failed', 'error');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const result = await db.importAllData(text);
      await loadData();
      addToast(`Restored ${result.courses} courses`, 'success');
    } catch {
      addToast('Could not restore backup. Invalid file.', 'error');
    }
    setImporting(false);
    e.target.value = '';
  };

  const switchToDeveloperMode = () => {
    localStorage.setItem('learnvault-mode', 'developer');
    dispatch({ type: 'SET_APP_MODE', mode: 'developer' });
  };

  const isEmpty = state.courses.filter(c => !c.archived).length === 0;
  const hasActiveFilters = filterPinned || filterCompleted || filterInProgress;
  const totalCourses = state.courses.filter(c => !c.archived).length;
  const completedCourses = state.courses.filter(c => c.progress === 100 && !c.archived).length;

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'lastOpened', label: 'Last Opened' },
    { value: 'importDate', label: 'Date Added' },
    { value: 'title', label: 'Title' },
    { value: 'author', label: 'Author' },
    { value: 'progress', label: 'Progress' },
    { value: 'rating', label: 'Rating' },
  ];

  return (
    <div
      className="min-h-screen bg-surface-0"
      onClick={() => { setContextMenu(null); setShowSortMenu(false); }}
      onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-accent/10 border-4 border-dashed border-accent flex items-center justify-center">
          <div className="bg-surface-0 rounded-2xl p-8 text-center shadow-xl">
            <Upload size={48} className="text-accent mx-auto mb-4" />
            <p className="text-lg font-semibold text-text-primary">Drop your course here</p>
            <p className="text-sm text-text-muted mt-1">HTML or ZIP files</p>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 bg-surface-0 border-b border-border-default">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div 
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: librarySettings.accentColor }}
              >
                <BookOpen size={20} className="text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-text-primary">{librarySettings.libraryName}</h1>
                <p className="text-xs text-text-muted">
                  {totalCourses} {totalCourses === 1 ? 'course' : 'courses'}
                  {completedCourses > 0 && ` · ${completedCourses} completed`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowHelp(true)}
                className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
                title="Help"
              >
                <HelpCircle size={20} />
              </button>
              <button
                onClick={() => { setShowSettings(true); setSettingsTab('general'); }}
                className="p-2 rounded-lg text-text-muted hover:bg-surface-1 transition-colors"
                title="Settings"
              >
                <Settings size={20} />
              </button>
            </div>
          </div>

          {/* Welcome message */}
          {librarySettings.showWelcomeMessage && librarySettings.welcomeMessage && !isEmpty && !searchQuery && (
            <div className="mb-4 p-3 bg-surface-1 rounded-xl">
              <p className="text-sm text-text-secondary">
                {librarySettings.ownerName ? `Hi ${librarySettings.ownerName}! ` : ''}{librarySettings.welcomeMessage}
              </p>
            </div>
          )}

          {/* Search and Controls */}
          {!isEmpty && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search courses..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-all"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Sort button */}
                <div className="relative">
                  <button
                    onClick={e => { e.stopPropagation(); setShowSortMenu(!showSortMenu); }}
                    className="flex items-center gap-1.5 px-3 py-2.5 bg-surface-1 border border-border-default rounded-xl text-text-secondary hover:bg-surface-2 transition-colors"
                  >
                    <ArrowUpDown size={16} />
                    <span className="text-sm hidden sm:inline">Sort</span>
                    <ChevronDown size={14} />
                  </button>
                  {showSortMenu && (
                    <div 
                      className="absolute right-0 top-full mt-1 w-48 bg-surface-0 border border-border-default rounded-xl shadow-lg py-1 z-20 animate-fade-in"
                      onClick={e => e.stopPropagation()}
                    >
                      {sortOptions.map(opt => (
                        <button
                          key={opt.value}
                          onClick={() => {
                            if (sortBy === opt.value) {
                              setSortAsc(!sortAsc);
                            } else {
                              setSortBy(opt.value);
                              setSortAsc(false);
                            }
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                            sortBy === opt.value ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:bg-surface-1'
                          }`}
                        >
                          {opt.label}
                          {sortBy === opt.value && (
                            <span className="text-xs">{sortAsc ? 'A-Z' : 'Z-A'}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filter button */}
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-1.5 px-3 py-2.5 border rounded-xl transition-colors ${
                    hasActiveFilters || showFilters
                      ? 'bg-accent/10 border-accent/30 text-accent'
                      : 'bg-surface-1 border-border-default text-text-secondary hover:bg-surface-2'
                  }`}
                >
                  <SlidersHorizontal size={16} />
                  <span className="text-sm hidden sm:inline">Filter</span>
                  {hasActiveFilters && (
                    <span className="w-2 h-2 rounded-full bg-accent" />
                  )}
                </button>
              </div>

              {/* Filter options */}
              {showFilters && (
                <div className="flex flex-wrap gap-2 animate-fade-in">
                  <button
                    onClick={() => setFilterPinned(!filterPinned)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      filterPinned ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border-default text-text-secondary hover:bg-surface-1'
                    }`}
                  >
                    <Pin size={12} /> Pinned
                  </button>
                  <button
                    onClick={() => setFilterInProgress(!filterInProgress)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      filterInProgress ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border-default text-text-secondary hover:bg-surface-1'
                    }`}
                  >
                    <Play size={12} /> In Progress
                  </button>
                  <button
                    onClick={() => setFilterCompleted(!filterCompleted)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      filterCompleted ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border-default text-text-secondary hover:bg-surface-1'
                    }`}
                  >
                    <CheckCircle2 size={12} /> Completed
                  </button>
                  {hasActiveFilters && (
                    <button
                      onClick={() => { setFilterPinned(false); setFilterCompleted(false); setFilterInProgress(false); }}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs text-text-muted hover:text-text-primary"
                    >
                      <X size={12} /> Clear
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* Empty State */}
        {isEmpty && (
          <div className="py-12">
            <div className="text-center mb-10">
              <div 
                className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6"
                style={{ backgroundColor: `${librarySettings.accentColor}15` }}
              >
                <BookOpen size={36} style={{ color: librarySettings.accentColor }} />
              </div>
              <h2 className="text-xl font-bold text-text-primary mb-2">Your library is empty</h2>
              <p className="text-sm text-text-muted max-w-sm mx-auto">
                Add HTML courses to get started. You can drag and drop files here or use the buttons below.
              </p>
            </div>

            {/* Import Options */}
            <div className="grid sm:grid-cols-3 gap-4 max-w-xl mx-auto">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-3 p-5 bg-surface-1 border-2 border-dashed border-border-default rounded-2xl hover:border-accent hover:bg-accent/5 transition-all group"
              >
                <FileUp size={24} className="text-accent" />
                <div className="text-center">
                  <p className="font-medium text-text-primary text-sm">Import File</p>
                  <p className="text-xs text-text-muted mt-0.5">HTML or ZIP</p>
                </div>
              </button>

              <button
                onClick={() => folderInputRef.current?.click()}
                className="flex flex-col items-center gap-3 p-5 bg-surface-1 border-2 border-dashed border-border-default rounded-2xl hover:border-accent hover:bg-accent/5 transition-all group"
              >
                <FolderUp size={24} className="text-accent" />
                <div className="text-center">
                  <p className="font-medium text-text-primary text-sm">Import Folder</p>
                  <p className="text-xs text-text-muted mt-0.5">Multi-file course</p>
                </div>
              </button>

              <button
                onClick={() => setShowPasteModal(true)}
                className="flex flex-col items-center gap-3 p-5 bg-surface-1 border-2 border-dashed border-border-default rounded-2xl hover:border-accent hover:bg-accent/5 transition-all group"
              >
                <FileText size={24} className="text-accent" />
                <div className="text-center">
                  <p className="font-medium text-text-primary text-sm">Paste HTML</p>
                  <p className="text-xs text-text-muted mt-0.5">From clipboard</p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Continue Learning */}
        {continueLearning.length > 0 && !searchQuery && !hasActiveFilters && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-4 flex items-center gap-2">
              <Play size={14} /> Continue Learning
            </h2>
            <div className="space-y-3">
              {continueLearning.map(course => (
                <button
                  key={course.id}
                  onClick={() => openCourse(course)}
                  className="w-full flex items-center gap-4 p-4 bg-surface-1 border border-border-subtle rounded-xl hover:border-accent hover:shadow-sm transition-all group text-left"
                >
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center text-white text-xl font-bold flex-shrink-0"
                    style={{ backgroundColor: course.coverColor }}
                  >
                    {course.coverInitial}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-text-primary truncate group-hover:text-accent transition-colors">
                      {course.title}
                    </p>
                    <div className="flex items-center gap-3 mt-2">
                      <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-all"
                          style={{ width: `${course.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-accent">{course.progress}%</span>
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-text-muted group-hover:text-accent transition-colors" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* All Courses */}
        {!isEmpty && (
          <section>
            {!searchQuery && !hasActiveFilters && (
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider flex items-center gap-2">
                  <BookOpen size={14} /> All Courses
                </h2>
                <button
                  onClick={() => setShowImportModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/10 rounded-lg transition-colors"
                >
                  <Upload size={14} /> Add Course
                </button>
              </div>
            )}

            {searchQuery && filteredCourses.length === 0 && (
              <div className="text-center py-12">
                <Search size={32} className="text-text-muted mx-auto mb-3" />
                <p className="text-text-muted">No courses found for "{searchQuery}"</p>
              </div>
            )}

            {hasActiveFilters && filteredCourses.length === 0 && (
              <div className="text-center py-12">
                <SlidersHorizontal size={32} className="text-text-muted mx-auto mb-3" />
                <p className="text-text-muted">No courses match your filters</p>
                <button
                  onClick={() => { setFilterPinned(false); setFilterCompleted(false); setFilterInProgress(false); }}
                  className="mt-2 text-sm text-accent hover:underline"
                >
                  Clear filters
                </button>
              </div>
            )}

            <div className="grid gap-3">
              {filteredCourses.map(course => (
                <div
                  key={course.id}
                  className="flex items-center gap-4 p-4 bg-surface-1 border border-border-subtle rounded-xl hover:border-border-default transition-all group"
                >
                  <button
                    onClick={() => openCourse(course)}
                    className="flex items-center gap-4 flex-1 min-w-0 text-left"
                  >
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-white text-lg font-bold flex-shrink-0 relative"
                      style={{ backgroundColor: course.coverColor }}
                    >
                      {course.coverInitial}
                      {course.pinned && (
                        <div className="absolute -top-1 -right-1 w-4 h-4 bg-surface-0 rounded-full flex items-center justify-center">
                          <Pin size={10} className="text-accent" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text-primary truncate group-hover:text-accent transition-colors">
                        {course.title}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                        <span className="flex items-center gap-1">
                          <Clock size={11} /> {formatDate(course.lastOpened)}
                        </span>
                        {course.progress > 0 && (
                          <span className="flex items-center gap-1">
                            {course.progress === 100 ? (
                              <>
                                <CheckCircle2 size={11} className="text-success" /> Completed
                              </>
                            ) : (
                              <>{course.progress}% complete</>
                            )}
                          </span>
                        )}
                      </div>
                      {/* Rating */}
                      <div className="flex items-center gap-0.5 mt-1.5">
                        {[1, 2, 3, 4, 5].map(s => (
                          <button
                            key={s}
                            onClick={e => { e.stopPropagation(); handleRating(course, s); }}
                            className="p-0"
                          >
                            <Star
                              size={12}
                              className={s <= course.rating ? 'text-warning fill-warning' : 'text-text-muted/30'}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); setContextMenu({ course, x: e.clientX, y: e.clientY }); }}
                    className="p-2 rounded-lg text-text-muted hover:bg-surface-2 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <MoreVertical size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-surface-0 border border-border-default rounded-xl shadow-lg py-1.5 w-44 animate-fade-in"
          style={{ top: contextMenu.y, left: Math.min(contextMenu.x, window.innerWidth - 200) }}
          onClick={e => e.stopPropagation()}
        >
          <button
            onClick={() => handleContextAction('open', contextMenu.course)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-text-secondary hover:bg-surface-1 transition-colors"
          >
            <Play size={14} /> Open
          </button>
          <button
            onClick={() => handleContextAction('edit', contextMenu.course)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-text-secondary hover:bg-surface-1 transition-colors"
          >
            <Edit3 size={14} /> Edit Details
          </button>
          <button
            onClick={() => handleContextAction('pin', contextMenu.course)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-text-secondary hover:bg-surface-1 transition-colors"
          >
            <Pin size={14} /> {contextMenu.course.pinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            onClick={() => handleContextAction('archive', contextMenu.course)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-text-secondary hover:bg-surface-1 transition-colors"
          >
            <Archive size={14} /> Archive
          </button>
          <div className="border-t border-border-subtle my-1" />
          <button
            onClick={() => handleContextAction('delete', contextMenu.course)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-danger hover:bg-surface-1 transition-colors"
          >
            <Trash2 size={14} /> Remove
          </button>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setShowImportModal(false)}>
          <div className="bg-surface-0 rounded-2xl p-6 w-full max-w-md shadow-xl animate-fade-in" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary mb-6">Add Course</h3>
            
            <div className="space-y-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center gap-4 p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <FileUp size={20} className="text-accent" />
                </div>
                <div>
                  <p className="font-medium text-text-primary">Import File</p>
                  <p className="text-xs text-text-muted">HTML or ZIP file</p>
                </div>
              </button>

              <button
                onClick={() => folderInputRef.current?.click()}
                className="w-full flex items-center gap-4 p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <FolderUp size={20} className="text-accent" />
                </div>
                <div>
                  <p className="font-medium text-text-primary">Import Folder</p>
                  <p className="text-xs text-text-muted">Course with multiple files</p>
                </div>
              </button>

              <button
                onClick={() => { setShowImportModal(false); setShowPasteModal(true); }}
                className="w-full flex items-center gap-4 p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <FileText size={20} className="text-accent" />
                </div>
                <div>
                  <p className="font-medium text-text-primary">Paste HTML</p>
                  <p className="text-xs text-text-muted">Create from raw HTML code</p>
                </div>
              </button>
            </div>

            <button
              onClick={() => setShowImportModal(false)}
              className="w-full mt-4 py-2.5 text-sm text-text-muted hover:bg-surface-1 rounded-xl transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Paste HTML Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setShowPasteModal(false)}>
          <div className="bg-surface-0 rounded-2xl p-6 w-full max-w-lg shadow-xl animate-fade-in" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary mb-4">Paste HTML Code</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Course Title</label>
                <input
                  type="text"
                  value={pasteTitle}
                  onChange={e => setPasteTitle(e.target.value)}
                  placeholder="My Course"
                  className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">HTML Content</label>
                <textarea
                  value={pasteContent}
                  onChange={e => setPasteContent(e.target.value)}
                  placeholder="Paste your HTML code here..."
                  rows={10}
                  className="w-full px-3 py-2.5 text-sm font-mono bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30 resize-none"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => { setShowPasteModal(false); setPasteContent(''); setPasteTitle(''); }}
                className="flex-1 py-2.5 text-sm text-text-muted hover:bg-surface-1 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handlePasteImport}
                disabled={!pasteContent.trim()}
                className="flex-1 py-2.5 text-sm bg-accent text-white font-medium rounded-xl hover:bg-accent-hover transition-colors disabled:opacity-50"
              >
                Add to Library
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Course Modal */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEditingCourse(null)}>
          <div className="bg-surface-0 rounded-2xl p-6 w-full max-w-md shadow-xl animate-fade-in max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary mb-4">Edit Course</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Title</label>
                <input
                  type="text"
                  value={editingCourse.title}
                  onChange={e => setEditingCourse({ ...editingCourse, title: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Author</label>
                <input
                  type="text"
                  value={editingCourse.author}
                  onChange={e => setEditingCourse({ ...editingCourse, author: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Description</label>
                <textarea
                  value={editingCourse.description}
                  onChange={e => setEditingCourse({ ...editingCourse, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={editingCourse.tags.join(', ')}
                  onChange={e => setEditingCourse({ ...editingCourse, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })}
                  placeholder="html, web development, tutorial"
                  className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setEditingCourse(null)}
                className="flex-1 py-2.5 text-sm text-text-muted hover:bg-surface-1 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSave}
                className="flex-1 py-2.5 text-sm bg-accent text-white font-medium rounded-xl hover:bg-accent-hover transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={closeHelp}>
          <div className="bg-surface-0 rounded-2xl p-6 w-full max-w-md shadow-xl animate-fade-in" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary mb-4">How to Use LearnVault</h3>

            <div className="space-y-4 mb-6">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-accent">1</span>
                </div>
                <div>
                  <p className="font-medium text-text-primary">Add your courses</p>
                  <p className="text-sm text-text-muted">Drag and drop files, import, or paste HTML code</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-accent">2</span>
                </div>
                <div>
                  <p className="font-medium text-text-primary">Organize your library</p>
                  <p className="text-sm text-text-muted">Sort, filter, pin favorites, and rate courses</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-accent">3</span>
                </div>
                <div>
                  <p className="font-medium text-text-primary">Track your progress</p>
                  <p className="text-sm text-text-muted">Mark lessons complete and continue where you left off</p>
                </div>
              </div>
            </div>

            <div className="bg-surface-1 rounded-xl p-4 mb-6">
              <p className="text-xs text-text-muted">
                <strong className="text-text-secondary">Tip:</strong> All your courses are stored locally on your device. Use Settings to backup and restore your data!
              </p>
            </div>

            <button
              onClick={closeHelp}
              className="w-full py-2.5 bg-accent text-white font-medium rounded-xl hover:bg-accent-hover transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setShowSettings(false)}>
          <div className="bg-surface-0 rounded-2xl w-full max-w-md shadow-xl animate-fade-in max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            {/* Settings Header */}
            <div className="px-6 pt-6 pb-4 border-b border-border-default">
              <h3 className="text-lg font-bold text-text-primary">Settings</h3>
              {/* Tabs */}
              <div className="flex gap-1 mt-4 bg-surface-1 rounded-lg p-1">
                {[
                  { id: 'general' as const, label: 'General' },
                  { id: 'personalize' as const, label: 'Personalize' },
                  { id: 'data' as const, label: 'Data' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setSettingsTab(tab.id)}
                    className={`flex-1 py-2 text-sm rounded-md transition-colors ${
                      settingsTab === tab.id
                        ? 'bg-surface-0 text-text-primary font-medium shadow-sm'
                        : 'text-text-muted hover:text-text-secondary'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Settings Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {/* General Tab */}
              {settingsTab === 'general' && (
                <div className="space-y-6">
                  {/* Theme */}
                  <div>
                    <label className="text-sm font-medium text-text-secondary mb-3 block">Theme</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'light' as const, label: 'Light' },
                        { id: 'dark' as const, label: 'Dark' },
                        { id: 'sepia' as const, label: 'Sepia' },
                      ].map(theme => (
                        <button
                          key={theme.id}
                          onClick={async () => {
                            const updated = { ...state.settings, theme: theme.id };
                            dispatch({ type: 'SET_SETTINGS', settings: updated });
                            await db.saveSettings(updated);
                          }}
                          className={`py-2.5 text-sm rounded-xl border-2 transition-all ${
                            state.settings.theme === theme.id
                              ? 'border-accent bg-accent/10 text-accent font-medium'
                              : 'border-border-default text-text-secondary hover:bg-surface-1'
                          }`}
                        >
                          {theme.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mode Switch */}
                  <div className="pt-4 border-t border-border-default space-y-3">
                    <button
                      onClick={switchToDeveloperMode}
                      className="w-full flex items-center justify-between p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
                    >
                      <div>
                        <p className="font-medium text-text-primary">Switch to Developer Mode</p>
                        <p className="text-xs text-text-muted mt-0.5">Access editor and advanced features</p>
                      </div>
                      <ChevronRight size={18} className="text-text-muted" />
                    </button>
                    <button
                      onClick={() => {
                        localStorage.removeItem('learnvault-mode');
                        dispatch({ type: 'SET_APP_MODE', mode: 'none' });
                      }}
                      className="w-full flex items-center justify-between p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
                    >
                      <div>
                        <p className="font-medium text-text-primary">Show Welcome Screen</p>
                        <p className="text-xs text-text-muted mt-0.5">Go back to mode selection</p>
                      </div>
                      <ChevronRight size={18} className="text-text-muted" />
                    </button>
                  </div>
                </div>
              )}

              {/* Personalize Tab */}
              {settingsTab === 'personalize' && (
                <div className="space-y-6">
                  <div>
                    <label className="text-sm font-medium text-text-secondary mb-1.5 block">Library Name</label>
                    <input
                      type="text"
                      value={librarySettings.libraryName}
                      onChange={e => setLibrarySettings({ ...librarySettings, libraryName: e.target.value })}
                      placeholder="My Library"
                      className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-text-secondary mb-1.5 flex items-center gap-2">
                      <User size={14} /> Your Name
                    </label>
                    <input
                      type="text"
                      value={librarySettings.ownerName}
                      onChange={e => setLibrarySettings({ ...librarySettings, ownerName: e.target.value })}
                      placeholder="Enter your name"
                      className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-text-secondary mb-2 flex items-center gap-2">
                      <Palette size={14} /> Accent Color
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_COLORS.map(color => (
                        <button
                          key={color}
                          onClick={() => setLibrarySettings({ ...librarySettings, accentColor: color })}
                          className={`w-8 h-8 rounded-lg transition-transform ${
                            librarySettings.accentColor === color ? 'ring-2 ring-offset-2 ring-accent scale-110' : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-medium text-text-secondary">Welcome Message</label>
                      <button
                        onClick={() => setLibrarySettings({ ...librarySettings, showWelcomeMessage: !librarySettings.showWelcomeMessage })}
                        className={`relative w-10 h-5 rounded-full transition-colors ${
                          librarySettings.showWelcomeMessage ? 'bg-accent' : 'bg-surface-3'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                            librarySettings.showWelcomeMessage ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    {librarySettings.showWelcomeMessage && (
                      <input
                        type="text"
                        value={librarySettings.welcomeMessage}
                        onChange={e => setLibrarySettings({ ...librarySettings, welcomeMessage: e.target.value })}
                        placeholder="Welcome back! Ready to learn?"
                        className="w-full px-3 py-2.5 text-sm bg-surface-1 border border-border-default rounded-xl text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Data Tab */}
              {settingsTab === 'data' && (
                <div className="space-y-4">
                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3 mb-6">
                    <div className="bg-surface-1 rounded-xl p-3">
                      <p className="text-lg font-bold text-text-primary">{state.courses.length}</p>
                      <p className="text-xs text-text-muted">Total Courses</p>
                    </div>
                    <div className="bg-surface-1 rounded-xl p-3">
                      <p className="text-lg font-bold text-text-primary">{completedCourses}</p>
                      <p className="text-xs text-text-muted">Completed</p>
                    </div>
                  </div>

                  {/* Export */}
                  <button
                    onClick={handleExport}
                    className="w-full flex items-center gap-4 p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                      <Download size={20} className="text-accent" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-text-primary">Export Backup</p>
                      <p className="text-xs text-text-muted">Download all your courses and progress</p>
                    </div>
                  </button>

                  {/* Import */}
                  <button
                    onClick={() => backupInputRef.current?.click()}
                    className="w-full flex items-center gap-4 p-4 bg-surface-1 rounded-xl hover:bg-surface-2 transition-colors text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-success/10 flex items-center justify-center">
                      <Upload size={20} className="text-success" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-text-primary">
                        {importing ? 'Importing...' : 'Restore Backup'}
                      </p>
                      <p className="text-xs text-text-muted">Import from a backup file</p>
                    </div>
                  </button>

                  {/* Info */}
                  <div className="bg-surface-1 rounded-xl p-4 mt-4">
                    <p className="text-xs text-text-muted">
                      All your data is stored locally on this device. Export regularly to keep a backup of your learning progress.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Settings Footer */}
            <div className="px-6 py-4 border-t border-border-default">
              <button
                onClick={() => setShowSettings(false)}
                className="w-full py-2.5 text-sm text-text-muted hover:bg-surface-1 rounded-xl transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".html,.htm,.zip"
        onChange={handleFileImport}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        onChange={handleFolderImport}
        className="hidden"
        // @ts-expect-error webkitdirectory
        webkitdirectory=""
        directory=""
        multiple
      />
      <input
        ref={backupInputRef}
        type="file"
        accept=".json"
        onChange={handleImportBackup}
        className="hidden"
      />
    </div>
  );
}
