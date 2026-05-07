import JSZip from 'jszip';
import { v4 as uuidv4 } from 'uuid';
import type { Course } from './db';

const COVER_COLORS = [
  '#364fc7', '#1864ab', '#0b7285', '#2b8a3e',
  '#5c940d', '#e67700', '#d9480f', '#c92a2a',
  '#862e9c', '#5f3dc4', '#495057', '#343a40',
];

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp',
  '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.avi',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.pdf', '.zip', '.gz',
]);

function isBinaryFile(filename: string): boolean {
  const ext = filename.substring(filename.lastIndexOf('.')).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function getRandomColor(): string {
  return COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];
}

function detectEntryFile(files: Record<string, string>): string {
  const candidates = ['index.html', 'index.htm', 'main.html', 'home.html', 'start.html', 'default.html'];
  const filePaths = Object.keys(files);

  // Direct match
  for (const c of candidates) {
    if (filePaths.includes(c)) return c;
  }

  // Check in subdirectories
  for (const c of candidates) {
    const match = filePaths.find(f => f.endsWith('/' + c));
    if (match) return match;
  }

  // Any HTML file
  const htmlFile = filePaths.find(f => f.endsWith('.html') || f.endsWith('.htm'));
  if (htmlFile) return htmlFile;

  return filePaths[0] || 'index.html';
}

