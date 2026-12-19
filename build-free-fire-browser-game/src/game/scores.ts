import type { HighScoreEntry } from './types';

const SCORES_KEY = 'ff_bermuda_highscores_v1';
const NAME_KEY = 'ff_bermuda_callsign_v1';
const MUTE_KEY = 'ff_bermuda_muted_v1';
const MAX_ENTRIES = 8;

const SEED_SCORES: HighScoreEntry[] = [
  { id: 'seed-1', name: 'RAISTAR', score: 3420, rank: 1, kills: 9, headshots: 5, victory: true, date: 1, isSeed: true },
  { id: 'seed-2', name: 'HAYATO', score: 2680, rank: 1, kills: 6, headshots: 3, victory: true, date: 1, isSeed: true },
  { id: 'seed-3', name: 'KELLY_X', score: 2050, rank: 2, kills: 6, headshots: 2, victory: false, date: 1, isSeed: true },
  { id: 'seed-4', name: 'KOBRA-7', score: 1490, rank: 3, kills: 4, headshots: 1, victory: false, date: 1, isSeed: true },
  { id: 'seed-5', name: 'SKYLER', score: 980, rank: 5, kills: 3, headshots: 1, victory: false, date: 1, isSeed: true },
];

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) {
      return [...SEED_SCORES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...SEED_SCORES];
    }
    return parsed
      .filter((e): e is HighScoreEntry => e && typeof e.score === 'number' && typeof e.name === 'string')
      .sort((a, b) => b.score - a.score || a.rank - b.rank)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [...SEED_SCORES];
  }
}

export function saveHighScore(entry: Omit<HighScoreEntry, 'id' | 'date'>): {
  entries: HighScoreEntry[];
  saved: HighScoreEntry;
  isNewBest: boolean;
} {
  const existing = loadHighScores();
  const prevTop = existing.length > 0 ? existing[0].score : 0;
  const saved: HighScoreEntry = {
    ...entry,
    name: sanitizeCallsign(entry.name),
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: Date.now(),
  };
  const merged = [...existing, saved]
    .sort((a, b) => b.score - a.score || a.rank - b.rank || b.kills - a.kills)
    .slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }

  return {
    entries: merged,
    saved,
    isNewBest: saved.score > prevTop && saved.score > 0,
  };
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 10);
  return cleaned || 'STRIKER';
}

export function loadCallsign(): string {
  try {
    const raw = localStorage.getItem(NAME_KEY);
    if (raw) return sanitizeCallsign(raw);
  } catch {
    // ignore
  }
  return 'STRIKER';
}

export function saveCallsign(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, sanitizeCallsign(name));
  } catch {
    // ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}
