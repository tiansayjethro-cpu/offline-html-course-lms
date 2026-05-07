import { createContext, useContext, useReducer, useCallback, useEffect, type ReactNode } from 'react';
import * as db from './db';
import type { Course, Collection, UserSettings } from './db';

export type AppMode = 'none' | 'library' | 'developer';
export type View = 'library' | 'course' | 'editor' | 'settings' | 'data' | 'progress';
export type SortKey = 'title' | 'author' | 'subject' | 'importDate' | 'lastOpened' | 'progress' | 'totalSize' | 'lessonCount' | 'totalReadingTime' | 'rating' | 'priority';
export type SortDir = 'asc' | 'desc';

interface AppState {
  appMode: AppMode;
  courses: Course[];
  collections: Collection[];
  settings: UserSettings;
  currentView: View;
  activeCourseId: string | null;
  searchQuery: string;
  sortKey: SortKey;
  sortDir: SortDir;
  filterCollection: string;
  filterTags: string[];
  showArchived: boolean;
  showHidden: boolean;
  showPinnedOnly: boolean;
  loading: boolean;
  toasts: Toast[];
  focusMode: boolean;
  editorCode: string;
  editorMode: 'code' | 'preview' | 'split';
}

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

type Action =
  | { type: 'SET_APP_MODE'; mode: AppMode }
  | { type: 'SET_COURSES'; courses: Course[] }
  | { type: 'SET_COLLECTIONS'; collections: Collection[] }
  | { type: 'SET_SETTINGS'; settings: UserSettings }
  | { type: 'SET_VIEW'; view: View }
  | { type: 'SET_ACTIVE_COURSE'; id: string | null }
  | { type: 'SET_SEARCH'; query: string }
  | { type: 'SET_SORT'; key: SortKey; dir: SortDir }
  | { type: 'SET_FILTER_COLLECTION'; collection: string }
  | { type: 'SET_FILTER_TAGS'; tags: string[] }
  | { type: 'TOGGLE_ARCHIVED' }
  | { type: 'TOGGLE_HIDDEN' }
  | { type: 'TOGGLE_PINNED_ONLY' }
  | { type: 'SET_LOADING'; loading: boolean }
  | { type: 'ADD_TOAST'; toast: Toast }
  | { type: 'REMOVE_TOAST'; id: string }
  | { type: 'SET_FOCUS_MODE'; enabled: boolean }
  | { type: 'SET_EDITOR_CODE'; code: string }
  | { type: 'SET_EDITOR_MODE'; mode: 'code' | 'preview' | 'split' }
  | { type: 'UPDATE_COURSE'; course: Course };

const initialState: AppState = {
  appMode: 'none',
  courses: [],
  collections: [],
  settings: {
    theme: 'light',
    fontSize: 16,
    readingWidth: 'medium',
    sidebarCollapsed: false,
    lastBackup: 0,
    focusSessionDuration: 25,
    keyboardShortcutsEnabled: true,
  },
  currentView: 'library',
  activeCourseId: null,
  searchQuery: '',
  sortKey: 'lastOpened',
  sortDir: 'desc',
  filterCollection: '',
  filterTags: [],
  showArchived: false,
  showHidden: false,
  showPinnedOnly: false,
  loading: true,
  toasts: [],
  focusMode: false,
  editorCode: '<!DOCTYPE html>\n<html>\n<head>\n  <title>My Course</title>\n  <style>\n    body { font-family: sans-serif; padding: 2rem; }\n    h1 { color: #333; }\n  </style>\n</head>\n<body>\n  <h1>Hello, LearnVault!</h1>\n  <p>Start building your course here.</p>\n</body>\n</html>',
  editorMode: 'split',
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_APP_MODE':
      return { ...state, appMode: action.mode };
    case 'SET_COURSES':
      return { ...state, courses: action.courses };
    case 'SET_COLLECTIONS':
      return { ...state, collections: action.collections };
    case 'SET_SETTINGS':
      return { ...state, settings: action.settings };
    case 'SET_VIEW':
      return { ...state, currentView: action.view };
    case 'SET_ACTIVE_COURSE':
      return { ...state, activeCourseId: action.id };
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.query };
    case 'SET_SORT':
      return { ...state, sortKey: action.key, sortDir: action.dir };
    case 'SET_FILTER_COLLECTION':
      return { ...state, filterCollection: action.collection };
    case 'SET_FILTER_TAGS':
      return { ...state, filterTags: action.tags };
    case 'TOGGLE_ARCHIVED':
      return { ...state, showArchived: !state.showArchived };
    case 'TOGGLE_HIDDEN':
      return { ...state, showHidden: !state.showHidden };
    case 'TOGGLE_PINNED_ONLY':
      return { ...state, showPinnedOnly: !state.showPinnedOnly };
    case 'SET_LOADING':
      return { ...state, loading: action.loading };
    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, action.toast] };
    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.id) };
    case 'SET_FOCUS_MODE':
      return { ...state, focusMode: action.enabled };
    case 'SET_EDITOR_CODE':
      return { ...state, editorCode: action.code };
    case 'SET_EDITOR_MODE':
      return { ...state, editorMode: action.mode };
    case 'UPDATE_COURSE':
      return {
        ...state,
        courses: state.courses.map(c => c.id === action.course.id ? action.course : c),
      };
    default:
      return state;
  }
}

interface StoreContextType {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  addToast: (message: string, type?: Toast['type']) => void;
  loadData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextType | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const addToast = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Math.random().toString(36).slice(2);
    dispatch({ type: 'ADD_TOAST', toast: { id, message, type } });
    setTimeout(() => dispatch({ type: 'REMOVE_TOAST', id }), 3500);
  }, []);

  const loadData = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', loading: true });
    try {
      const [courses, collections, settings] = await Promise.all([
        db.getAllCourses(),
        db.getAllCollections(),
        db.getSettings(),
      ]);
      dispatch({ type: 'SET_COURSES', courses });
      dispatch({ type: 'SET_COLLECTIONS', collections });
      dispatch({ type: 'SET_SETTINGS', settings });
    } catch (err) {
      console.error('Failed to load data:', err);
    }
    dispatch({ type: 'SET_LOADING', loading: false });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Apply theme
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sepia');
    if (state.settings.theme !== 'light') {
      root.classList.add(state.settings.theme);
    }
  }, [state.settings.theme]);

  return (
    <StoreContext.Provider value={{ state, dispatch, addToast, loadData }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
