import { formatTime } from './format';
import { Track } from '../types/music';

const PIPED_INSTANCES = [
  'https://pipedapi.ducks.party',
  'https://pipedapi.tokhmi.xyz',
];

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const FEED_CACHE_KEY = 'vibetube_cached_feed_v2';

const FRESH_QUERY_POOL = [
  'latest hindi songs',
  'new bollywood hits',
  'trending punjabi songs',
  'viral hindi songs',
  'arijit singh new songs',
  'new english pop hits',
  'top romantic hindi songs',
  'hot hits india',
  'fresh indie hindi songs',
  'diljit dosanjh karan aujla hits',
  'new punjabi hits',
  'popular party songs hindi',
];

const searchCache = new Map<string, Track[]>();
const radioCache = new Map<string, Track[]>();

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cleanArtist(name: string | undefined): string {
  if (!name) return 'YouTube Music';
  return name.replace(/\s*-\s*Topic$/i, '').trim() || 'YouTube Music';
}

function extractVideoId(url: string | undefined): string | null {
  if (!url) return null;
  const match = url.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  return match && VIDEO_ID_RE.test(match[1]) ? match[1] : null;
}

function resolveFastThumb(rawThumb: string | undefined, videoId: string): string {
  const fallback = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  if (!rawThumb) return fallback;
  try {
    const parsed = new URL(rawThumb);
    const proxiedHost = parsed.searchParams.get('host');
    if (proxiedHost === 'yt3.googleusercontent.com') {
      const upgradedPath = parsed.pathname.replace(/=w\d+-h\d+[^&]*/, '=w240-h240-l90-rj');
      return `https://yt3.googleusercontent.com${upgradedPath}`;
    }
    if (proxiedHost === 'i.ytimg.com') {
      return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
    }
    if (parsed.protocol === 'https:') {
      return rawThumb;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function isSingleSong(title: string, durationSec: number): boolean {
  if (!title) return false;
  if (durationSec > 0 && (durationSec < 50 || durationSec > 600)) return false;
  const lower = title.toLowerCase();
  const banned = [
    'full album',
    'jukebox',
    'non stop',
    'nonstop',
    '1 hour',
    '2 hour',
    '3 hour',
    'playlist',
    'back to back',
  ];
  return !banned.some((kw) => lower.includes(kw));
}

function parsePipedItem(item: any): Track | null {
  if (!item || item.type !== 'stream') return null;
  const id = extractVideoId(item.url);
  if (!id) return null;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  const durationSec = typeof item.duration === 'number' && item.duration > 0 ? item.duration : 0;
  if (!isSingleSong(title, durationSec)) return null;

  return {
    id,
    title,
    artist: cleanArtist(item.uploaderName),
    duration: durationSec > 0 ? formatTime(durationSec) : '',
    durationSec,
    thumbnail: resolveFastThumb(item.thumbnail, id),
  };
}

async function fetchJsonWithFallback(path: string, timeoutMs = 4500): Promise<any> {
  let lastError: unknown;
  for (const base of PIPED_INSTANCES) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastError = err;
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to reach YouTube Music');
}

export function loadCachedFeed(): Track[] {
  try {
    const raw = localStorage.getItem(FEED_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t) => t && VIDEO_ID_RE.test(t.id)) : [];
  } catch {
    return [];
  }
}

export function saveCachedFeed(tracks: Track[]): void {
  try {
    localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(tracks.slice(0, 35)));
  } catch {
    // Ignore storage errors
  }
}

export async function searchSongs(query: string): Promise<Track[]> {
  const clean = query.trim().slice(0, 120);
  if (!clean) return [];
  const key = clean.toLowerCase();
  const cached = searchCache.get(key);
  if (cached) return cached;

  const data = await fetchJsonWithFallback(
    `/search?q=${encodeURIComponent(clean)}&filter=music_songs&region=IN`,
    5000
  );
  const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const item of rawItems) {
    const t = parsePipedItem(item);
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
  }

  // Fallback to general video filter if songs filter returned very few results
  if (tracks.length < 4) {
    try {
      const vidData = await fetchJsonWithFallback(
        `/search?q=${encodeURIComponent(clean)}&filter=videos&region=IN`,
        4500
      );
      const vidItems: any[] = Array.isArray(vidData?.items) ? vidData.items : [];
      for (const item of vidItems) {
        const t = parsePipedItem(item);
        if (t && !seen.has(t.id)) {
          seen.add(t.id);
          tracks.push(t);
        }
      }
    } catch {
      // Keep songs already fetched
    }
  }

  if (tracks.length > 0) {
    searchCache.set(key, tracks);
  }
  return tracks;
}

export async function getFreshFeed(excludeIds: Set<string>): Promise<Track[]> {
  const year = new Date().getFullYear();
  const chosen = shuffle(FRESH_QUERY_POOL)
    .slice(0, 2)
    .map((q) => (Math.random() > 0.3 ? `${q} ${year}` : q));

  const results = await Promise.allSettled(
    chosen.map((q) =>
      fetchJsonWithFallback(
        `/search?q=${encodeURIComponent(q)}&filter=music_songs&region=IN`,
        4800
      )
    )
  );

  const batches: Track[][] = [];
  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value?.items)) {
      const parsed = res.value.items.map(parsePipedItem).filter(Boolean) as Track[];
      if (parsed.length > 0) batches.push(shuffle(parsed));
    }
  }

  if (batches.length === 0) {
    throw new Error('Could not load fresh songs right now.');
  }

  const seen = new Set<string>(excludeIds);
  const interleaved: Track[] = [];
  const maxLen = Math.max(...batches.map((b) => b.length));

  for (let i = 0; i < maxLen; i++) {
    for (const batch of batches) {
      const t = batch[i];
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        interleaved.push(t);
      }
    }
  }

  return shuffle(interleaved).slice(0, 32);
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim().slice(0, 80);
  if (clean.length < 2) return [];
  try {
    const data = await fetchJsonWithFallback(
      `/suggestions?query=${encodeURIComponent(clean)}`,
      2500
    );
    return Array.isArray(data)
      ? data.filter((s) => typeof s === 'string').slice(0, 7)
      : [];
  } catch {
    return [];
  }
}

export async function getSimilarRadio(
  seed: Track,
  excludeIds: Set<string>
): Promise<Track[]> {
  if (!VIDEO_ID_RE.test(seed.id)) return [];

  const cached = radioCache.get(seed.id);
  if (cached && cached.length > 0) {
    return cached.filter((t) => !excludeIds.has(t.id) && t.id !== seed.id);
  }

  const seen = new Set<string>(excludeIds);
  seen.add(seed.id);
  const tracks: Track[] = [];

  try {
    const data = await fetchJsonWithFallback(`/playlists/RDAMVM${seed.id}`, 5000);
    const items: any[] = Array.isArray(data?.relatedStreams) ? data.relatedStreams : [];
    for (const item of items) {
      const t = parsePipedItem(item);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        tracks.push(t);
      }
    }
  } catch {
    // Fallback below
  }

  if (tracks.length < 5) {
    try {
      const fallback = await searchSongs(`${seed.artist} songs`);
      for (const t of fallback) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          tracks.push(t);
        }
      }
    } catch {
      // Keep whatever we have
    }
  }

  if (tracks.length > 0) {
    radioCache.set(seed.id, tracks);
  }
  return tracks;
}
