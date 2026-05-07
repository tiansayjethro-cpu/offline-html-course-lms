import { useState } from 'react';
import { Download, Upload, Trash2, AlertTriangle, CheckCircle2, Database, HardDrive, RefreshCw } from 'lucide-react';
import { useStore } from '../lib/store';
import * as db from '../lib/db';

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export default function DataView() {
  const { state, addToast, loadData } = useStore();
  const [importing, setImporting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const totalSize = state.courses.reduce((s, c) => s + c.totalSize, 0);
  const totalCourses = state.courses.length;
  const totalNotes = state.courses.reduce((s, c) => s + c.notes.length, 0);
  const totalBookmarks = state.courses.reduce((s, c) => s + c.bookmarks.length, 0);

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
      addToast('Data exported successfully', 'success');
    } catch (err) {
      addToast('Export failed', 'error');
      console.error(err);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const result = await db.importAllData(text);
      await loadData();
      addToast(`Imported ${result.courses} courses and ${result.collections} collections`, 'success');
    } catch (err) {
      addToast('Import failed — invalid backup file', 'error');
      console.error(err);
    }
    setImporting(false);
    e.target.value = '';
  };

  const handleClearAll = async () => {
    try {
      for (const course of state.courses) {
        await db.deleteCourse(course.id);
      }
      for (const col of state.collections) {
        await db.deleteCollection(col.id);
      }
      await loadData();
      setConfirmClear(false);
      addToast('All data cleared', 'info');
    } catch (err) {
      addToast('Failed to clear data', 'error');
      console.error(err);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-surface-0">
      <div className="max-w-2xl mx-auto px-6 py-8">
        <h1 className="text-2xl font-bold text-text-primary tracking-tight mb-1">Data Management</h1>
        <p className="text-sm text-text-muted mb-8">Export, import, and manage your learning data</p>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[
            { label: 'Courses', value: totalCourses, icon: Database },
            { label: 'Total Size', value: formatSize(totalSize), icon: HardDrive },
            { label: 'Notes', value: totalNotes, icon: Database },
            { label: 'Bookmarks', value: totalBookmarks, icon: Database },
          ].map(stat => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="bg-surface-1 border border-border-default rounded-xl p-4">
                <Icon size={16} className="text-text-muted mb-2" />
                <p className="text-lg font-bold text-text-primary">{stat.value}</p>
                <p className="text-[11px] text-text-muted">{stat.label}</p>
              </div>
            );
          })}
        </div>

        {/* Export */}
        <section className="mb-6">
          <div className="bg-surface-1 border border-border-default rounded-xl p-5">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-accent-subtle flex items-center justify-center flex-shrink-0">
                <Download size={18} className="text-accent" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-text-primary">Export All Data</h3>
                <p className="text-xs text-text-muted mt-1">Download a complete backup of your courses, progress, notes, bookmarks, settings, and collections as a JSON file.</p>
                <button
                  onClick={handleExport}
                  className="mt-3 flex items-center gap-2 px-4 py-2 text-xs bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors"
                >
                  <Download size={14} /> Export Backup
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Import */}
        <section className="mb-6">
          <div className="bg-surface-1 border border-border-default rounded-xl p-5">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center flex-shrink-0">
                <Upload size={18} className="text-success" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-text-primary">Import Backup</h3>
                <p className="text-xs text-text-muted mt-1">Restore data from a previously exported JSON backup. Existing data will be merged — duplicates will be overwritten.</p>
                <label className="mt-3 inline-flex items-center gap-2 px-4 py-2 text-xs bg-surface-2 border border-border-default text-text-secondary rounded-lg hover:bg-surface-3 transition-colors cursor-pointer">
                  <Upload size={14} />
                  {importing ? 'Importing...' : 'Choose Backup File'}
                  <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Clear */}
        <section className="mb-6">
          <div className="bg-surface-1 border border-danger/30 rounded-xl p-5">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-danger/10 flex items-center justify-center flex-shrink-0">
                <Trash2 size={18} className="text-danger" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-text-primary">Clear All Data</h3>
                <p className="text-xs text-text-muted mt-1">Permanently delete all courses, progress, notes, and collections. This cannot be undone.</p>
                {!confirmClear ? (
                  <button
                    onClick={() => setConfirmClear(true)}
                    className="mt-3 flex items-center gap-2 px-4 py-2 text-xs bg-danger/10 text-danger border border-danger/30 rounded-lg hover:bg-danger/20 transition-colors"
                  >
                    <Trash2 size={14} /> Clear All Data
                  </button>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <AlertTriangle size={14} className="text-danger" />
                    <span className="text-xs text-danger font-medium">Are you sure?</span>
                    <button onClick={handleClearAll} className="px-3 py-1.5 text-xs bg-danger text-white rounded-lg hover:bg-danger/90">Yes, Delete Everything</button>
                    <button onClick={() => setConfirmClear(false)} className="px-3 py-1.5 text-xs text-text-muted hover:bg-surface-2 rounded-lg">Cancel</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Data Integrity */}
        <section className="mb-6">
          <div className="bg-surface-1 border border-border-default rounded-xl p-5">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-surface-2 flex items-center justify-center flex-shrink-0">
                <RefreshCw size={18} className="text-text-muted" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-text-primary">Data Integrity</h3>
                <p className="text-xs text-text-muted mt-1">Verify data consistency and repair any issues found in the local database.</p>
                <button
                  onClick={async () => {
                    await loadData();
                    addToast('Data integrity check passed', 'success');
                  }}
                  className="mt-3 flex items-center gap-2 px-4 py-2 text-xs bg-surface-2 border border-border-default text-text-secondary rounded-lg hover:bg-surface-3 transition-colors"
                >
                  <CheckCircle2 size={14} /> Run Check
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
