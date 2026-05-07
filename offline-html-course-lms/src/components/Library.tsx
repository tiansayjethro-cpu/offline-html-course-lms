import { useState, useMemo, useRef } from 'react';
import {
  Search, SlidersHorizontal, ArrowUpDown, Grid3X3, List,
  Pin, Archive, MoreVertical, Trash2, Edit3, Star, Eye, EyeOff,
  Tag, BookOpen, TrendingUp, FileUp, FolderUp, FileText,
  ChevronDown, X, FolderPlus
} from 'lucide-react';
import { useStore, type SortKey } from '../lib/store';
import * as db from '../lib/db';
import { importFromZip, importFromHTML, importFromFolder } from '../lib/courseImporter';
import { v4 as uuidv4 } from 'uuid';
import type { Course } from '../lib/db';

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function _formatDuration(seconds: number): string {
  if (seconds < 60) return '< 1 min';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min';
  return Math.floor(seconds / 3600) + 'h ' + Math.floor((seconds % 3600) / 60) + 'm';
}
void _formatDuration;

function fuzzyMatch(text: string, query: string): boolean {
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

export default function LibraryView() {
  const { state, dispatch, addToast, loadData } = useStore();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ courseId: string; x: number; y: number } | null>(null);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: 'lastOpened', label: 'Last Opened' },
    { key: 'title', label: 'Name' },
    { key: 'author', label: 'Author' },
    { key: 'importDate', label: 'Import Date' },
    { key: 'progress', label: 'Progress' },
    { key: 'rating', label: 'Rating' },
    { key: 'priority', label: 'Priority' },
    { key: 'totalSize', label: 'File Size' },
    { key: 'lessonCount', label: 'Lessons' },
    { key: 'totalReadingTime', label: 'Reading Time' },
    { key: 'subject', label: 'Subject' },
  ];

  const filteredCourses = useMemo(() => {
    let courses = [...state.courses];

    // Filter archived/hidden
    if (!state.showArchived) courses = courses.filter(c => !c.archived);
    if (!state.showHidden) courses = courses.filter(c => !c.hidden);
    if (state.showPinnedOnly) courses = courses.filter(c => c.pinned);

    // Filter by collection
    if (state.filterCollection) {
      courses = courses.filter(c => c.collection === state.filterCollection);
    }

    // Filter by tags
    if (state.filterTags.length > 0) {
      courses = courses.filter(c => state.filterTags.some(t => c.tags.includes(t)));
    }

    // Search
    if (state.searchQuery) {
      courses = courses.filter(c =>
        fuzzyMatch(c.title, state.searchQuery) ||
        fuzzyMatch(c.author, state.searchQuery) ||
        fuzzyMatch(c.subject, state.searchQuery) ||
        fuzzyMatch(c.description, state.searchQuery) ||
        c.tags.some(t => fuzzyMatch(t, state.searchQuery))
      );
    }

    // Sort
    courses.sort((a, b) => {
      // Pinned first
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

      const dir = state.sortDir === 'asc' ? 1 : -1;
      const key = state.sortKey;
      const va = a[key];
      const vb = b[key];
      if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * dir;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return 0;
    });

    return courses;
  }, [state.courses, state.searchQuery, state.sortKey, state.sortDir, state.showArchived, state.showHidden, state.showPinnedOnly, state.filterCollection, state.filterTags]);

  const continueLearning = useMemo(() => {
    return state.courses
      .filter(c => c.progress > 0 && c.progress < 100 && !c.archived)
      .sort((a, b) => b.lastOpened - a.lastOpened)
      .slice(0, 4);
  }, [state.courses]);

  const openCourse = async (course: Course) => {
    const updated = { ...course, lastOpened: Date.now() };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
    dispatch({ type: 'SET_ACTIVE_COURSE', id: course.id });
    dispatch({ type: 'SET_VIEW', view: 'course' });
  };

  const handleContextAction = async (action: string, courseId: string) => {
    const course = state.courses.find(c => c.id === courseId);
    if (!course) return;
    setContextMenu(null);

    switch (action) {
      case 'pin': {
        const updated = { ...course, pinned: !course.pinned };
        await db.saveCourse(updated);
        dispatch({ type: 'UPDATE_COURSE', course: updated });
        addToast(updated.pinned ? 'Course pinned' : 'Course unpinned', 'info');
        break;
      }
      case 'archive': {
        const updated = { ...course, archived: !course.archived };
        await db.saveCourse(updated);
        dispatch({ type: 'UPDATE_COURSE', course: updated });
        addToast(updated.archived ? 'Course archived' : 'Course restored', 'info');
        break;
      }
      case 'hide': {
        const updated = { ...course, hidden: !course.hidden };
        await db.saveCourse(updated);
        dispatch({ type: 'UPDATE_COURSE', course: updated });
        addToast(updated.hidden ? 'Course hidden' : 'Course visible', 'info');
        break;
      }
      case 'delete': {
        if (confirm(`Delete "${course.title}"? This cannot be undone.`)) {
          await db.deleteCourse(courseId);
          await loadData();
          addToast('Course deleted', 'info');
        }
        break;
      }
      case 'edit': {
        setEditingCourse({ ...course });
        break;
      }
    }
  };

  const handleEditSave = async () => {
    if (!editingCourse) return;
    await db.saveCourse(editingCourse);
    dispatch({ type: 'UPDATE_COURSE', course: editingCourse });
    setEditingCourse(null);
    addToast('Course updated', 'success');
  };

  const handleRating = async (courseId: string, rating: number) => {
    const course = state.courses.find(c => c.id === courseId);
    if (!course) return;
    const updated = { ...course, rating };
    await db.saveCourse(updated);
    dispatch({ type: 'UPDATE_COURSE', course: updated });
  };

  const createCollection = async () => {
    if (!newCollectionName.trim()) return;
    const col: db.Collection = {
      id: uuidv4(),
      name: newCollectionName.trim(),
      parentId: null,
      order: state.collections.length,
      hidden: false,
      createdAt: Date.now(),
    };
    await db.saveCollection(col);
    await loadData();
    setNewCollectionName('');
    setShowNewCollection(false);
    addToast('Collection created', 'success');
  };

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
      addToast(`"${course.title}" imported`, 'success');
    } catch {
      addToast('Import failed', 'error');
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
      addToast(`"${course.title}" imported`, 'success');
    } catch {
      addToast('Import failed', 'error');
    }
    e.target.value = '';
  };

  const isEmpty = state.courses.length === 0;

  return (
    <div className="flex-1 overflow-y-auto bg-surface-0" onClick={() => setContextMenu(null)}>
      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Library</h1>
          <p className="text-sm text-text-muted mt-1">
            {state.courses.filter(c => !c.archived).length} courses
            {state.searchQuery && ` — ${filteredCourses.length} results`}
          </p>
        </div>

        {/* Search & Controls */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search courses..."
              value={state.searchQuery}
              onChange={e => dispatch({ type: 'SET_SEARCH', query: e.target.value })}
              className="w-full pl-9 pr-8 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-colors"
            />
            {state.searchQuery && (
              <button onClick={() => dispatch({ type: 'SET_SEARCH', query: '' })} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button onClick={() => setShowFilters(!showFilters)} className={`p-2 rounded-lg border transition-colors ${showFilters ? 'border-accent bg-accent-subtle text-accent' : 'border-border-default text-text-muted hover:bg-surface-1'}`}>
              <SlidersHorizontal size={16} />
            </button>

            <div className="relative">
              <select
                value={state.sortKey}
                onChange={e => dispatch({ type: 'SET_SORT', key: e.target.value as SortKey, dir: state.sortDir })}
                className="appearance-none pl-8 pr-6 py-2 text-xs bg-surface-1 border border-border-default rounded-lg text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent/30 cursor-pointer"
              >
                {sortOptions.map(o => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
              <ArrowUpDown size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
              <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            </div>

            <button
              onClick={() => dispatch({ type: 'SET_SORT', key: state.sortKey, dir: state.sortDir === 'asc' ? 'desc' : 'asc' })}
              className="p-2 rounded-lg border border-border-default text-text-muted hover:bg-surface-1 transition-colors text-xs"
              title={state.sortDir === 'asc' ? 'Ascending' : 'Descending'}
            >
              {state.sortDir === 'asc' ? 'A-Z' : 'Z-A'}
            </button>

            <div className="w-px h-6 bg-border-default mx-1" />

            <button onClick={() => setViewMode('grid')} className={`p-2 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-surface-2 text-text-primary' : 'text-text-muted hover:bg-surface-1'}`}>
              <Grid3X3 size={16} />
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-surface-2 text-text-primary' : 'text-text-muted hover:bg-surface-1'}`}>
              <List size={16} />
            </button>
          </div>
        </div>

        {/* Filter Tags */}
        {showFilters && (
          <div className="mb-4 p-4 bg-surface-1 border border-border-default rounded-xl animate-fade-in">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Active Filters</span>
              <div className="flex gap-2">
                <button onClick={() => setShowNewCollection(true)} className="text-xs text-accent hover:text-accent-hover flex items-center gap-1">
                  <FolderPlus size={12} /> New Collection
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {state.filterCollection && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-accent-subtle text-accent text-xs rounded-full">
                  Collection: {state.collections.find(c => c.id === state.filterCollection)?.name}
                  <button onClick={() => dispatch({ type: 'SET_FILTER_COLLECTION', collection: '' })}><X size={12} /></button>
                </span>
              )}
              {state.filterTags.map(tag => (
                <span key={tag} className="inline-flex items-center gap-1 px-2.5 py-1 bg-accent-subtle text-accent text-xs rounded-full">
                  <Tag size={10} /> {tag}
                  <button onClick={() => dispatch({ type: 'SET_FILTER_TAGS', tags: state.filterTags.filter(t => t !== tag) })}><X size={12} /></button>
                </span>
              ))}
              {state.showPinnedOnly && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-accent-subtle text-accent text-xs rounded-full">
                  <Pin size={10} /> Pinned Only
                  <button onClick={() => dispatch({ type: 'TOGGLE_PINNED_ONLY' })}><X size={12} /></button>
                </span>
              )}
              {state.showArchived && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-accent-subtle text-accent text-xs rounded-full">
                  <Archive size={10} /> Showing Archived
                  <button onClick={() => dispatch({ type: 'TOGGLE_ARCHIVED' })}><X size={12} /></button>
                </span>
              )}
              {!state.filterCollection && state.filterTags.length === 0 && !state.showPinnedOnly && !state.showArchived && (
                <span className="text-xs text-text-muted">No active filters</span>
              )}
            </div>
          </div>
        )}

        {/* New Collection Modal */}
        {showNewCollection && (
          <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowNewCollection(false)}>
            <div className="bg-surface-0 border border-border-default rounded-xl p-6 w-full max-w-sm shadow-xl animate-fade-in" onClick={e => e.stopPropagation()}>
              <h3 className="text-sm font-semibold text-text-primary mb-3">New Collection</h3>
              <input
                type="text"
                value={newCollectionName}
                onChange={e => setNewCollectionName(e.target.value)}
                placeholder="Collection name"
                className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/30 mb-3"
                autoFocus
                onKeyDown={e => e.key === 'Enter' && createCollection()}
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowNewCollection(false)} className="px-3 py-1.5 text-xs text-text-secondary hover:bg-surface-1 rounded-lg">Cancel</button>
                <button onClick={createCollection} className="px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent-hover">Create</button>
              </div>
            </div>
          </div>
        )}

        {/* Continue Learning */}
        {continueLearning.length > 0 && !state.searchQuery && (
          <div className="mb-8">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
              <TrendingUp size={14} /> Continue Learning
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {continueLearning.map(course => (
                <button
                  key={course.id}
                  onClick={() => openCourse(course)}
                  className="flex items-center gap-3 p-3 bg-surface-1 border border-border-subtle rounded-xl hover:border-border-default transition-colors text-left group"
                >
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-bold flex-shrink-0" style={{ backgroundColor: course.coverColor }}>
                    {course.coverInitial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text-primary truncate group-hover:text-accent transition-colors">{course.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1 bg-surface-3 rounded-full overflow-hidden">
                        <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${course.progress}%` }} />
                      </div>
                      <span className="text-[10px] text-text-muted flex-shrink-0">{course.progress}%</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {isEmpty && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mb-6">
              <BookOpen size={28} className="text-text-muted" />
            </div>
            <h2 className="text-lg font-semibold text-text-primary mb-2">Your library is empty</h2>
            <p className="text-sm text-text-muted mb-8 max-w-sm">
              Import HTML courses, ZIP packages, or paste raw HTML to get started.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2.5 bg-accent text-white text-sm rounded-lg hover:bg-accent-hover transition-colors"
              >
                <FileUp size={16} /> Import File
              </button>
              <button
                onClick={() => folderInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2.5 bg-surface-1 border border-border-default text-text-secondary text-sm rounded-lg hover:bg-surface-2 transition-colors"
              >
                <FolderUp size={16} /> Import Folder
              </button>
              <button
                onClick={() => dispatch({ type: 'SET_VIEW', view: 'editor' })}
                className="flex items-center gap-2 px-4 py-2.5 bg-surface-1 border border-border-default text-text-secondary text-sm rounded-lg hover:bg-surface-2 transition-colors"
              >
                <FileText size={16} /> Create in Editor
              </button>
            </div>
          </div>
        )}

        {/* Course Grid */}
        {!isEmpty && viewMode === 'grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredCourses.map(course => (
              <div
                key={course.id}
                className="group bg-surface-1 border border-border-subtle rounded-xl overflow-hidden hover:border-border-default hover:shadow-sm transition-all cursor-pointer animate-fade-in"
                onClick={() => openCourse(course)}
              >
                {/* Cover */}
                <div className="h-32 flex items-center justify-center relative" style={{ backgroundColor: course.coverColor }}>
                  <span className="text-4xl font-bold text-white/90">{course.coverInitial}</span>
                  {course.pinned && (
                    <div className="absolute top-2 left-2">
                      <Pin size={14} className="text-white/80" />
                    </div>
                  )}
                  <button
                    onClick={e => { e.stopPropagation(); setContextMenu({ courseId: course.id, x: e.clientX, y: e.clientY }); }}
                    className="absolute top-2 right-2 p-1 rounded-md bg-black/20 text-white/80 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/40"
                  >
                    <MoreVertical size={14} />
                  </button>
                  {/* Progress bar */}
                  {course.progress > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/20">
                      <div className="h-full bg-white/90 transition-all" style={{ width: `${course.progress}%` }} />
                    </div>
                  )}
                </div>
                {/* Info */}
                <div className="p-3.5">
                  <h3 className="text-sm font-semibold text-text-primary truncate group-hover:text-accent transition-colors">{course.title}</h3>
                  <p className="text-xs text-text-muted mt-0.5 truncate">{course.author}</p>
                  <div className="flex items-center justify-between mt-2.5">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map(s => (
                        <button
                          key={s}
                          onClick={e => { e.stopPropagation(); handleRating(course.id, s === course.rating ? 0 : s); }}
                          className="p-0"
                        >
                          <Star size={12} className={s <= course.rating ? 'text-warning fill-warning' : 'text-text-muted/30'} />
                        </button>
                      ))}
                    </div>
                    <span className="text-[10px] text-text-muted">{course.lessonCount} {course.lessonCount === 1 ? 'file' : 'files'}</span>
                  </div>
                  {course.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {course.tags.slice(0, 3).map(tag => (
                        <span key={tag} className="text-[10px] px-1.5 py-0.5 bg-surface-2 text-text-muted rounded">{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Course List */}
        {!isEmpty && viewMode === 'list' && (
          <div className="space-y-1">
            {filteredCourses.map(course => (
              <div
                key={course.id}
                className="group flex items-center gap-4 px-4 py-3 bg-surface-1 border border-border-subtle rounded-xl hover:border-border-default transition-all cursor-pointer animate-fade-in"
                onClick={() => openCourse(course)}
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-bold flex-shrink-0" style={{ backgroundColor: course.coverColor }}>
                  {course.coverInitial}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-medium text-text-primary truncate group-hover:text-accent transition-colors">{course.title}</h3>
                    {course.pinned && <Pin size={12} className="text-text-muted flex-shrink-0" />}
                  </div>
                  <p className="text-xs text-text-muted truncate">{course.author} — {course.subject}</p>
                </div>
                <div className="hidden sm:flex items-center gap-4 flex-shrink-0">
                  <div className="text-right">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map(s => (
                        <Star key={s} size={10} className={s <= course.rating ? 'text-warning fill-warning' : 'text-text-muted/20'} />
                      ))}
                    </div>
                  </div>
                  {course.progress > 0 && (
                    <div className="w-16">
                      <div className="h-1 bg-surface-3 rounded-full overflow-hidden">
                        <div className="h-full bg-accent rounded-full" style={{ width: `${course.progress}%` }} />
                      </div>
                      <span className="text-[10px] text-text-muted">{course.progress}%</span>
                    </div>
                  )}
                  <span className="text-[10px] text-text-muted w-16 text-right">{formatSize(course.totalSize)}</span>
                  <span className="text-[10px] text-text-muted w-20 text-right">{formatDate(course.lastOpened)}</span>
                </div>
                <button
                  onClick={e => { e.stopPropagation(); setContextMenu({ courseId: course.id, x: e.clientX, y: e.clientY }); }}
                  className="p-1 rounded-md text-text-muted opacity-0 group-hover:opacity-100 transition-opacity hover:bg-surface-2"
                >
                  <MoreVertical size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* No results */}
        {!isEmpty && filteredCourses.length === 0 && (
          <div className="text-center py-16">
            <Search size={24} className="text-text-muted mx-auto mb-3" />
            <p className="text-sm text-text-muted">No courses match your filters</p>
            <button
              onClick={() => {
                dispatch({ type: 'SET_SEARCH', query: '' });
                dispatch({ type: 'SET_FILTER_COLLECTION', collection: '' });
                dispatch({ type: 'SET_FILTER_TAGS', tags: [] });
              }}
              className="mt-2 text-xs text-accent hover:text-accent-hover"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-surface-0 border border-border-default rounded-xl shadow-lg py-1 w-44 animate-fade-in"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={e => e.stopPropagation()}
        >
          {[
            { action: 'edit', icon: Edit3, label: 'Edit Details' },
            { action: 'pin', icon: Pin, label: state.courses.find(c => c.id === contextMenu.courseId)?.pinned ? 'Unpin' : 'Pin' },
            { action: 'archive', icon: Archive, label: state.courses.find(c => c.id === contextMenu.courseId)?.archived ? 'Restore' : 'Archive' },
            { action: 'hide', icon: state.courses.find(c => c.id === contextMenu.courseId)?.hidden ? Eye : EyeOff, label: state.courses.find(c => c.id === contextMenu.courseId)?.hidden ? 'Show' : 'Hide' },
            { action: 'delete', icon: Trash2, label: 'Delete' },
          ].map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.action}
                onClick={() => handleContextAction(item.action, contextMenu.courseId)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-surface-1 transition-colors ${item.action === 'delete' ? 'text-danger' : 'text-text-secondary'}`}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingCourse && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setEditingCourse(null)}>
          <div className="bg-surface-0 border border-border-default rounded-xl p-6 w-full max-w-lg shadow-xl animate-fade-in max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-primary mb-4">Edit Course</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-text-muted mb-1">Title</label>
                <input type="text" value={editingCourse.title} onChange={e => setEditingCourse({ ...editingCourse, title: e.target.value })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Author</label>
                <input type="text" value={editingCourse.author} onChange={e => setEditingCourse({ ...editingCourse, author: e.target.value })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Subject</label>
                <input type="text" value={editingCourse.subject} onChange={e => setEditingCourse({ ...editingCourse, subject: e.target.value })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Description</label>
                <textarea value={editingCourse.description} onChange={e => setEditingCourse({ ...editingCourse, description: e.target.value })} rows={3} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30 resize-none" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Tags (comma-separated)</label>
                <input type="text" value={editingCourse.tags.join(', ')} onChange={e => setEditingCourse({ ...editingCourse, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/30" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Priority</label>
                <select value={editingCourse.priority} onChange={e => setEditingCourse({ ...editingCourse, priority: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none cursor-pointer">
                  <option value={0}>None</option>
                  <option value={1}>Low</option>
                  <option value={2}>Medium</option>
                  <option value={3}>High</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">Collection</label>
                <select value={editingCourse.collection} onChange={e => setEditingCourse({ ...editingCourse, collection: e.target.value })} className="w-full px-3 py-2 text-sm bg-surface-1 border border-border-default rounded-lg text-text-primary focus:outline-none cursor-pointer">
                  <option value="">None</option>
                  {state.collections.map(col => (
                    <option key={col.id} value={col.id}>{col.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setEditingCourse(null)} className="px-4 py-2 text-xs text-text-secondary hover:bg-surface-1 rounded-lg">Cancel</button>
              <button onClick={handleEditSave} className="px-4 py-2 text-xs bg-accent text-white rounded-lg hover:bg-accent-hover">Save Changes</button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden inputs */}
      <input ref={fileInputRef} type="file" accept=".html,.htm,.zip" onChange={handleFileImport} className="hidden" />
      <input ref={folderInputRef} type="file" onChange={handleFolderImport} className="hidden"
        // @ts-expect-error webkitdirectory
        webkitdirectory="" directory="" multiple
      />
    </div>
  );
}
