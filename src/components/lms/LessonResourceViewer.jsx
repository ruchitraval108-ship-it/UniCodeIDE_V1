import React, { useState, useEffect, useRef, useCallback } from 'react';
import { lmsService } from '../../services/lmsService';
import { parseSafeExternalVideo, isSafeHttpExternalUrl } from '../../utils/videoEmbed';
import { Button } from '../ui/Button';
import {
  X,
  Download,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  FileText,
  Video,
  Code2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

const TEXT_CODE_EXTENSIONS = new Set([
  '.txt',
  '.py',
  '.js',
  '.ts',
  '.java',
  '.cpp',
  '.c',
  '.html',
  '.css',
  '.json',
]);

function getExtension(filename = '') {
  const name = String(filename || '').toLowerCase();
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx) : '';
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toFriendlyError(err) {
  if (!err) return 'Unable to load this resource.';
  if (err.status === 401) return 'Your session has expired. Please sign in again.';
  if (err.status === 403) return 'You do not have permission to access this resource.';
  if (err.status === 404) return 'This learning resource or its file is currently unavailable.';
  if (err.status === 503) return 'File storage service is temporarily unavailable. Please try again shortly.';
  return err.message || 'Unable to load this resource.';
}

export function LessonResourceViewer({
  lessonId,
  resource,
  onClose,
  fetchDownloadUrl,
  fetchContent,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [signedUrl, setSignedUrl] = useState(null);
  const [codeContent, setCodeContent] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const videoRef = useRef(null);
  const resumeStateRef = useRef({ time: 0, shouldPlay: false });
  const refreshTimerRef = useRef(null);
  const retriedOnErrorRef = useRef(false);

  const ext = getExtension(resource?.originalName);
  const isUploaded = Boolean(resource?.hasUploadedFile || resource?.storageKey);
  const isPdf =
    resource?.type === 'PDF' ||
    ext === '.pdf' ||
    resource?.mimeType === 'application/pdf';
  const isVideo =
    resource?.type === 'VIDEO' ||
    ext === '.mp4' ||
    ext === '.webm' ||
    String(resource?.mimeType || '').startsWith('video/');
  const isUploadedCode = isUploaded && TEXT_CODE_EXTENSIONS.has(ext);
  const externalVideo = !isUploaded && resource?.url ? parseSafeExternalVideo(resource.url) : null;

  const clearRefreshTimer = () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  };

  const fetchSignedPreviewUrl = useCallback(
    async ({ preserveVideoPosition = false } = {}) => {
      if (!resource?._id || (!lessonId && !fetchDownloadUrl)) return;
      clearRefreshTimer();

      if (preserveVideoPosition && videoRef.current) {
        resumeStateRef.current = {
          time: videoRef.current.currentTime || 0,
          shouldPlay: !videoRef.current.paused,
        };
      }

      try {
        setLoading(true);
        setError(null);
        const res = fetchDownloadUrl
          ? await fetchDownloadUrl(resource._id, { inline: true })
          : await lmsService.getLessonResourceDownloadUrl(lessonId, resource._id, {
              inline: true,
            });
        setSignedUrl(res.downloadUrl);

        const ttlSeconds = Number(res.expiresIn) || 300;
        const refreshInMs = Math.max(15000, (ttlSeconds - 30) * 1000);
        refreshTimerRef.current = setTimeout(() => {
          fetchSignedPreviewUrl({ preserveVideoPosition: isVideo });
        }, refreshInMs);
      } catch (err) {
        setError(toFriendlyError(err));
      } finally {
        setLoading(false);
      }
    },
    [lessonId, resource?._id, isVideo, fetchDownloadUrl]
  );

  const fetchCodeContent = useCallback(async () => {
    if (!resource?._id || (!lessonId && !fetchContent)) return;
    try {
      setLoading(true);
      setError(null);
      const res = fetchContent
        ? await fetchContent(resource._id)
        : await lmsService.getLessonResourceContent(lessonId, resource._id);
      setCodeContent(res.content ?? '');
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [lessonId, resource?._id, fetchContent]);

  useEffect(() => {
    retriedOnErrorRef.current = false;
    setSignedUrl(null);
    setCodeContent(null);
    setError(null);
    resumeStateRef.current = { time: 0, shouldPlay: false };

    if (!resource) return undefined;

    if (isUploaded) {
      if (isUploadedCode) {
        fetchCodeContent();
      } else if (isPdf || isVideo) {
        fetchSignedPreviewUrl();
      }
    }

    return () => {
      clearRefreshTimer();
    };
  }, [resource, isUploaded, isUploadedCode, isPdf, isVideo, fetchCodeContent, fetchSignedPreviewUrl]);

  const handleDownload = async () => {
    if (!isUploaded) {
      if (isSafeHttpExternalUrl(resource?.url)) {
        window.open(resource.url, '_blank', 'noopener,noreferrer');
      }
      return;
    }

    try {
      setDownloading(true);
      setError(null);
      const res = fetchDownloadUrl
        ? await fetchDownloadUrl(resource._id, { inline: false })
        : await lmsService.getLessonResourceDownloadUrl(lessonId, resource._id, {
            inline: false,
          });
      const anchor = document.createElement('a');
      anchor.href = res.downloadUrl;
      anchor.download = res.originalName || resource.originalName || resource.title || 'resource';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err) {
      setError(toFriendlyError(err));
    } finally {
      setDownloading(false);
    }
  };

  const handleVideoLoadedMetadata = () => {
    if (videoRef.current && resumeStateRef.current.time > 0) {
      videoRef.current.currentTime = resumeStateRef.current.time;
      if (resumeStateRef.current.shouldPlay) {
        videoRef.current.play().catch(() => {});
      }
      resumeStateRef.current = { time: 0, shouldPlay: false };
    }
  };

  const handleVideoError = () => {
    if (!retriedOnErrorRef.current) {
      retriedOnErrorRef.current = true;
      fetchSignedPreviewUrl({ preserveVideoPosition: true });
      return;
    }
    setError('Video playback failed. The media format may be unsupported or the link may have expired.');
  };

  const handleCopyCode = (text) => {
    navigator.clipboard.writeText(text || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!resource) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={resource.title}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-card border border-border rounded-xl shadow-2xl overflow-hidden animate-fade-up">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isVideo ? (
                <Video className="w-4 h-4 text-primary shrink-0" />
              ) : isUploadedCode || resource.type === 'CODE' ? (
                <Code2 className="w-4 h-4 text-primary shrink-0" />
              ) : (
                <FileText className="w-4 h-4 text-primary shrink-0" />
              )}
              <h3 className="font-semibold text-sm text-foreground truncate">{resource.title}</h3>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase shrink-0">
                {resource.type || 'RESOURCE'}
              </span>
              {resource.originalName && (
                <span className="text-[11px] font-mono text-muted-foreground truncate hidden sm:inline">
                  {resource.originalName}
                  {resource.fileSize ? ` (${formatBytes(resource.fileSize)})` : ''}
                </span>
              )}
            </div>
            {resource.description && (
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{resource.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isUploaded && (isPdf || isVideo) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchSignedPreviewUrl({ preserveVideoPosition: isVideo })}
                disabled={loading}
                className="gap-1.5 text-xs h-8"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh Link</span>
              </Button>
            )}
            {(isUploaded || isSafeHttpExternalUrl(resource.url)) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={downloading}
                className="gap-1.5 text-xs h-8"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? 'Preparing...' : isUploaded ? 'Download' : 'Open Link'}</span>
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              aria-label="Close resource viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-muted/10">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
              <p className="text-xs font-mono">Loading authorized resource...</p>
            </div>
          )}

          {!loading && error && (
            <div className="p-6 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive space-y-3 max-w-lg mx-auto my-8">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Unable to Load Resource</p>
                  <p className="text-xs leading-relaxed">{error}</p>
                </div>
              </div>
              {isUploaded && (
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => (isUploadedCode ? fetchCodeContent() : fetchSignedPreviewUrl())}
                  >
                    Try Again
                  </Button>
                  <Button type="button" size="sm" onClick={handleDownload} disabled={downloading}>
                    Download File
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* PDF Viewer */}
          {!loading && !error && isPdf && (signedUrl || (!isUploaded && isSafeHttpExternalUrl(resource.url))) && (
            <div className="space-y-3">
              <iframe
                title={resource.title}
                src={`${signedUrl || resource.url}#toolbar=1&navpanes=1&view=FitH`}
                className="w-full h-[68vh] rounded-lg border border-border bg-background"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Use the viewer toolbar for page navigation and zoom.</span>
                <div className="flex items-center gap-3">
                  <a
                    href={signedUrl || resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open in New Tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Uploaded HTML5 Video Player */}
          {!loading && !error && isVideo && isUploaded && signedUrl && (
            <div className="space-y-3">
              <video
                ref={videoRef}
                key={signedUrl}
                src={signedUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={handleVideoLoadedMetadata}
                onError={handleVideoError}
                className="w-full max-h-[68vh] rounded-lg border border-border bg-black"
              >
                Your browser does not support HTML5 video playback.
              </video>
              <p className="text-[11px] text-muted-foreground">
                Playback uses an authorized short-lived link that refreshes automatically during viewing.
              </p>
            </div>
          )}

          {/* Safe External Video Embed (YouTube / Vimeo only) */}
          {!loading && !error && !isUploaded && externalVideo && (
            <div className="aspect-video w-full rounded-lg overflow-hidden border border-border bg-black">
              <iframe
                title={resource.title}
                src={externalVideo.embedUrl}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          )}

          {/* Rejected arbitrary external video URL */}
          {!loading && !error && !isUploaded && isVideo && !externalVideo && (
            <div className="p-6 rounded-lg border border-border bg-card text-center space-y-3 max-w-md mx-auto my-8">
              <Video className="w-8 h-8 text-muted-foreground mx-auto opacity-60" />
              <p className="text-sm font-medium text-foreground">Inline Embed Unavailable</p>
              <p className="text-xs text-muted-foreground">
                Only recognized YouTube and Vimeo links are embedded inline for security.
              </p>
              {isSafeHttpExternalUrl(resource.url) && (
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                >
                  <span>Open Video Externally</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Uploaded Programming Example Source Viewer */}
          {!loading && !error && isUploadedCode && codeContent !== null && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                <span>
                  {resource.originalName} • {(resource.language || 'code').toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(codeContent)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg border border-border bg-background text-xs font-mono text-foreground overflow-x-auto max-h-[62vh] leading-relaxed">
                <code>{codeContent}</code>
              </pre>
            </div>
          )}

          {/* Inline CODE Snippet */}
          {!loading && !error && !isUploaded && resource.codeSnippet && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                <span>{(resource.language || 'code').toUpperCase()}</span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(resource.codeSnippet)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg border border-border bg-background text-xs font-mono text-foreground overflow-x-auto max-h-[62vh] leading-relaxed">
                <code>{resource.codeSnippet}</code>
              </pre>
            </div>
          )}

          {/* Other Uploaded Document (e.g. .doc/.docx) */}
          {!loading && !error && isUploaded && !isPdf && !isVideo && !isUploadedCode && (
            <div className="p-8 rounded-lg border border-border bg-card text-center space-y-3 max-w-md mx-auto my-8">
              <FileText className="w-10 h-10 text-primary mx-auto opacity-80" />
              <p className="text-sm font-semibold text-foreground">{resource.originalName || resource.title}</p>
              <p className="text-xs text-muted-foreground">
                Inline browser preview is not available for this file format. Download the file to view it locally.
              </p>
              <Button type="button" size="sm" onClick={handleDownload} disabled={downloading} className="gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? 'Preparing...' : 'Download File'}</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
