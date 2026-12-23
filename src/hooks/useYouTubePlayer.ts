import { useCallback, useEffect, useRef, useState } from 'react';
import { loadVolume, saveVolume } from '../lib/storage';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') prevCallback();
      resolve();
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface UseYouTubePlayerOptions {
  containerId: string;
  onEnded: () => void;
  onUnavailable: () => void;
}

export function useYouTubePlayer({
  containerId,
  onEnded,
  onUnavailable,
}: UseYouTubePlayerOptions) {
  const playerRef = useRef<any>(null);
  const pendingVideoRef = useRef<string | null>(null);
  const onEndedRef = useRef(onEnded);
  const onUnavailableRef = useRef(onUnavailable);
  const isSeekingRef = useRef(false);
  const volumeRef = useRef<number>(loadVolume());
  const userMutedRef = useRef(false);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState<number>(() => volumeRef.current);
  const [isMuted, setIsMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  }, [onUnavailable]);

  // Mount YouTube IFrame Player into container
  useEffect(() => {
    let destroyed = false;

    loadYouTubeIframeApi().then(() => {
      if (destroyed) return;
      const el = document.getElementById(containerId);
      if (!el || playerRef.current) return;

      playerRef.current = new window.YT.Player(containerId, {
        height: '100%',
        width: '100%',
        host: 'https://www.youtube.com',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          enablejsapi: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          mute: 0,
          origin: window.location.origin,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: (event: any) => {
            if (destroyed) return;
            setIsReady(true);
            try {
              const iframe = event.target?.getIframe?.();
              if (iframe) {
                iframe.setAttribute(
                  'allow',
                  'autoplay; encrypted-media; fullscreen; picture-in-picture'
                );
              }
            } catch {
              // Ignore
            }
            const initialVol = volumeRef.current > 0 ? volumeRef.current : 100;
            try {
              if (!userMutedRef.current) {
                event.target.unMute();
                event.target.setVolume(initialVol);
              }
            } catch {
              // Ignore
            }
            if (pendingVideoRef.current) {
              const id = pendingVideoRef.current;
              pendingVideoRef.current = null;
              event.target.loadVideoById({ videoId: id, startSeconds: 0 });
            }
          },
          onStateChange: (event: any) => {
            if (destroyed) return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (event.data === YTState.PLAYING) {
              setIsPlaying(true);
              setIsBuffering(false);
              setErrorMsg(null);
              try {
                if (!userMutedRef.current) {
                  if (event.target.isMuted?.()) event.target.unMute();
                  const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
                  if ((event.target.getVolume?.() ?? 0) === 0) {
                    event.target.setVolume(targetVol);
                  }
                }
                setIsMuted(Boolean(event.target.isMuted?.()));
              } catch {
                // Ignore
              }
              const d = event.target?.getDuration?.();
              if (Number.isFinite(d) && d > 0) setDuration(d);
            } else if (event.data === YTState.PAUSED) {
              setIsPlaying(false);
              setIsBuffering(false);
            } else if (event.data === YTState.BUFFERING) {
              setIsBuffering(true);
            } else if (event.data === YTState.ENDED) {
              setIsPlaying(false);
              setIsBuffering(false);
              onEndedRef.current();
            }
          },
          onError: (event: any) => {
            if (destroyed) return;
            setIsBuffering(false);
            setIsPlaying(false);
            const code = event?.data;
            if (code === 101 || code === 150 || code === 100 || code === 2) {
              setErrorMsg('Track unavailable for embed — skipping to next similar song.');
              onUnavailableRef.current();
            } else {
              setErrorMsg('Playback error on this track.');
            }
          },
        },
      });
    });

    return () => {
      destroyed = true;
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
    };
  }, [containerId]);

  // Smooth playback progress ticker
  useEffect(() => {
    if (!isPlaying || !playerRef.current) return;
    const interval = window.setInterval(() => {
      if (isSeekingRef.current) return;
      try {
        const t = playerRef.current?.getCurrentTime?.();
        const d = playerRef.current?.getDuration?.();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // Ignore polling error
      }
    }, 350);
    return () => window.clearInterval(interval);
  }, [isPlaying]);

  const ensureAudible = useCallback(() => {
    if (!playerRef.current || userMutedRef.current) return;
    try {
      const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
      playerRef.current.unMute?.();
      playerRef.current.setVolume?.(targetVol);
      setIsMuted(false);
    } catch {
      // Ignore
    }
  }, []);

  const loadVideo = useCallback((videoId: string) => {
    setErrorMsg(null);
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(true);
    if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
      try {
        ensureAudible();
        playerRef.current.loadVideoById({ videoId, startSeconds: 0 });
      } catch {
        pendingVideoRef.current = videoId;
      }
    } else {
      pendingVideoRef.current = videoId;
    }
  }, [ensureAudible]);

  const play = useCallback(() => {
    try {
      ensureAudible();
      playerRef.current?.playVideo?.();
    } catch {
      // Ignore
    }
  }, [ensureAudible]);

  const pause = useCallback(() => {
    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // Ignore
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (!playerRef.current) return;
    try {
      const state = playerRef.current.getPlayerState?.();
      if (state === window.YT?.PlayerState?.PLAYING) {
        playerRef.current.pauseVideo();
      } else {
        ensureAudible();
        playerRef.current.playVideo();
      }
    } catch {
      // Ignore
    }
  }, [ensureAudible]);

  const seekTo = useCallback((seconds: number) => {
    isSeekingRef.current = false;
    setCurrentTime(seconds);
    try {
      playerRef.current?.seekTo?.(seconds, true);
    } catch {
      // Ignore
    }
  }, []);

  const previewSeek = useCallback((seconds: number) => {
    isSeekingRef.current = true;
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    saveVolume(clamped);
    if (clamped > 0 && (isMuted || userMutedRef.current)) {
      userMutedRef.current = false;
      setIsMuted(false);
      try {
        playerRef.current?.unMute?.();
      } catch {
        // Ignore
      }
    }
    try {
      playerRef.current?.setVolume?.(clamped);
    } catch {
      // Ignore
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    if (!playerRef.current) return;
    try {
      if (isMuted) {
        userMutedRef.current = false;
        const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
        playerRef.current.unMute();
        playerRef.current.setVolume(targetVol);
        if (volumeRef.current === 0) {
          volumeRef.current = 100;
          setVolumeState(100);
          saveVolume(100);
        }
        setIsMuted(false);
      } else {
        userMutedRef.current = true;
        playerRef.current.mute();
        setIsMuted(true);
      }
    } catch {
      // Ignore
    }
  }, [isMuted]);

  return {
    isReady,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    errorMsg,
    loadVideo,
    play,
    pause,
    togglePlay,
    seekTo,
    previewSeek,
    setVolume,
    toggleMute,
  };
}
