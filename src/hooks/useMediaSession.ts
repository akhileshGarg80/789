import { useEffect, useRef } from 'react';
import { Track } from '../types/music';

interface UseMediaSessionOptions {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
}

export function useMediaSession({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onSeek,
}: UseMediaSessionOptions) {
  const timeRef = useRef(currentTime);
  const durationRef = useRef(duration);
  const callbacksRef = useRef({ onPlay, onPause, onPrev, onNext, onSeek });

  useEffect(() => {
    timeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    callbacksRef.current = { onPlay, onPause, onPrev, onNext, onSeek };
  }, [onPlay, onPause, onPrev, onNext, onSeek]);

  // Lock-screen & notification metadata (title, artist, album art)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    try {
      const artwork: MediaImage[] = [];
      if (currentTrack.thumbnail && currentTrack.thumbnail.startsWith('https://')) {
        artwork.push(
          { src: currentTrack.thumbnail, sizes: '240x240', type: 'image/jpeg' },
          { src: currentTrack.thumbnail, sizes: '512x512', type: 'image/jpeg' }
        );
      }
      artwork.push({
        src: `https://i.ytimg.com/vi/${currentTrack.id}/hqdefault.jpg`,
        sizes: '480x360',
        type: 'image/jpeg',
      });

      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: 'VibeTube',
        artwork,
      });
    } catch {
      // Ignore browsers with partial MediaMetadata support
    }
  }, [currentTrack]);

  // Keep lock-screen playback state synced
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = !currentTrack
        ? 'none'
        : isPlaying
          ? 'playing'
          : 'paused';
    } catch {
      // Ignore
    }
  }, [currentTrack, isPlaying]);

  // Register lock-screen / Bluetooth / notification controls once
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    const safeSet = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this browser
      }
    };

    safeSet('play', () => callbacksRef.current.onPlay());
    safeSet('pause', () => callbacksRef.current.onPause());
    safeSet('previoustrack', () => callbacksRef.current.onPrev());
    safeSet('nexttrack', () => callbacksRef.current.onNext());
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        callbacksRef.current.onSeek(Math.max(0, details.seekTime));
      }
    });
    safeSet('seekbackward', (details) => {
      const skip = details.seekOffset || 10;
      callbacksRef.current.onSeek(Math.max(0, timeRef.current - skip));
    });
    safeSet('seekforward', (details) => {
      const skip = details.seekOffset || 10;
      const limit = durationRef.current > 0 ? durationRef.current : timeRef.current + skip;
      callbacksRef.current.onSeek(Math.min(limit, timeRef.current + skip));
    });

    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('previoustrack', null);
      safeSet('nexttrack', null);
      safeSet('seekto', null);
      safeSet('seekbackward', null);
      safeSet('seekforward', null);
    };
  }, []);

  // Sync live progress bar on lock-screen media card
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (typeof ms.setPositionState !== 'function' || !currentTrack) return;

    const effectiveDuration = duration > 0 ? duration : currentTrack.durationSec || 0;
    if (effectiveDuration <= 0) return;

    try {
      ms.setPositionState({
        duration: effectiveDuration,
        playbackRate: 1,
        position: Math.max(0, Math.min(effectiveDuration, currentTime)),
      });
    } catch {
      // Ignore invalid position values
    }
  }, [currentTrack, currentTime, duration]);
}
