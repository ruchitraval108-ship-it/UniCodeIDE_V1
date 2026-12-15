/**
 * Combines workspace HTML, CSS, and JS files into a single self-contained
 * document for sandboxed iframe preview.
 */
export function buildWebPreviewDocument(files = [], activeFilePath = '') {
  if (!Array.isArray(files) || files.length === 0) return null;

  const isHtml = (p = '') => /\.(html?|htm)$/i.test(p);
  const htmlFile =
    (isHtml(activeFilePath) && files.find((f) => f.path === activeFilePath)) ||
    files.find((f) => /(^|\/)index\.html?$/i.test(f.path || '')) ||
    files.find((f) => isHtml(f.path));

  if (!htmlFile) return null;

  const normalizeRef = (ref = '') => ref.replace(/^\.\//, '').replace(/^\//, '').trim();
  const findFile = (ref) => {
    const clean = normalizeRef(ref);
    return files.find(
      (f) => f.path === clean || f.name === clean || (f.path && f.path.endsWith(`/${clean}`))
    );
  };

  let html = htmlFile.content || '';

  // Inline local <link rel="stylesheet" href="..."> tags
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (fullTag, href) => {
      if (/^https?:\/\//i.test(href)) return fullTag;
      const cssFile = findFile(href);
      return cssFile ? `<style>\n${cssFile.content || ''}\n</style>` : fullTag;
    }
  );

  // Inline local <script src="..."></script> tags
  html = html.replace(
    /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (fullTag, src) => {
      if (/^https?:\/\//i.test(src)) return fullTag;
      const jsFile = findFile(src);
      return jsFile ? `<script>\n${jsFile.content || ''}\n</script>` : fullTag;
    }
  );

  return html;
}
