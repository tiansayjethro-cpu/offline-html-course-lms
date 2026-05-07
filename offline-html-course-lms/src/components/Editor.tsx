import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Save, Code2, Eye, Columns, Download,
  RotateCcw, FileText
} from 'lucide-react';
import { useStore } from '../lib/store';
import { createCourseFromHTML } from '../lib/courseImporter';
import * as db from '../lib/db';
import { getSandboxPermissions } from '../lib/sandboxUtils';

export default function EditorView() {
  const { state, dispatch, addToast, loadData } = useStore();
  const [title, setTitle] = useState('Untitled Course');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const code = state.editorCode;
  const mode = state.editorMode;

  const setCode = useCallback((c: string) => {
    dispatch({ type: 'SET_EDITOR_CODE', code: c });
  }, [dispatch]);

  const setMode = useCallback((m: 'code' | 'preview' | 'split') => {
    dispatch({ type: 'SET_EDITOR_MODE', mode: m });
  }, [dispatch]);

  // Auto-save draft
  useEffect(() => {
    const timeout = setTimeout(() => {
      try {
        localStorage.setItem('learnvault-draft', code);
        localStorage.setItem('learnvault-draft-title', title);
      } catch { /* ignore */ }
    }, 1000);
    return () => clearTimeout(timeout);
  }, [code, title]);

  // Restore draft
  useEffect(() => {
    try {
      const draft = localStorage.getItem('learnvault-draft');
      const draftTitle = localStorage.getItem('learnvault-draft-title');
      if (draft) setCode(draft);
      if (draftTitle) setTitle(draftTitle);
    } catch { /* ignore */ }
  }, []);

  const handleSaveAsCourse = useCallback(async () => {
    const course = createCourseFromHTML(code, title);
    await db.saveCourse(course);
    await loadData();
    addToast(`"${course.title}" saved to library`, 'success');
  }, [code, title, addToast, loadData]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([code], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9]/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }, [code, title]);

  const handleReset = useCallback(() => {
    setCode('<!DOCTYPE html>\n<html>\n<head>\n  <title>My Course</title>\n  <style>\n    body { font-family: sans-serif; padding: 2rem; }\n    h1 { color: #333; }\n  </style>\n</head>\n<body>\n  <h1>Hello, LearnVault!</h1>\n  <p>Start building your course here.</p>\n</body>\n</html>');
    setTitle('Untitled Course');
  }, [setCode]);

  const handleTabKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newValue = code.substring(0, start) + '  ' + code.substring(end);
      setCode(newValue);
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-surface-0 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border-default bg-surface-1 flex-shrink-0 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Code2 size={16} className="text-text-muted flex-shrink-0" />
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            className="text-sm font-medium text-text-primary bg-transparent border-0 outline-none flex-1 min-w-0"
            placeholder="Course title..."
          />
        </div>

        <div className="flex items-center gap-1.5">
          {/* View modes */}
          <div className="flex items-center bg-surface-2 rounded-lg p-0.5">
            <button onClick={() => setMode('code')} className={`p-1.5 rounded-md text-xs transition-colors ${mode === 'code' ? 'bg-surface-0 text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'}`} title="Code">
              <Code2 size={14} />
            </button>
            <button onClick={() => setMode('split')} className={`p-1.5 rounded-md text-xs transition-colors ${mode === 'split' ? 'bg-surface-0 text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'}`} title="Split">
              <Columns size={14} />
            </button>
            <button onClick={() => setMode('preview')} className={`p-1.5 rounded-md text-xs transition-colors ${mode === 'preview' ? 'bg-surface-0 text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'}`} title="Preview">
              <Eye size={14} />
            </button>
          </div>

          <div className="w-px h-5 bg-border-default mx-1" />

          <button onClick={handleReset} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors" title="Reset">
            <RotateCcw size={15} />
          </button>
          <button onClick={handleDownload} className="p-1.5 rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary transition-colors" title="Download HTML">
            <Download size={15} />
          </button>
          <button
            onClick={handleSaveAsCourse}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors"
          >
            <Save size={13} />
            Save to Library
          </button>
        </div>
      </div>

      {/* Editor Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Code */}
        {(mode === 'code' || mode === 'split') && (
          <div className={`flex flex-col overflow-hidden ${mode === 'split' ? 'w-1/2 border-r border-border-default' : 'flex-1'}`}>
            <div className="px-3 py-1.5 bg-surface-2 border-b border-border-subtle flex items-center gap-2">
              <FileText size={12} className="text-text-muted" />
              <span className="text-[10px] text-text-muted uppercase tracking-wider font-medium">HTML</span>
              <span className="text-[10px] text-text-muted ml-auto">{code.length} chars</span>
            </div>
            <textarea
              ref={textareaRef}
              value={code}
              onChange={e => setCode(e.target.value)}
              onKeyDown={handleTabKey}
              spellCheck={false}
              className="flex-1 w-full p-4 font-mono text-[13px] leading-relaxed bg-surface-0 text-text-primary resize-none outline-none border-0"
              style={{ tabSize: 2 }}
              placeholder="Paste or write HTML here..."
            />
          </div>
        )}

        {/* Preview */}
        {(mode === 'preview' || mode === 'split') && (
          <div className={`flex flex-col overflow-hidden ${mode === 'split' ? 'w-1/2' : 'flex-1'}`}>
            <div className="px-3 py-1.5 bg-surface-2 border-b border-border-subtle flex items-center gap-2">
              <Eye size={12} className="text-text-muted" />
              <span className="text-[10px] text-text-muted uppercase tracking-wider font-medium">Preview</span>
            </div>
            <iframe
              ref={iframeRef}
              srcDoc={code}
              sandbox={getSandboxPermissions()}
              className="flex-1 w-full border-0 bg-white"
              title="Preview"
            />
          </div>
        )}
      </div>
    </div>
  );
}
