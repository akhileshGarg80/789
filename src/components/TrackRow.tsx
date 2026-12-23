import { Heart, Play } from 'lucide-react';
import { Track } from '../types/music';
import { CoverArt } from './CoverArt';

interface TrackRowProps {
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
}

export function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isLiked,
  onPlay,
  onToggleLike,
}: TrackRowProps) {
  return (
    <div
      onClick={() => onPlay(track)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlay(track);
        }
      }}
      className={`group flex items-center gap-3.5 px-3 sm:px-3.5 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760] ${
        isCurrent ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
      }`}
    >
      {/* Square Cover Art with inline active/hover state */}
      <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-zinc-900">
        <CoverArt src={track.thumbnail} alt={track.title} iconSize={18} />
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity duration-150 ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <div className="flex items-end gap-[2.5px] h-4" aria-label="Playing">
              <span className="w-[3px] h-full bg-[#1ed760] rounded-full vibe-eq-bar" />
              <span className="w-[3px] h-full bg-[#1ed760] rounded-full vibe-eq-bar" />
              <span className="w-[3px] h-full bg-[#1ed760] rounded-full vibe-eq-bar" />
            </div>
          ) : isCurrent ? (
            <Play className="w-4.5 h-4.5 text-[#1ed760] fill-[#1ed760] translate-x-[0.5px]" />
          ) : (
            <Play className="w-4.5 h-4.5 text-white fill-white translate-x-[0.5px]" />
          )}
        </div>
      </div>

      {/* Song Title + Artist & Duration */}
      <div className="min-w-0 flex-1">
        <p
          className={`text-[15px] font-medium leading-snug truncate ${
            isCurrent ? 'text-[#1ed760]' : 'text-zinc-100'
          }`}
        >
          {track.title}
        </p>
        <p className="text-[13px] text-zinc-400 truncate mt-0.5 tabular-nums">
          {track.artist}
          {track.duration ? ` · ${track.duration}` : ''}
        </p>
      </div>

      {/* Clean inline Like toggle */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleLike(track);
        }}
        aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          isLiked ? 'text-[#1ed760]' : 'text-zinc-500 hover:text-zinc-200'
        }`}
      >
        <Heart className={`w-[18px] h-[18px] ${isLiked ? 'fill-[#1ed760]' : ''}`} strokeWidth={1.9} />
      </button>
    </div>
  );
}
