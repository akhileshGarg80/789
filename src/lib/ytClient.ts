import { formatTime } from './format';
import { Track } from '../types/music';

// Verified CORS-enabled (Access-Control-Allow-Origin: *) YouTube Music relays
const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.ducks.party',
];

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const FEED_CACHE_KEY = 'vibetube_cached_feed_v3';

// Verified live YouTube Music song seeds that expand via RDAMVM Radio mixes (~1s)
const RADIO_SEEDS = [
  'XPDec1vxj6s', // Tu Mil Jaaye (Arijit Singh / Sachin-Jigar / Ed Sheeran)
  '4wbdPFvJ3ew', // Lambiyaan Si Judaiyaan (Raabta)
  'lLM6pPrrAvQ', // Akhiyaan Gulaab (Mitraz)
  'i1o1p_DD6TU', // Gehra Hua (Dhurandhar)
  'OYp8KCcD-nM', // Daddy Cool (Sachin-Jigar)
  '4FYKJPe0dOE', // Tu Hi Disda (Pritam)
  'cw-Jnb6IIEA', // Dilruba Dilnasheen
  'kb_6Vz-k7Wc', // Tera Mera Rishta (New)
  'c19t5ORk8Xo', // Baaton Ko Teri (Arijit Singh)
];

const FALLBACK_SEARCH_QUERIES = [
  'new hindi song official',
  'latest punjabi song official',
  'trending bollywood song',
  'top romantic hindi song',
  'new english pop song',
];

const searchCache = new Map<string, Track[]>();
const radioCache = new Map<string, Track[]>();
const dynamicSeeds = new Set<string>();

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

function cleanTitle(title: string): string {
  return title
    .replace(/\s*\|\s*(official\s*(video|audio|music\s*video|lyric\s*video)|full\s*video\s*song|t-series|sony\s*music.*|yrf|zee\s*music.*).*$/i, '')
    .trim();
}

function extractVideoId(url: string | undefined): string | null {
  if (!url) return null;
  const match = url.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  return match && VIDEO_ID_RE.test(match[1]) ? match[1] : null;
}

function resolveFastThumb(rawThumb: string | undefined, videoId: string): string {
  const fallback = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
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
  if (durationSec > 0 && (durationSec < 55 || durationSec > 540)) return false;
  const lower = title.toLowerCase();
  const banned = [
    'full album',
    'jukebox',
    'non stop',
    'nonstop',
    '1 hour',
    '2 hour',
    '3 hour',
    'audio jukebox',
    'playlist',
    'back to back',
    'best of 20',
    'top 10',
    'top 20',
    'top 50',
    'mashup mix',
  ];
  return !banned.some((kw) => lower.includes(kw));
}

function parsePipedItem(item: any, strictSingle = true): Track | null {
  if (!item || item.type !== 'stream' || item.isShort) return null;
  const id = extractVideoId(item.url);
  if (!id) return null;
  const rawTitle = typeof item.title === 'string' ? item.title.trim() : '';
  const durationSec = typeof item.duration === 'number' && item.duration > 0 ? item.duration : 0;
  if (!rawTitle) return null;
  if (strictSingle && !isSingleSong(rawTitle, durationSec)) return null;

  return {
    id,
    title: cleanTitle(rawTitle) || rawTitle,
    artist: cleanArtist(item.uploaderName),
    duration: durationSec > 0 ? formatTime(durationSec) : '',
    durationSec,
    thumbnail: resolveFastThumb(item.thumbnail, id),
  };
}

