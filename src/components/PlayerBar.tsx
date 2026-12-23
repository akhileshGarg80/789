import {
  Heart,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../lib/format';
import { Track } from '../types/music';
import { CoverArt } from './CoverArt';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLiked: boolean;
  errorMsg: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekPreview: (sec: number) => void;
  onSeekCommit: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
}

export function PlayerBar({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  isMuted,
  isLiked,
  errorMsg,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekPreview,
  onSeekCommit,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
}: PlayerBarProps) {
  const effectiveDuration = duration > 0 ? duration : currentTrack?.durationSec || 0;
  const progressPct =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;
  const displayVol = isMuted ? 0 : volume;
  const VolumeIcon = displayVol === 0 ? VolumeX : displayVol < 50 ? Volume1 : Volume2;

  return (
    <footer className="shrink-0 z-40 bg-[#111115]/98 backdrop-blur-lg border-t border-white/[0.08] relative select-none">
      {/* Interactive seek bar across the top edge (works on both mobile & desktop) */}
      <div className="relative h-3 -mt-1.5 flex items-center group/slider px-0">
        <div className="w-full h-[3px] bg-white/12 overflow-hidden">
          <div
            className="h-full bg-[#1ed760] transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={effectiveDuration || 100}
          step={0.5}
          value={Math.min(currentTime, effectiveDuration || 100)}
          disabled={!currentTrack || effectiveDuration <= 0}
          onChange={(e) => onSeekPreview(Number(e.target.value))}
          onMouseUp={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          aria-label="Seek track position"
          className="vibe-slider absolute inset-0 w-full h-full disabled:cursor-not-allowed"
        />
      </div>

      <div className="max-w-3xl mx-auto h-[66px] sm:h-[72px] px-3 sm:px-5 flex items-center gap-2.5 sm:gap-4">
        {/* Track cover & metadata */}
        {currentTrack ? (
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
              <CoverArt src={currentTrack.thumbnail} alt={currentTrack.title} iconSize={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-zinc-50 truncate leading-snug">
                {currentTrack.title}
              </p>
              <p className="text-[12px] text-zinc-400 truncate tabular-nums">
                {errorMsg ||
                  `${currentTrack.artist}${
                    effectiveDuration > 0
                      ? ` · ${formatTime(currentTime)} / ${formatTime(effectiveDuration)}`
                      : ''
                  }`}
              </p>
            </div>
          </div>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] text-zinc-400 truncate">Tap any song to play</p>
          </div>
        )}

        {/* Inline playback controls — nothing opens separately */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {currentTrack && (
            <button
              type="button"
              onClick={onToggleLike}
              aria-label={isLiked ? 'Remove from Liked' : 'Save to Liked'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isLiked ? 'text-[#1ed760]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-[#1ed760]' : ''}`} strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            onClick={onPrev}
            disabled={!currentTrack}
            aria-label="Previous track"
            className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center text-zinc-300 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4.5 h-4.5 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!currentTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-white text-zinc-950 hover:scale-105 active:scale-95 disabled:opacity-30 disabled:hover:scale-100 flex items-center justify-center transition-transform cursor-pointer"
          >
            {isBuffering ? (
              <Loader2 className="w-4.5 h-4.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4.5 h-4.5 fill-zinc-950" />
            ) : (
              <Play className="w-4.5 h-4.5 fill-zinc-950 translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!currentTrack}
            aria-label="Next similar song"
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-200 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4.5 h-4.5 fill-current" />
          </button>

          {/* Desktop volume */}
          <div className="hidden md:flex items-center gap-1.5 w-24 ml-1 group/slider">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <VolumeIcon className="w-4 h-4" />
            </button>
            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-zinc-100 group-hover/slider:bg-[#1ed760] transition-colors"
                  style={{ width: `${displayVol}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={displayVol}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="vibe-slider absolute inset-0 w-full h-full"
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
