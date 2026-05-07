import {
  BookOpen, Library, Code2, Settings, Database,
  BarChart3, Plus, FileUp, FolderUp, FileText,
  Pin, Archive, ChevronDown, ChevronRight,
  Layers, Tag, Clock, PanelLeftClose, PanelLeft
} from 'lucide-react';
import { useState, useRef } from 'react';
import { useStore, type View } from '../lib/store';
import { importFromZip, importFromHTML, importFromFolder } from '../lib/courseImporter';
import * as db from '../lib/db';

export default function Sidebar() {
  const { state, dispatch, addToast, loadData } = useStore();
  const [importOpen, setImportOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const collapsed = state.settings.sidebarCollapsed;

  const navItems: { id: View; label: string; icon: typeof BookOpen }[] = [
    { id: 'library', label: 'Library', icon: Library },
    { id: 'editor', label: 'Editor', icon: Code2 },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'data', label: 'Data', icon: Database },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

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
      addToast(`"${course.title}" imported successfully`, 'success');
    } catch (err) {
      addToast('Failed to import file', 'error');
      console.error(err);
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
      addToast(`"${course.title}" imported successfully`, 'success');
    } catch (err) {
      addToast('Failed to import folder', 'error');
      console.error(err);
    }
    e.target.value = '';
  };

  const handlePasteHTML = () => {
    dispatch({ type: 'SET_VIEW', view: 'editor' });
    setImportOpen(false);
  };

  const toggleCollapse = () => {
    const newSettings = { ...state.settings, sidebarCollapsed: !collapsed };
    dispatch({ type: 'SET_SETTINGS', settings: newSettings });
    db.saveSettings(newSettings);
  };

  const allTags = Array.from(new Set(state.courses.flatMap(c => c.tags))).filter(Boolean);
  const collections = state.collections.filter(c => !c.hidden);

  const recentCount = state.courses.filter(c => {
    const dayAgo = Date.now() - 86400000;
    return c.lastOpened > dayAgo && !c.archived;
  }).length;

  const pinnedCount = state.courses.filter(c => c.pinned).length;
  const archivedCount = state.courses.filter(c => c.archived).length;

  if (collapsed) {
    return (
      <aside className="flex flex-col items-center w-16 border-r border-border-default bg-surface-1 py-4 gap-1 flex-shrink-0">
        <button onClick={toggleCollapse} className="p-2 rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary mb-4" title="Expand sidebar">
          <PanelLeft size={18} />
        </button>
        {navItems.map(item => {
          const Icon = item.icon;
          const active = state.currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => dispatch({ type: 'SET_VIEW', view: item.id })}
              className={`p-2.5 rounded-lg transition-colors ${active ? 'bg-accent text-white' : 'text-text-muted hover:bg-surface-2 hover:text-text-primary'}`}
              title={item.label}
            >
              <Icon size={18} />
            </button>
          );
        })}
        <div className="flex-1" />
        <button
          onClick={() => { setImportOpen(!importOpen); }}
          className="p-2.5 rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary"
          title="Import Course"
        >
          <Plus size={18} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex flex-col w-[260px] border-r border-border-default bg-surface-1 flex-shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-border-subtle">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center">
            <BookOpen size={14} className="text-white" />
          </div>
          <span className="font-semibold text-sm text-text-primary tracking-tight">LearnVault</span>
        </div>
        <button onClick={toggleCollapse} className="p-1.5 rounded-md text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors">
          <PanelLeftClose size={16} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="px-2 py-2 space-y-0.5">
        {navItems.map(item => {
          const Icon = item.icon;
          const active = state.currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => dispatch({ type: 'SET_VIEW', view: item.id })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                active
                  ? 'bg-accent text-white'
                  : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary'
              }`}
            >
              <Icon size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Import */}
      <div className="px-2 py-2 border-t border-border-subtle">
        <button
          onClick={() => setImportOpen(!importOpen)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-surface-2 hover:text-text-primary transition-colors"
        >
          <Plus size={16} />
          <span>Import Course</span>
          {importOpen ? <ChevronDown size={14} className="ml-auto" /> : <ChevronRight size={14} className="ml-auto" />}
        </button>
        {importOpen && (
          <div className="ml-4 mt-1 space-y-0.5 animate-fade-in">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors"
            >
              <FileUp size={14} />
              <span>HTML / ZIP File</span>
            </button>
            <button
              onClick={() => folderInputRef.current?.click()}
              className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors"
            >
              <FolderUp size={14} />
              <span>Folder</span>
            </button>
            <button
              onClick={handlePasteHTML}
              className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors"
            >
              <FileText size={14} />
              <span>Paste HTML</span>
            </button>
          </div>
        )}
      </div>

      {/* Quick Filters */}
      <div className="px-2 py-2 border-t border-border-subtle space-y-0.5">
        <button
          onClick={() => {
            dispatch({ type: 'SET_VIEW', view: 'library' });
            dispatch({ type: 'TOGGLE_PINNED_ONLY' });
          }}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary"
        >
          <Pin size={14} />
          <span>Pinned</span>
          {pinnedCount > 0 && <span className="ml-auto text-[10px] bg-surface-2 px-1.5 py-0.5 rounded-full">{pinnedCount}</span>}
        </button>
        <button
          onClick={() => {
            dispatch({ type: 'SET_VIEW', view: 'library' });
            dispatch({ type: 'SET_SORT', key: 'lastOpened', dir: 'desc' });
          }}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary"
        >
          <Clock size={14} />
          <span>Recent</span>
          {recentCount > 0 && <span className="ml-auto text-[10px] bg-surface-2 px-1.5 py-0.5 rounded-full">{recentCount}</span>}
        </button>
        <button
          onClick={() => {
            dispatch({ type: 'SET_VIEW', view: 'library' });
            dispatch({ type: 'TOGGLE_ARCHIVED' });
          }}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:bg-surface-2 hover:text-text-primary"
        >
          <Archive size={14} />
          <span>Archived</span>
          {archivedCount > 0 && <span className="ml-auto text-[10px] bg-surface-2 px-1.5 py-0.5 rounded-full">{archivedCount}</span>}
        </button>
      </div>

      {/* Collections */}
      <div className="px-2 py-2 border-t border-border-subtle flex-1 overflow-y-auto">
        <button
          onClick={() => setCollectionsOpen(!collectionsOpen)}
          className="w-full flex items-center gap-2 px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold text-text-muted"
        >
          {collectionsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          Collections
        </button>
        {collectionsOpen && (
          <div className="space-y-0.5 mt-1">
            {collections.length === 0 && (
              <p className="px-3 py-1.5 text-[11px] text-text-muted">No collections yet</p>
            )}
            {collections.map(col => (
              <button
                key={col.id}
                onClick={() => {
                  dispatch({ type: 'SET_VIEW', view: 'library' });
                  dispatch({ type: 'SET_FILTER_COLLECTION', collection: col.id });
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  state.filterCollection === col.id ? 'bg-accent-subtle text-accent' : 'text-text-muted hover:bg-surface-2 hover:text-text-primary'
                }`}
              >
                <Layers size={13} />
                <span>{col.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Tags */}
        {allTags.length > 0 && (
          <div className="mt-3">
            <p className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold text-text-muted flex items-center gap-2">
              <Tag size={11} /> Tags
            </p>
            <div className="flex flex-wrap gap-1 px-3 mt-1">
              {allTags.slice(0, 12).map(tag => (
                <button
                  key={tag}
                  onClick={() => {
                    dispatch({ type: 'SET_VIEW', view: 'library' });
                    dispatch({ type: 'SET_FILTER_TAGS', tags: state.filterTags.includes(tag) ? state.filterTags.filter(t => t !== tag) : [...state.filterTags, tag] });
                  }}
                  className={`text-[10px] px-2 py-0.5 rounded-full transition-colors ${
                    state.filterTags.includes(tag) ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:text-text-primary'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Course count */}
      <div className="px-4 py-3 border-t border-border-subtle text-[11px] text-text-muted">
        {state.courses.filter(c => !c.archived).length} courses in library
      </div>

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
        // @ts-expect-error webkitdirectory
        webkitdirectory=""
        directory=""
        multiple
        onChange={handleFolderImport}
        className="hidden"
      />
    </aside>
  );
}
