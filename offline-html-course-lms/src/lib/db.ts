import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'learnvault';
const DB_VERSION = 3;

export interface Course {
  id: string;
  title: string;
  author: string;
  description: string;
  subject: string;
  tags: string[];
  labels: string[];
  coverColor: string;
  coverInitial: string;
  entryFile: string;
  files: Record<string, string>; // path -> content
  binaryFiles: Record<string, ArrayBuffer>; // path -> binary content
  lessonCount: number;
  totalSize: number;
  importDate: number;
  lastOpened: number;
  progress: number; // 0-100
  completedLessons: string[];
  rating: number; // 0-5
  priority: number; // 0-3
  pinned: boolean;
  archived: boolean;
  hidden: boolean;
  collection: string;
  readingPosition: string;
  totalReadingTime: number; // seconds
  notes: CourseNote[];
  bookmarks: CourseBookmark[];
  highlights: CourseHighlight[];
  quizScores: Record<string, number>;
  versions: CourseVersion[];
  currentDraft: string;
  streak: number;
  lastStudyDate: string;
}

export interface CourseNote {
  id: string;
  lessonId: string;
  content: string;
  timestamp: number;
}

export interface CourseBookmark {
  id: string;
  lessonId: string;
  title: string;
  position: string;
  timestamp: number;
}

export interface CourseHighlight {
  id: string;
  lessonId: string;
  text: string;
  color: string;
  timestamp: number;
}

export interface CourseVersion {
  id: string;
  content: string;
  timestamp: number;
  label: string;
}

export interface Collection {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  hidden: boolean;
  createdAt: number;
}

export interface UserSettings {
  theme: 'light' | 'dark' | 'sepia';
  fontSize: number;
  readingWidth: 'narrow' | 'medium' | 'wide' | 'full';
  sidebarCollapsed: boolean;
  lastBackup: number;
  focusSessionDuration: number;
  keyboardShortcutsEnabled: boolean;
}

export interface LearningSession {
  id: string;
  courseId: string;
  startTime: number;
  endTime: number;
  duration: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: number | null;
  condition: string;
}

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'light',
  fontSize: 16,
  readingWidth: 'medium',
  sidebarCollapsed: false,
  lastBackup: 0,
  focusSessionDuration: 25,
  keyboardShortcutsEnabled: true,
};

let dbInstance: IDBPDatabase | null = null;

export async function getDB(): Promise<IDBPDatabase> {
  if (dbInstance) return dbInstance;
  dbInstance = await openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('courses', { keyPath: 'id' });
        db.createObjectStore('collections', { keyPath: 'id' });
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('sessions', { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains('achievements')) {
          db.createObjectStore('achievements', { keyPath: 'id' });
        }
      }
      if (oldVersion < 3) {
        if (!db.objectStoreNames.contains('backups')) {
          db.createObjectStore('backups', { keyPath: 'id' });
        }
      }
    },
  });
  return dbInstance;
}

// Courses
export async function getAllCourses(): Promise<Course[]> {
  const db = await getDB();
  return db.getAll('courses');
}

export async function getCourse(id: string): Promise<Course | undefined> {
  const db = await getDB();
  return db.get('courses', id);
}

export async function saveCourse(course: Course): Promise<void> {
  const db = await getDB();
  await db.put('courses', course);
}

export async function deleteCourse(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('courses', id);
}

// Collections
export async function getAllCollections(): Promise<Collection[]> {
  const db = await getDB();
  return db.getAll('collections');
}

export async function saveCollection(collection: Collection): Promise<void> {
  const db = await getDB();
  await db.put('collections', collection);
}

export async function deleteCollection(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('collections', id);
}

// Settings
export async function getSettings(): Promise<UserSettings> {
  const db = await getDB();
  const result = await db.get('settings', 'user-settings');
  return result?.value ?? { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', { key: 'user-settings', value: settings });
}

// Sessions
export async function saveLearningSession(session: LearningSession): Promise<void> {
  const db = await getDB();
  await db.put('sessions', session);
}

export async function getAllSessions(): Promise<LearningSession[]> {
  const db = await getDB();
  return db.getAll('sessions');
}

// Export/Import
export async function exportAllData(): Promise<string> {
  const db = await getDB();
  const courses = await db.getAll('courses');
  const collections = await db.getAll('collections');
  const settings = await db.get('settings', 'user-settings');
  const sessions = await db.getAll('sessions');

  // Convert ArrayBuffers to base64 for JSON serialization
  const serializedCourses = courses.map((c: Course) => {
    const binaryFilesBase64: Record<string, string> = {};
    if (c.binaryFiles) {
      for (const [path, buffer] of Object.entries(c.binaryFiles)) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        binaryFilesBase64[path] = btoa(binary);
      }
    }
    return { ...c, binaryFiles: binaryFilesBase64, _binaryEncoded: true };
  });

  const data = {
    version: DB_VERSION,
    exportDate: Date.now(),
    courses: serializedCourses,
    collections,
    settings: settings?.value ?? DEFAULT_SETTINGS,
    sessions,
  };
  return JSON.stringify(data, null, 2);
}

export async function importAllData(jsonString: string): Promise<{ courses: number; collections: number }> {
  const data = JSON.parse(jsonString);
  const db = await getDB();

  let courseCount = 0;
  let collectionCount = 0;

  if (data.courses) {
    for (const course of data.courses) {
      // Decode base64 binary files back to ArrayBuffer
      if (course._binaryEncoded && course.binaryFiles) {
        const binaryFiles: Record<string, ArrayBuffer> = {};
        for (const [path, base64] of Object.entries(course.binaryFiles)) {
          const binary = atob(base64 as string);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          binaryFiles[path] = bytes.buffer;
        }
        course.binaryFiles = binaryFiles;
      }
      delete course._binaryEncoded;
      await db.put('courses', course);
      courseCount++;
    }
  }

  if (data.collections) {
    for (const col of data.collections) {
      await db.put('collections', col);
      collectionCount++;
    }
  }

  if (data.settings) {
    await db.put('settings', { key: 'user-settings', value: data.settings });
  }

  if (data.sessions) {
    for (const s of data.sessions) {
      await db.put('sessions', s);
    }
  }

  return { courses: courseCount, collections: collectionCount };
}
