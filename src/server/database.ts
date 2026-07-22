import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'

const schema = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS media_items (
    id TEXT PRIMARY KEY,
    media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
    tmdb_id INTEGER,
    title TEXT NOT NULL,
    release_year INTEGER,
    overview TEXT NOT NULL DEFAULT '',
    poster_url TEXT,
    backdrop_url TEXT,
    status TEXT NOT NULL CHECK (status IN ('watchlist', 'in_progress', 'watched')),
    position INTEGER NOT NULL DEFAULT 0,
    rating REAL CHECK (rating IS NULL OR (rating >= 0.5 AND rating <= 5)),
    rating_is_manual INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (media_type, tmdb_id)
  );

  CREATE TABLE IF NOT EXISTS series_progress (
    media_id TEXT PRIMARY KEY REFERENCES media_items(id) ON DELETE CASCADE,
    current_season INTEGER NOT NULL DEFAULT 1 CHECK (current_season >= 0),
    current_episode INTEGER NOT NULL DEFAULT 1 CHECK (current_episode >= 0),
    last_activity_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    media_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
    season_number INTEGER NOT NULL CHECK (season_number >= 0),
    episode_number INTEGER NOT NULL CHECK (episode_number >= 0),
    name TEXT NOT NULL,
    overview TEXT NOT NULL DEFAULT '',
    air_date TEXT,
    watched INTEGER NOT NULL DEFAULT 0,
    rating REAL CHECK (rating IS NULL OR (rating >= 0.5 AND rating <= 5)),
    watched_at TEXT,
    UNIQUE (media_id, season_number, episode_number)
  );

  CREATE INDEX IF NOT EXISTS idx_media_type_status
    ON media_items(media_type, status, position);
  CREATE INDEX IF NOT EXISTS idx_episodes_media_season
    ON episodes(media_id, season_number, episode_number);

  CREATE TABLE IF NOT EXISTS ai_recommendations (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    groups TEXT NOT NULL,
    generated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS dismissed_recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
    tmdb_id INTEGER,
    title TEXT NOT NULL,
    dismissed_at TEXT NOT NULL,
    UNIQUE (media_type, title)
  );
`

export function createDatabase(filename: string): Database.Database {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const database = new Database(filename)
  database.pragma('foreign_keys = ON')
  database.exec(schema)
  return database
}
