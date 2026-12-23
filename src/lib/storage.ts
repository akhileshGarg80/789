import { Track } from '../types/music';

const LIKED_KEY = 'vibetube_liked_tracks_v1';
const RECENT_KEY = 'vibetube_recent_tracks_v1';
const VOLUME_KEY = 'vibetube_volume_v2';
const RECENT_SEARCHES_KEY = 'vibetube_recent_searches_v1';

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadLikedTracks(): Track[] {
  const data = safeParse<Track[]>(localStorage.getItem(LIKED_KEY), []);
  return Array.isArray(data) ? data.filter((t) => t && typeof t.id === 'string') : [];
}

export function saveLikedTracks(tracks: Track[]): void {
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify(tracks.slice(0, 200)));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadRecentTracks(): Track[] {
  const data = safeParse<Track[]>(localStorage.getItem(RECENT_KEY), []);
  return Array.isArray(data) ? data.filter((t) => t && typeof t.id === 'string') : [];
}

export function saveRecentTracks(tracks: Track[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(tracks.slice(0, 40)));
  } catch {
    // Ignore
  }
}

export function loadVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored === null || stored.trim() === '') return 100;
    const raw = Number(stored);
    if (!Number.isFinite(raw) || raw < 0 || raw > 100) return 100;
    return Math.round(raw);
  } catch {
    return 100;
  }
}

export function saveVolume(vol: number): void {
  try {
    localStorage.setItem(VOLUME_KEY, String(Math.max(0, Math.min(100, Math.round(vol)))));
  } catch {
    // Ignore
  }
}

export function loadRecentSearches(): string[] {
  const data = safeParse<string[]>(localStorage.getItem(RECENT_SEARCHES_KEY), []);
  return Array.isArray(data) ? data.filter((s) => typeof s === 'string').slice(0, 6) : [];
}

export function saveRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, 6)));
  } catch {
    // Ignore
  }
}
