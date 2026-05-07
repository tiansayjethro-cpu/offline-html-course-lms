import type { Course } from './db';

/**
 * Build a sandboxed HTML document from course files.
 * Resolves relative asset paths to blob URLs for binary files.
 */
export function buildSandboxHTML(course: Course, filePath?: string): string {
  const targetFile = filePath || course.entryFile;
  let html = course.files[targetFile] || '';

  if (!html && Object.keys(course.files).length > 0) {
    html = Object.values(course.files)[0];
  }

  // For binary assets, create object URLs
  // We'll inline them as base64 data URIs
  if (course.binaryFiles) {
    for (const [path, buffer] of Object.entries(course.binaryFiles)) {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      const ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
      let mime = 'application/octet-stream';
      
      const mimeMap: Record<string, string> = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        svg: 'image/svg+xml',
        ico: 'image/x-icon',
        mp3: 'audio/mpeg',
        wav: 'audio/wav',
        ogg: 'audio/ogg',
        mp4: 'video/mp4',
        webm: 'video/webm',
        woff: 'font/woff',
        woff2: 'font/woff2',
        ttf: 'font/ttf',
        otf: 'font/otf',
        eot: 'application/vnd.ms-fontobject',
        pdf: 'application/pdf',
      };
      
      if (mimeMap[ext]) mime = mimeMap[ext];
      
      const dataUri = `data:${mime};base64,${base64}`;
      // Replace references to this file in the HTML
      const filename = path.split('/').pop() || path;
      const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedFilename = filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      html = html.replace(new RegExp(`(src|href)=["'](\\.?\\/?)${escapedPath}["']`, 'gi'), `$1="${dataUri}"`);
      html = html.replace(new RegExp(`(src|href)=["'](\\.?\\/?)${escapedFilename}["']`, 'gi'), `$1="${dataUri}"`);
      html = html.replace(new RegExp(`url\\(["']?(\\.?\\/?)${escapedPath}["']?\\)`, 'gi'), `url("${dataUri}")`);
      html = html.replace(new RegExp(`url\\(["']?(\\.?\\/?)${escapedFilename}["']?\\)`, 'gi'), `url("${dataUri}")`);
    }
  }

  // Resolve CSS file references
  for (const [path, content] of Object.entries(course.files)) {
    if (path.endsWith('.css')) {
      const filename = path.split('/').pop() || path;
      const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedFilename = filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      // Replace <link> references with inline styles
      const linkRegex = new RegExp(`<link[^>]*href=["'](\\.?\\/?)${escapedFilename}["'][^>]*/?>`, 'gi');
      html = html.replace(linkRegex, `<style>${content}</style>`);
      
      const linkRegex2 = new RegExp(`<link[^>]*href=["'](\\.?\\/?)${escapedPath}["'][^>]*/?>`, 'gi');
      html = html.replace(linkRegex2, `<style>${content}</style>`);
    }
    
    if (path.endsWith('.js') && path !== targetFile) {
      const filename = path.split('/').pop() || path;
      const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedFilename = filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      
      const scriptRegex = new RegExp(`<script[^>]*src=["'](\\.?\\/?)${escapedFilename}["'][^>]*>\\s*</script>`, 'gi');
      html = html.replace(scriptRegex, `<script>${content}<\/script>`);
      
      const scriptRegex2 = new RegExp(`<script[^>]*src=["'](\\.?\\/?)${escapedPath}["'][^>]*>\\s*</script>`, 'gi');
      html = html.replace(scriptRegex2, `<script>${content}<\/script>`);
    }
  }

  return html;
}

export function getSandboxPermissions(): string {
  return 'allow-scripts allow-same-origin allow-popups allow-forms allow-modals';
}
