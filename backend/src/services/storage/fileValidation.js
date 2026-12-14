import crypto from 'crypto';
import path from 'path';
import { ENV } from '../../config/env.js';

const MB = 1024 * 1024;

export const ALLOWED_EXTENSIONS = {
  // Documents
  '.pdf': {
    category: 'DOCUMENT',
    resourceType: 'PDF',
    mimes: ['application/pdf'],
    magic: 'PDF',
  },
  '.txt': {
    category: 'DOCUMENT',
    resourceType: 'DOCUMENT',
    mimes: ['text/plain'],
    magic: 'TEXT',
  },
  '.doc': {
    category: 'DOCUMENT',
    resourceType: 'DOCUMENT',
    mimes: ['application/msword'],
    magic: 'OLE2',
  },
  '.docx': {
    category: 'DOCUMENT',
    resourceType: 'DOCUMENT',
    mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    magic: 'ZIP',
  },
  // Programming examples
  '.py': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/plain', 'text/x-python', 'application/x-python-code', 'text/x-script.python'],
    magic: 'TEXT',
    language: 'python',
  },
  '.js': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/javascript', 'application/javascript', 'text/plain'],
    magic: 'TEXT',
    language: 'javascript',
  },
  '.ts': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/typescript', 'application/typescript', 'text/plain'],
    magic: 'TEXT',
    language: 'typescript',
  },
  '.java': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/x-java-source', 'text/plain'],
    magic: 'TEXT',
    language: 'java',
  },
  '.cpp': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/x-c++src', 'text/x-c', 'text/plain'],
    magic: 'TEXT',
    language: 'cpp',
  },
  '.c': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/x-csrc', 'text/x-c', 'text/plain'],
    magic: 'TEXT',
    language: 'c',
  },
  '.html': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/html', 'text/plain'],
    magic: 'TEXT',
    language: 'html',
  },
  '.css': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['text/css', 'text/plain'],
    magic: 'TEXT',
    language: 'css',
  },
  '.json': {
    category: 'CODE',
    resourceType: 'CODE',
    mimes: ['application/json', 'text/plain'],
    magic: 'TEXT',
    language: 'json',
  },
  // Videos
  '.mp4': {
    category: 'VIDEO',
    resourceType: 'VIDEO',
    mimes: ['video/mp4'],
    magic: 'MP4',
  },
  '.webm': {
    category: 'VIDEO',
    resourceType: 'VIDEO',
    mimes: ['video/webm'],
    magic: 'WEBM',
  },
};

export function getMaxSizeBytesForCategory(category) {
  switch (category) {
    case 'CODE':
      return (ENV.STORAGE.MAX_CODE_UPLOAD_MB || 2) * MB;
    case 'VIDEO':
      return (ENV.STORAGE.MAX_VIDEO_UPLOAD_MB || 250) * MB;
    case 'DOCUMENT':
    default:
      return (ENV.STORAGE.MAX_DOCUMENT_UPLOAD_MB || 15) * MB;
  }
}

function hasExecutableSignature(buf) {
  if (!buf || buf.length < 2) return false;
  // MZ (Windows PE/EXE/DLL)
  if (buf[0] === 0x4d && buf[1] === 0x5a) return true;
  // \x7fELF (Linux ELF)
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return true;
  }
  // Mach-O
  if (
    buf.length >= 4 &&
    ((buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe) ||
      (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa && buf[3] === 0xcf))
  ) {
    return true;
  }
  return false;
}

export function validateMagicBytes(buffer, magicType) {
  if (!buffer || buffer.length === 0) return false;
  if (hasExecutableSignature(buffer)) return false;

  switch (magicType) {
    case 'PDF':
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'OLE2':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0 &&
        buffer[4] === 0xa1 &&
        buffer[5] === 0xb1 &&
        buffer[6] === 0x1a &&
        buffer[7] === 0xe1
      );
    case 'ZIP':
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04
      );
    case 'MP4':
      return (
        buffer.length >= 8 &&
        buffer[4] === 0x66 &&
        buffer[5] === 0x74 &&
        buffer[6] === 0x79 &&
        buffer[7] === 0x70
      );
    case 'WEBM':
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3
      );
    case 'TEXT': {
      // Reject binary files containing null bytes
      const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
      for (let i = 0; i < sample.length; i++) {
        if (sample[i] === 0x00) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

/**
 * Validates filename extension, MIME type, file size, and (when buffer provided) magic bytes.
 */
export function validateUploadFile({ originalName, mimeType, sizeBytes, buffer = null }) {
  const safeBase = path.basename(String(originalName || '').trim());
  const ext = path.extname(safeBase).toLowerCase();
  const rule = ALLOWED_EXTENSIONS[ext];

  if (!rule) {
    const err = new Error(`Unsupported file extension "${ext || 'none'}".`);
    err.statusCode = 400;
    throw err;
  }

  const normalizedMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (!rule.mimes.includes(normalizedMime)) {
    const err = new Error(
      `MIME type "${normalizedMime || 'unknown'}" is not permitted for "${ext}" files.`
    );
    err.statusCode = 400;
    throw err;
  }

  const maxBytes = getMaxSizeBytesForCategory(rule.category);
  if (typeof sizeBytes !== 'number' || sizeBytes <= 0 || sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / MB);
    const err = new Error(
      `File size must be between 1 byte and ${maxMb} MB for ${rule.category} resources.`
    );
    err.statusCode = 400;
    throw err;
  }

  if (buffer) {
    if (!validateMagicBytes(buffer, rule.magic)) {
      const err = new Error(
        `File content does not match declared "${ext}" (${normalizedMime}) format.`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  return {
    ext,
    safeOriginalName: safeBase.slice(0, 180),
    normalizedMime,
    category: rule.category,
    resourceType: rule.resourceType,
    language: rule.language || null,
  };
}

/**
 * Generates an unpredictable, tenant-scoped object storage key.
 * Never trusts user-supplied filenames or path fragments.
 */
export function generateLessonResourceKey({ universityId, courseId, lessonId, ext }) {
  const uid = String(universityId);
  const cid = String(courseId);
  const lid = String(lessonId);
  const cleanExt = String(ext || '').replace(/[^a-zA-Z0-9.]/g, '');
  return `universities/${uid}/courses/${cid}/lessons/${lid}/${crypto.randomUUID()}${cleanExt}`;
}

export function generateAssignmentResourceKey({ universityId, courseId, assignmentId, ext }) {
  const uid = String(universityId);
  const cid = String(courseId);
  const aid = String(assignmentId);
  const cleanExt = String(ext || '').replace(/[^a-zA-Z0-9.]/g, '');
  return `universities/${uid}/courses/${cid}/assignments/${aid}/${crypto.randomUUID()}${cleanExt}`;
}