function extractMetadata(html: string): { title: string; author: string; description: string } {
  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/is);
  const authorMatch = html.match(/<meta\s+name=["']author["']\s+content=["'](.*?)["']/i);
  const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["'](.*?)["']/i);

  return {
    title: titleMatch?.[1]?.trim() || '',
    author: authorMatch?.[1]?.trim() || '',
    description: descMatch?.[1]?.trim() || '',
  };
}

function detectLessons(files: Record<string, string>): string[] {
  return Object.keys(files).filter(f => f.endsWith('.html') || f.endsWith('.htm'));
}

function estimateSize(files: Record<string, string>, binaryFiles: Record<string, ArrayBuffer>): number {
  let size = 0;
  for (const content of Object.values(files)) {
    size += new Blob([content]).size;
  }
  for (const buffer of Object.values(binaryFiles)) {
    size += buffer.byteLength;
  }
  return size;
}

export async function importFromZip(file: File): Promise<Course> {
  const zip = await JSZip.loadAsync(file);
  const textFiles: Record<string, string> = {};
  const binaryFiles: Record<string, ArrayBuffer> = {};

  // Find common prefix to strip
  const allPaths = Object.keys(zip.files).filter(f => !zip.files[f].dir);
  let commonPrefix = '';
  if (allPaths.length > 1) {
    const firstSlash = allPaths[0].indexOf('/');
    if (firstSlash > 0) {
      const prefix = allPaths[0].substring(0, firstSlash + 1);
      if (allPaths.every(p => p.startsWith(prefix))) {
        commonPrefix = prefix;
      }
    }
  }

  for (const [path, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir) continue;
    const cleanPath = commonPrefix ? path.replace(commonPrefix, '') : path;
    if (!cleanPath) continue;

    if (isBinaryFile(cleanPath)) {
      binaryFiles[cleanPath] = await zipEntry.async('arraybuffer');
    } else {
      textFiles[cleanPath] = await zipEntry.async('string');
    }
  }

  const entryFile = detectEntryFile(textFiles);
  const entryContent = textFiles[entryFile] || '';
  const meta = extractMetadata(entryContent);
  const lessons = detectLessons(textFiles);
  const nameFromFile = file.name.replace(/\.zip$/i, '').replace(/[-_]/g, ' ');

  const course: Course = {
    id: uuidv4(),
    title: meta.title || nameFromFile,
    author: meta.author || 'Unknown Author',
    description: meta.description || `Imported from ${file.name}`,
    subject: 'General',
    tags: [],
    labels: [],
    coverColor: getRandomColor(),
    coverInitial: (meta.title || nameFromFile).charAt(0).toUpperCase(),
    entryFile,
    files: textFiles,
    binaryFiles,
    lessonCount: lessons.length,
    totalSize: estimateSize(textFiles, binaryFiles),
    importDate: Date.now(),
    lastOpened: Date.now(),
    progress: 0,
    completedLessons: [],
    rating: 0,
    priority: 0,
    pinned: false,
    archived: false,
    hidden: false,
    collection: '',
    readingPosition: '',
    totalReadingTime: 0,
    notes: [],
    bookmarks: [],
    highlights: [],
    quizScores: {},
    versions: [],
    currentDraft: '',
    streak: 0,
    lastStudyDate: '',
  };

  return course;
}

export async function importFromHTML(file: File): Promise<Course> {
  const content = await file.text();
  const meta = extractMetadata(content);
  const nameFromFile = file.name.replace(/\.html?$/i, '').replace(/[-_]/g, ' ');

  const course: Course = {
    id: uuidv4(),
    title: meta.title || nameFromFile,
    author: meta.author || 'Unknown Author',
    description: meta.description || `Imported from ${file.name}`,
    subject: 'General',
    tags: [],
    labels: [],
    coverColor: getRandomColor(),
    coverInitial: (meta.title || nameFromFile).charAt(0).toUpperCase(),
    entryFile: file.name,
    files: { [file.name]: content },
    binaryFiles: {},
    lessonCount: 1,
    totalSize: new Blob([content]).size,
    importDate: Date.now(),
    lastOpened: Date.now(),
    progress: 0,
    completedLessons: [],
    rating: 0,
    priority: 0,
    pinned: false,
    archived: false,
    hidden: false,
    collection: '',
    readingPosition: '',
    totalReadingTime: 0,
    notes: [],
    bookmarks: [],
    highlights: [],
    quizScores: {},
    versions: [],
    currentDraft: '',
    streak: 0,
    lastStudyDate: '',
  };

  return course;
}

export async function importFromFolder(files: FileList): Promise<Course> {
  const textFiles: Record<string, string> = {};
  const binaryFiles: Record<string, ArrayBuffer> = {};

  // Find common prefix
  const paths = Array.from(files).map(f => f.webkitRelativePath || f.name);
  let commonPrefix = '';
  if (paths.length > 1 && paths[0].includes('/')) {
    const parts = paths[0].split('/');
    commonPrefix = parts[0] + '/';
  }

  for (const file of Array.from(files)) {
    let path = file.webkitRelativePath || file.name;
    if (commonPrefix) path = path.replace(commonPrefix, '');
    if (!path) continue;

    if (isBinaryFile(path)) {
      binaryFiles[path] = await file.arrayBuffer();
    } else {
      textFiles[path] = await file.text();
    }
  }

  const entryFile = detectEntryFile(textFiles);
  const entryContent = textFiles[entryFile] || '';
  const meta = extractMetadata(entryContent);
  const lessons = detectLessons(textFiles);
  const folderName = commonPrefix.replace(/\/$/, '') || 'Imported Course';

  const course: Course = {
    id: uuidv4(),
    title: meta.title || folderName,
    author: meta.author || 'Unknown Author',
    description: meta.description || `Imported from folder`,
    subject: 'General',
    tags: [],
    labels: [],
    coverColor: getRandomColor(),
    coverInitial: (meta.title || folderName).charAt(0).toUpperCase(),
    entryFile,
    files: textFiles,
    binaryFiles,
    lessonCount: lessons.length,
    totalSize: estimateSize(textFiles, binaryFiles),
    importDate: Date.now(),
    lastOpened: Date.now(),
    progress: 0,
    completedLessons: [],
    rating: 0,
    priority: 0,
    pinned: false,
    archived: false,
    hidden: false,
    collection: '',
    readingPosition: '',
    totalReadingTime: 0,
    notes: [],
    bookmarks: [],
    highlights: [],
    quizScores: {},
    versions: [],
    currentDraft: '',
    streak: 0,
    lastStudyDate: '',
  };

  return course;
}

export function createCourseFromHTML(html: string, title?: string): Course {
  const meta = extractMetadata(html);
  const finalTitle = title || meta.title || 'Untitled Course';

  return {
    id: uuidv4(),
    title: finalTitle,
    author: meta.author || 'You',
    description: meta.description || 'Created in editor',
    subject: 'General',
    tags: [],
    labels: [],
    coverColor: getRandomColor(),
    coverInitial: finalTitle.charAt(0).toUpperCase(),
    entryFile: 'index.html',
    files: { 'index.html': html },
    binaryFiles: {},
    lessonCount: 1,
    totalSize: new Blob([html]).size,
    importDate: Date.now(),
    lastOpened: Date.now(),
    progress: 0,
    completedLessons: [],
    rating: 0,
    priority: 0,
    pinned: false,
    archived: false,
    hidden: false,
    collection: '',
    readingPosition: '',
    totalReadingTime: 0,
    notes: [],
    bookmarks: [],
    highlights: [],
    quizScores: {},
    versions: [],
    currentDraft: html,
    streak: 0,
    lastStudyDate: '',
  };
}
