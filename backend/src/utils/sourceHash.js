import crypto from 'crypto';

/**
 * Computes a deterministic SHA-256 hash of the submitted code snapshot
 * so execution results are matched strictly to the exact submitted code.
 */
export function computeSourceHash({ programmingLanguage = 'PYTHON', files = [], sourceCode = '' }) {
  const normalizedLang = String(programmingLanguage || 'PYTHON').trim().toUpperCase();

  let payload;
  if (Array.isArray(files) && files.length > 0) {
    const normalizedFiles = files
      .map((f) => ({
        path: String(f.path || ''),
        content: String(f.content ?? ''),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
    payload = { programmingLanguage: normalizedLang, files: normalizedFiles };
  } else {
    payload = { programmingLanguage: normalizedLang, sourceCode: String(sourceCode ?? '') };
  }

  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
