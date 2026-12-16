import JSZip from 'jszip';

const IGNORED_PATH_SEGMENTS = ['node_modules', '.git', 'dist', 'build', '.next', '__pycache__'];
const MAX_IMPORT_FILE_BYTES = 512 * 1024; // 512 KB per text/code file

function isIgnoredRelativePath(relPath = '') {
  const parts = relPath.split('/').filter(Boolean);
  return parts.some((p) => IGNORED_PATH_SEGMENTS.includes(p));
}

function isLikelyBinary(text = '') {
  return text.includes('\u0000');
}

/**
 * Exports workspace files & empty folders directly to a chosen local OS directory
 * using the browser File System Access API (Chrome / Edge).
 */
export async function exportToLocalDirectory(files = []) {
  if (typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
    throw new Error('UNSUPPORTED_FS_ACCESS');
  }

  const rootHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  let exportedFiles = 0;
  let exportedFolders = 0;

  for (const file of files) {
    const parts = (file.path || '').split('/').filter(Boolean);
    if (parts.length === 0) continue;

    let currentDir = rootHandle;
    for (let i = 0; i < parts.length - 1; i++) {
      currentDir = await currentDir.getDirectoryHandle(parts[i], { create: true });
    }

    const fileName = parts[parts.length - 1];
    if (fileName === '.keep') {
      exportedFolders++;
      continue;
    }

    const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(file.content || '');
    await writable.close();
    exportedFiles++;
  }

  return { exportedFiles, exportedFolders };
}

/**
 * Packages workspace files & empty folders into a downloadable .zip archive.
 */
export async function downloadWorkspaceAsZip(files = [], workspaceName = 'unicodeide-workspace') {
  const zip = new JSZip();

  for (const file of files) {
    const cleanPath = (file.path || '').replace(/^\/+|\/+$/g, '');
    if (!cleanPath) continue;

    if (cleanPath.endsWith('/.keep')) {
      const folderPath = cleanPath.slice(0, -'/.keep'.length);
      if (folderPath) zip.folder(folderPath);
      continue;
    }

    if (cleanPath === '.keep') continue;
    zip.file(cleanPath, file.content || '');
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeName = (workspaceName || 'unicodeide-workspace')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'workspace';

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Reads selected local files or a local folder (via webkitRelativePath) into workspace file objects.
 */
export async function readUploadedFiles(fileList, targetFolder = '') {
  const incoming = Array.from(fileList || []);
  const importedFiles = [];
  let skippedCount = 0;

  const cleanPrefix = (targetFolder || '').replace(/^\/+|\/+$/g, '');

  for (const file of incoming) {
    const rawRel = (file.webkitRelativePath || file.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!rawRel || isIgnoredRelativePath(rawRel)) {
      skippedCount++;
      continue;
    }

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      skippedCount++;
      continue;
    }

    try {
      const text = await file.text();
      if (isLikelyBinary(text)) {
        skippedCount++;
        continue;
      }

      const finalPath = cleanPrefix ? `${cleanPrefix}/${rawRel}` : rawRel;
      importedFiles.push({
        path: finalPath,
        name: finalPath.split('/').pop(),
        content: text,
        size: text.length,
        isEntry: false,
        updatedAt: new Date(),
      });
    } catch {
      skippedCount++;
    }
  }

  return { importedFiles, skippedCount };
}