// Race all live CORS mirrors simultaneously — zero custom headers to skip CORS preflight!
async function fetchRaceJson(path: string, timeoutMs = 8500): Promise<any> {
  const controllers = PIPED_INSTANCES.map(() => new AbortController());
  const timers = controllers.map((c) => window.setTimeout(() => c.abort(), timeoutMs));

  try {
    const requests = PIPED_INSTANCES.map(async (base, idx) => {
      const res = await fetch(`${base}${path}`, {
        signal: controllers[idx].signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || (typeof json === 'object' && 'error' in json)) {
        throw new Error(String((json as any)?.error || 'Upstream error'));
      }
      // Cancel slower mirror once we win
      controllers.forEach((c, i) => {
        if (i !== idx) c.abort();
      });
      return json;
    });

    return await Promise.any(requests);
  } finally {
    timers.forEach((t) => window.clearTimeout(t));
  }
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
    localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(tracks.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function searchSongs(query: string): Promise<Track[]> {
  const clean = query.trim().slice(0, 120);
  if (!clean) return [];
  const key = clean.toLowerCase();
  const cached = searchCache.get(key);
  if (cached) return cached;

  // Use filter=videos (fast & reliable across all CORS relays; filter=music_songs frequently 500s/times out)
  const data = await fetchRaceJson(
    `/search?q=${encodeURIComponent(clean)}&filter=videos`,
    8500
  );
  const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
  const seen = new Set<string>();
  const singleTracks: Track[] = [];
  const extraTracks: Track[] = [];

  for (const item of rawItems) {
    const strict = parsePipedItem(item, true);
    if (strict && !seen.has(strict.id)) {
      seen.add(strict.id);
      singleTracks.push(strict);
      continue;
    }
    const loose = parsePipedItem(item, false);
    if (loose && !seen.has(loose.id)) {
      seen.add(loose.id);
      extraTracks.push(loose);
    }
  }

  const tracks = singleTracks.length >= 4 ? singleTracks : [...singleTracks, ...extraTracks];
  if (tracks.length > 0) {
    searchCache.set(key, tracks);
    // Keep discovering fresh seeds from user searches for richer radio variety
    if (VIDEO_ID_RE.test(tracks[0].id)) dynamicSeeds.add(tracks[0].id);
  }
  return tracks;
}

export async function getFreshFeed(excludeIds: Set<string>): Promise<Track[]> {
  // Combine verified core seeds with dynamically discovered songs so feed keeps rotating forever
  const seedPool = [...RADIO_SEEDS, ...Array.from(dynamicSeeds).slice(-12)];
  const chosenSeeds = shuffle(seedPool).slice(0, 2);

  const tasks: Promise<any>[] = chosenSeeds.map((id) =>
    fetchRaceJson(`/playlists/RDAMVM${id}`, 8500)
  );

  const settled = await Promise.allSettled(tasks);
  const batches: Track[][] = [];

  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value?.relatedStreams)) {
      const parsed = res.value.relatedStreams
        .map((item: any) => parsePipedItem(item, true))
        .filter(Boolean) as Track[];
      if (parsed.length > 0) batches.push(shuffle(parsed));
    }
  }

  // Backup: fast videos search if radio mixes ever return empty
  if (batches.length === 0) {
    const q = shuffle(FALLBACK_SEARCH_QUERIES)[0];
    const data = await fetchRaceJson(`/search?q=${encodeURIComponent(q)}&filter=videos`, 8500);
    const parsed = (Array.isArray(data?.items) ? data.items : [])
      .map((item: any) => parsePipedItem(item, true))
      .filter(Boolean) as Track[];
    if (parsed.length > 0) batches.push(shuffle(parsed));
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

  // Remember a couple newly discovered tracks as future radio seeds for endless variety
  for (const t of interleaved.slice(0, 3)) {
    if (VIDEO_ID_RE.test(t.id)) dynamicSeeds.add(t.id);
  }

  // If every single track was excluded after lots of refreshes, gracefully recycle the fresh mix
  const finalList =
    interleaved.length >= 6
      ? shuffle(interleaved).slice(0, 32)
      : shuffle(batches.flat()).slice(0, 32);

  return finalList;
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim().slice(0, 80);
  if (clean.length < 2) return [];
  try {
    const data = await fetchRaceJson(
      `/suggestions?query=${encodeURIComponent(clean)}`,
      3500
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
    const data = await fetchRaceJson(`/playlists/RDAMVM${seed.id}`, 8500);
    const items: any[] = Array.isArray(data?.relatedStreams) ? data.relatedStreams : [];
    for (const item of items) {
      const t = parsePipedItem(item, true);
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
      const fallback = await searchSongs(`${seed.artist} song`);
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
