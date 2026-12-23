export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: string;
  durationSec: number;
  thumbnail: string;
  meta?: string;
  category?: string;
}

export type FeedMood =
  | 'all'
  | 'hindi'
  | 'punjabi'
  | 'global'
  | 'hiphop'
  | 'romantic'
  | 'chill'
  | 'workout'
  | 'retro';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppView = 'feed' | 'search' | 'liked';

export interface MoodOption {
  id: FeedMood;
  label: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { id: 'all', label: 'For You' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'punjabi', label: 'Punjabi' },
  { id: 'global', label: 'Global Pop' },
  { id: 'hiphop', label: 'Hip-Hop' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'chill', label: 'Chill' },
  { id: 'workout', label: 'Workout' },
  { id: 'retro', label: 'Retro' },
];
