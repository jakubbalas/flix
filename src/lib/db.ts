import Database from "better-sqlite3";
import { ensureStorageDirectories, appConfig } from "~/lib/config";

let db: Database.Database | null = null;

function initSchema(database: Database.Database): void {
  database.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('film', 'tv', 'game')),
      title TEXT NOT NULL,
      source_url TEXT,
      source_kind TEXT,
      artwork_path TEXT,
      rating INTEGER CHECK (rating >= 1 AND rating <= 5),
      review TEXT,
      platform TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS item_dates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      watched_on TEXT NOT NULL,
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS item_review_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      image_path TEXT NOT NULL,
      caption TEXT,
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tv_seasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      season_number INTEGER NOT NULL CHECK (season_number >= 1),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE,
      UNIQUE (item_id, season_number)
    );

    CREATE INDEX IF NOT EXISTS idx_items_type ON items (type);
    CREATE INDEX IF NOT EXISTS idx_item_dates_item_id ON item_dates (item_id);
    CREATE INDEX IF NOT EXISTS idx_item_dates_watched_on ON item_dates (watched_on);
    CREATE INDEX IF NOT EXISTS idx_item_reviews_item_id ON item_review_images (item_id);
    CREATE INDEX IF NOT EXISTS idx_tv_seasons_item_id ON tv_seasons (item_id);
    CREATE INDEX IF NOT EXISTS idx_tv_seasons_number ON tv_seasons (season_number);
  `);
}

export function getDb(): Database.Database {
  if (!db) {
    ensureStorageDirectories();
    db = new Database(appConfig.dbPath);
    db.pragma("journal_mode = WAL");
    initSchema(db);
  }

  return db;
}
