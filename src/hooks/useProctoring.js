import { useState, useEffect, useRef, useCallback } from 'react';
import { examSessionService } from '../services/examSessionService';

function generateEventId(sessionId, type) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${type}_${crypto.randomUUID()}`;
  }
  return `${sessionId}_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useProctoring({
  sessionId,
  isActive = false,
  proctoringMode = 'BASIC',
  initialViolationCount = 0,
  violationLimit = 3,
  onViolationUpdate,
  onAutoSubmitted,
  onEventLogged,
}) {
  const [eventCounts, setEventCounts] = useState({
    tabHidden: 0,
    fullscreenExit: 0,
    disconnect: 0,
  });
  const [violationCount, setViolationCount] = useState(initialViolationCount);
  const [warningState, setWarningState] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const lastHiddenTimeRef = useRef(null);
  const lastStrikeIncidentAtRef = useRef(0);
  const hasEnteredFullscreenRef = useRef(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    setViolationCount(initialViolationCount);
  }, [initialViolationCount]);

  const logEvent = useCallback(
    async (type, durationMs = 0, metadata = {}, eventId = null) => {
      if (!sessionId || !isActive || proctoringMode === 'NONE' || autoSubmittedRef.current) {
        return null;
      }

      try {
        const res = await examSessionService.recordProctoringEvent(sessionId, {
          type,
          durationMs,
          metadata,
          eventId: eventId || generateEventId(sessionId, type),
        });

        if (type === 'TAB_HIDDEN' || type === 'TAB_SWITCH') {
          setEventCounts((prev) => ({ ...prev, tabHidden: prev.tabHidden + 1 }));
        } else if (type === 'FULLSCREEN_EXIT') {
          setEventCounts((prev) => ({ ...prev, fullscreenExit: prev.fullscreenExit + 1 }));
        } else if (type === 'NETWORK_DISCONNECTED') {
          setEventCounts((prev) => ({ ...prev, disconnect: prev.disconnect + 1 }));
        }

        if (typeof res?.integrityViolationCount === 'number') {
          setViolationCount(res.integrityViolationCount);
          if (res.countedAsStrike && res.warningLevel && res.warningLevel !== 'NONE') {
            setWarningState({
              level: res.warningLevel,
              message: res.warningMessage,
              count: res.integrityViolationCount,
              limit: res.violationLimit || violationLimit,
            });
          }
          if (onViolationUpdate) {
            onViolationUpdate(res);
          }
        }

        if (res?.autoSubmitted || res?.sessionStatus === 'AUTO_SUBMITTED') {
          autoSubmittedRef.current = true;
          if (onAutoSubmitted) {
            onAutoSubmitted(res);
          }
        }

        if (onEventLogged) onEventLogged(type, res);
        return res;
      } catch (err) {
        if (err?.status === 409) {
          autoSubmittedRef.current = true;
          if (onAutoSubmitted) {
            onAutoSubmitted({
              autoSubmitted: true,
              sessionStatus: 'AUTO_SUBMITTED',
              submissionReason: 'INTEGRITY_VIOLATION_LIMIT',
            });
          }
        }
        return null;
      }
    },
    [sessionId, isActive, proctoringMode, violationLimit, onViolationUpdate, onAutoSubmitted, onEventLogged]
  );

  useEffect(() => {
    if (!sessionId || !isActive || proctoringMode === 'NONE') return;

    const recordStrikeIncident = (type, metadata = {}) => {
      const now = Date.now();
      // Deduplicate overlapping visibilitychange + fullscreenchange from a single user action
      if (now - lastStrikeIncidentAtRef.current < 1200) {
        return;
      }
      lastStrikeIncidentAtRef.current = now;
      logEvent(type, 0, metadata, generateEventId(sessionId, type));
    };

    // 1. Visibility changes (tab switch / minimize)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenTimeRef.current = Date.now();
        recordStrikeIncident('TAB_HIDDEN', { visibilityState: 'hidden' });
      } else if (document.visibilityState === 'visible') {
        const duration = lastHiddenTimeRef.current ? Date.now() - lastHiddenTimeRef.current : 0;
        lastHiddenTimeRef.current = null;
        logEvent('TAB_VISIBLE', duration);
      }
    };

    // 2. Fullscreen changes (only count exit if fullscreen was previously entered)
    const handleFullscreenChange = () => {
      const activeFs = Boolean(document.fullscreenElement);
      setIsFullscreen(activeFs);
      if (activeFs) {
        hasEnteredFullscreenRef.current = true;
        logEvent('FULLSCREEN_ENTER');
      } else if (hasEnteredFullscreenRef.current) {
        recordStrikeIncident('FULLSCREEN_EXIT', { exitedAfterEntry: true });
      }
    };

    // 3. Online / Offline network events (telemetry only, not a strike)
    const handleOnline = () => {
      logEvent('NETWORK_RECONNECTED');
    };

    const handleOffline = () => {
      logEvent('NETWORK_DISCONNECTED');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [sessionId, isActive, proctoringMode, logEvent]);

  const enterFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        hasEnteredFullscreenRef.current = true;
        setIsFullscreen(true);
        return true;
      }
      return Boolean(document.fullscreenElement);
    } catch {
      return false;
    }
  }, []);

  const dismissWarning = useCallback(() => {
    setWarningState(null);
  }, []);

  return {
    eventCounts,
    violationCount,
    warningState,
    isFullscreen,
    logEvent,
    enterFullscreen,
    dismissWarning,
  };
}
