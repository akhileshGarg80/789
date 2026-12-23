import { Heart, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerBar } from './components/PlayerBar';
import { TopBar } from './components/TopBar';
import { TrackRow } from './components/TrackRow';
import { useMediaSession } from './hooks/useMediaSession';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import {
  loadLikedTracks,
  loadRecentSearches,
  saveLikedTracks,
  saveRecentSearches,
} from './lib/storage';
import {
  getFreshFeed,
  getSearchSuggestions,
  getSimilarRadio,
  loadCachedFeed,
  saveCachedFeed,
  searchSongs,
} from './lib/ytClient';
import { AppView, Track } from './types/music';

function ListSkeleton() {
  return (
    <div className="space-y-1">
      {Array.from({ length: 12 }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-3.5 px-3 py-2.5 animate-pulse">
          <div className="w-12 h-12 rounded-lg bg-zinc-800/80 shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-zinc-800/80" />
            <div className="h-3 w-2/5 rounded bg-zinc-800/50" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [activeView, setActiveView] = useState<AppView>('feed');
  // Instant 0ms initial feed from cache (if present), then refreshed fresh from YouTube
  const [feedTracks, setFeedTracks] = useState<Track[]>(() => loadCachedFeed());
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const seenFeedIdsRef = useRef<Set<string>>(new Set(loadCachedFeed().map((t) => t.id)));

  const [searchQuery, setSearchQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  const [likedTracks, setLikedTracks] = useState<Track[]>(() => loadLikedTracks());

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [history, setHistory] = useState<Track[]>([]);
  const [queue, setQueue] = useState<Track[]>([]);

  const currentTrackRef = useRef<Track | null>(null);
  const queueRef = useRef<Track[]>([]);
  const playedIdsRef = useRef<Set<string>>(new Set());
  const radioGenRef = useRef(0);
  const handleNextRef = useRef<() => void>(() => {});
  const handleUnavailableRef = useRef<() => void>(() => {});
  const consecutiveSkipsRef = useRef(0);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const player = useYouTubePlayer({
    containerId: 'yt-music-player',
    onEnded: () => handleNextRef.current(),
    onUnavailable: () => handleUnavailableRef.current(),
  });

  useEffect(() => {
    if (player.isPlaying) {
      consecutiveSkipsRef.current = 0;
    }
  }, [player.isPlaying]);

  // Direct frontend YouTube Music fresh feed loader
  const fetchFeed = useCallback(async (opts: { append: boolean; resetSeen?: boolean }) => {
    const { append, resetSeen } = opts;
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoadingFeed(true);
      setFeedError(null);
    }

    try {
      if (resetSeen && seenFeedIdsRef.current.size > 120) {
        seenFeedIdsRef.current = new Set(Array.from(seenFeedIdsRef.current).slice(-35));
      }

      const incoming = await getFreshFeed(seenFeedIdsRef.current);
      for (const t of incoming) seenFeedIdsRef.current.add(t.id);

      if (append) {
        setFeedTracks((prev) => {
          const existing = new Set(prev.map((t) => t.id));
          return [...prev, ...incoming.filter((t) => !existing.has(t.id))];
        });
      } else {
        setFeedTracks(incoming);
        saveCachedFeed(incoming);
        mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      if (!append) {
        setFeedTracks((prev) => {
          if (prev.length === 0) {
            setFeedError(err instanceof Error ? err.message : 'Unable to load songs.');
          }
          return prev;
        });
      }
    } finally {
      setIsLoadingFeed(false);
      setIsLoadingMore(false);
    }
  }, []);

  // Load fresh songs on mount (cached songs already visible in 0ms!)
  useEffect(() => {
    fetchFeed({ append: false, resetSeen: true });
  }, [fetchFeed]);

  // Infinite scroll on song list
  useEffect(() => {
    if (activeView !== 'feed' || isLoadingFeed || isLoadingMore) return;
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchFeed({ append: true });
        }
      },
      { rootMargin: '420px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeView, isLoadingFeed, isLoadingMore, fetchFeed]);

  // Fast live search suggestions directly from YouTube
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const list = await getSearchSuggestions(trimmed);
      if (!cancelled) setSuggestions(list);
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const runSearch = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    setActiveView('search');
    setSubmittedQuery(q);
    setIsSearching(true);
    setSearchError(null);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

    setRecentSearches((prev) => {
      const next = [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 6);
      saveRecentSearches(next);
      return next;
    });

    try {
      const tracks = await searchSongs(q);
      setSearchResults(tracks);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search right now.');
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Direct browser-side similar-song radio (RDAMVM)
  const fetchSimilarQueue = useCallback(async (seed: Track, append = false) => {
    const gen = ++radioGenRef.current;
    const tracks = await getSimilarRadio(seed, playedIdsRef.current);
    if (radioGenRef.current !== gen || tracks.length === 0) return;

    if (append) {
      setQueue((prev) => {
        const existing = new Set([seed.id, ...prev.map((t) => t.id)]);
        return [...prev, ...tracks.filter((t) => !existing.has(t.id))];
      });
    } else {
      setQueue(tracks.filter((t) => t.id !== seed.id));
    }
  }, []);

  const playTrack = useCallback(
    (track: Track) => {
      const prevTrack = currentTrackRef.current;
      if (prevTrack && prevTrack.id === track.id) {
        player.togglePlay();
        return;
      }

      if (prevTrack) {
        setHistory((h) => [prevTrack, ...h.filter((item) => item.id !== prevTrack.id)].slice(0, 30));
      }

      playedIdsRef.current.add(track.id);
      setCurrentTrack(track);
      player.loadVideo(track.id);

      setQueue([]);
      fetchSimilarQueue(track, false);
    },
    [player, fetchSimilarQueue]
  );

  const handleNext = useCallback(() => {
    const active = currentTrackRef.current;
    const currentQueue = queueRef.current;

    if (currentQueue.length > 0) {
      const [nextTrack, ...remaining] = currentQueue;
      if (active) {
        setHistory((h) => [active, ...h.filter((t) => t.id !== active.id)].slice(0, 30));
      }
      playedIdsRef.current.add(nextTrack.id);
      setCurrentTrack(nextTrack);
      setQueue(remaining);
      player.loadVideo(nextTrack.id);

      if (remaining.length < 5) {
        fetchSimilarQueue(nextTrack, true);
      }
      return;
    }

    if (active) {
      fetchSimilarQueue(active, false);
    }
  }, [player, fetchSimilarQueue]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  useEffect(() => {
    handleUnavailableRef.current = () => {
      if (consecutiveSkipsRef.current >= 3) return;
      consecutiveSkipsRef.current += 1;
      window.setTimeout(() => handleNextRef.current(), 250);
    };
  }, []);

  const handlePrev = useCallback(() => {
    if (player.currentTime > 4) {
      player.seekTo(0);
      return;
    }
    if (history.length > 0) {
      const [prevTrack, ...rest] = history;
      const active = currentTrackRef.current;
      setHistory(rest);
      if (active) setQueue((q) => [active, ...q]);
      setCurrentTrack(prevTrack);
      player.loadVideo(prevTrack.id);
    } else {
      player.seekTo(0);
    }
  }, [history, player]);

  const handleToggleLike = useCallback((track: Track) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
      saveLikedTracks(next);
      return next;
    });
  }, []);

  const handleFeedClick = useCallback(() => {
    setActiveView('feed');
    setSearchQuery('');
    fetchFeed({ append: false, resetSeen: true });
  }, [fetchFeed]);

  const handleRemoveRecentSearch = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((t) => t !== term);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  // Lock-screen & notification media controls (Play/Pause/Next/Prev/Seek)
  useMediaSession({
    currentTrack,
    isPlaying: player.isPlaying,
    currentTime: player.currentTime,
    duration: player.duration,
    onPlay: player.play,
    onPause: player.pause,
    onPrev: handlePrev,
    onNext: handleNext,
    onSeek: player.seekTo,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && currentTrackRef.current) {
        e.preventDefault();
        player.togglePlay();
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'm') {
        player.toggleMute();
      } else if (e.key.toLowerCase() === 'l' && currentTrackRef.current) {
        handleToggleLike(currentTrackRef.current);
      } else if (e.shiftKey && e.key.toLowerCase() === 'n') {
        handleNext();
      } else if (e.shiftKey && e.key.toLowerCase() === 'p') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, handleToggleLike, handleNext, handlePrev]);

  const displayedTracks =
    activeView === 'feed'
      ? feedTracks
      : activeView === 'search'
        ? searchResults
        : likedTracks;

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#09090b] text-zinc-50 overflow-hidden">
      <TopBar
        searchInputRef={searchInputRef}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSearchSubmit={runSearch}
        suggestions={suggestions}
        recentSearches={recentSearches}
        onClearRecentSearch={handleRemoveRecentSearch}
        activeView={activeView}
        onFeedClick={handleFeedClick}
        isRefreshingFeed={isLoadingFeed && activeView === 'feed'}
        likedCount={likedTracks.length}
        onLikedClick={() => {
          setActiveView('liked');
          mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main
        ref={mainScrollRef}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto vibe-scroll bg-[#09090b] px-2 sm:px-5 py-3"
      >
        <div className="max-w-3xl mx-auto pb-4">
          {activeView === 'search' && submittedQuery && !isSearching && (
            <p className="px-3 pb-2 text-[12.5px] text-zinc-500 truncate">
              Results for &ldquo;{submittedQuery}&rdquo;
            </p>
          )}

          {activeView === 'liked' && (
            <div className="px-3 pb-2 flex items-center justify-between">
              <p className="text-[13px] font-medium text-zinc-300">Liked songs</p>
              <span className="text-[12px] text-zinc-500 tabular-nums">{likedTracks.length}</span>
            </div>
          )}

          {((activeView === 'feed' && isLoadingFeed && feedTracks.length === 0) ||
            (activeView === 'search' && isSearching)) && <ListSkeleton />}

          {((activeView === 'feed' && feedError && !isLoadingFeed && feedTracks.length === 0) ||
            (activeView === 'search' && searchError && !isSearching)) && (
            <div className="py-16 text-center px-4">
              <p className="text-sm text-zinc-300 mb-3">
                {activeView === 'feed' ? feedError : searchError}
              </p>
              <button
                type="button"
                onClick={activeView === 'feed' ? handleFeedClick : () => runSearch(submittedQuery)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 text-zinc-950 text-sm font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}

          {activeView === 'liked' && likedTracks.length === 0 && (
            <div className="py-20 text-center px-4">
              <Heart className="w-7 h-7 text-zinc-600 mx-auto mb-2.5" />
              <p className="text-sm text-zinc-400">No liked songs yet</p>
            </div>
          )}

          {activeView === 'search' && !isSearching && !searchError && searchResults.length === 0 && (
            <div className="py-20 text-center px-4">
              <p className="text-sm text-zinc-400">No songs found</p>
            </div>
          )}

          {!((activeView === 'feed' && isLoadingFeed && feedTracks.length === 0) ||
            (activeView === 'search' && isSearching)) &&
            displayedTracks.length > 0 && (
              <div className="space-y-0.5">
                {displayedTracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={player.isPlaying}
                    isLiked={likedIds.has(track.id)}
                    onPlay={playTrack}
                    onToggleLike={handleToggleLike}
                  />
                ))}
              </div>
            )}

          {activeView === 'feed' && feedTracks.length > 0 && (
            <div ref={sentinelRef} className="py-5 flex justify-center">
              {isLoadingMore ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#1ed760]" />
              ) : (
                <button
                  type="button"
                  onClick={() => fetchFeed({ append: true })}
                  className="text-[13px] text-zinc-500 hover:text-zinc-200 px-4 py-2 transition-colors cursor-pointer"
                >
                  Load more songs
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Embedded YouTube audio engine tucked cleanly behind the bottom player bar */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 left-0 w-[200px] h-[112px] pointer-events-none overflow-hidden z-0 opacity-100"
      >
        <div id="yt-music-player" className="w-full h-full" />
      </div>

      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        isMuted={player.isMuted}
        isLiked={currentTrack ? likedIds.has(currentTrack.id) : false}
        errorMsg={player.errorMsg}
        onTogglePlay={player.togglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeekPreview={player.previewSeek}
        onSeekCommit={player.seekTo}
        onVolumeChange={player.setVolume}
        onToggleMute={player.toggleMute}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
      />
    </div>
  );
}
