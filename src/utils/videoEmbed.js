const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);

const VIMEO_HOSTS = new Set([
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID_REGEX = /^\d{5,15}$/;

/**
 * Parse an external video URL and return a safe embed descriptor ONLY for
 * recognized YouTube or Vimeo video URLs. Returns null for arbitrary or unsafe URLs.
 */
export function parseSafeExternalVideo(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  if (YOUTUBE_HOSTS.has(host)) {
    let videoId = null;
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/').filter(Boolean)[1] || null;
    }

    if (videoId && YOUTUBE_ID_REGEX.test(videoId)) {
      return {
        provider: 'youtube',
        videoId,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      };
    }
    return null;
  }

  if (VIMEO_HOSTS.has(host)) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    const candidate = host === 'player.vimeo.com' && segments[0] === 'video' ? segments[1] : segments[0];
    if (candidate && VIMEO_ID_REGEX.test(candidate)) {
      return {
        provider: 'vimeo',
        videoId: candidate,
        embedUrl: `https://player.vimeo.com/video/${candidate}`,
      };
    }
    return null;
  }

  return null;
}

export function isSafeHttpExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
