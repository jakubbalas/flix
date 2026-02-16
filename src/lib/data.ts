import { getDb } from "~/lib/db";
import { mediaUrlFromPath } from "~/lib/media";
import type {
  ItemDetail,
  ItemSummary,
  ItemType,
  NewItemInput,
  ReviewImage,
} from "~/lib/types";

type SummaryRow = {
  id: number;
  type: ItemType;
  title: string;
  source_url: string | null;
  source_kind: string | null;
  artwork_path: string | null;
  rating: number | null;
  platform: string | null;
  created_at: string;
  last_watched: string;
  watched_dates: string | null;
  season_count: number;
};

type ItemRow = Omit<
  SummaryRow,
  "last_watched" | "watched_dates" | "season_count"
> & {
  review: string | null;
  updated_at: string;
};

function parseWatchedDates(rawDates: string | null): string[] {
  if (!rawDates) {
    return [];
  }

  return rawDates
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));
}

function mapSummary(row: SummaryRow): ItemSummary {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    sourceUrl: row.source_url,
    sourceKind: row.source_kind,
    artworkPath: row.artwork_path,
    artworkUrl: mediaUrlFromPath(row.artwork_path),
    rating: row.rating,
    platform: row.platform,
    createdAt: row.created_at,
    lastWatched: row.last_watched,
    watchedDates: parseWatchedDates(row.watched_dates),
    seasonCount: row.season_count,
  };
}

const summarySelect = `
  SELECT
    i.id,
    i.type,
    i.title,
    i.source_url,
    i.source_kind,
    i.artwork_path,
    i.rating,
    i.platform,
    i.created_at,
    COALESCE(MAX(d.watched_on), substr(i.created_at, 1, 10)) AS last_watched,
    GROUP_CONCAT(d.watched_on, ',') AS watched_dates,
    (
      SELECT COUNT(*)
      FROM tv_seasons ts
      WHERE ts.item_id = i.id
    ) AS season_count
  FROM items i
  LEFT JOIN item_dates d ON d.item_id = i.id
`;

export function createItem(input: NewItemInput): number {
  const db = getDb();

  const insertItem = db.prepare(`
    INSERT INTO items (
      type,
      title,
      source_url,
      source_kind,
      artwork_path,
      rating,
      review,
      platform,
      created_at,
      updated_at
    ) VALUES (
      @type,
      @title,
      @sourceUrl,
      @sourceKind,
      @artworkPath,
      @rating,
      @review,
      @platform,
      datetime('now'),
      datetime('now')
    )
  `);

  const insertDate = db.prepare(`
    INSERT INTO item_dates (item_id, watched_on) VALUES (?, ?)
  `);

  const insertReviewImage = db.prepare(`
    INSERT INTO item_review_images (item_id, image_path, caption) VALUES (?, ?, ?)
  `);
  const insertSeason = db.prepare(`
    INSERT INTO tv_seasons (item_id, season_number) VALUES (?, ?)
  `);

  const transaction = db.transaction(() => {
    const result = insertItem.run({
      type: input.type,
      title: input.title,
      sourceUrl: input.sourceUrl,
      sourceKind: input.sourceKind,
      artworkPath: input.artworkPath,
      rating: input.rating,
      review: input.review,
      platform: input.platform,
    });

    const itemId = Number(result.lastInsertRowid);
    for (const watchedOn of input.watchedDates) {
      insertDate.run(itemId, watchedOn);
    }

    for (const image of input.reviewImages) {
      insertReviewImage.run(itemId, image.imagePath, image.caption ?? null);
    }

    if (input.type === "tv") {
      for (const season of input.seasons) {
        insertSeason.run(itemId, season.seasonNumber);
      }
    }

    return itemId;
  });

  return transaction();
}

export function updateItem(itemId: number, input: NewItemInput): boolean {
  const db = getDb();
  const existing = db
    .prepare(
      `
      SELECT id
      FROM items
      WHERE id = ?
      LIMIT 1
    `,
    )
    .get(itemId) as { id: number } | undefined;

  if (!existing) {
    return false;
  }

  const updateItemStmt = db.prepare(`
    UPDATE items
    SET
      type = @type,
      title = @title,
      source_url = @sourceUrl,
      source_kind = @sourceKind,
      artwork_path = @artworkPath,
      rating = @rating,
      review = @review,
      platform = @platform,
      updated_at = datetime('now')
    WHERE id = @itemId
  `);

  const deleteDates = db.prepare(`
    DELETE FROM item_dates WHERE item_id = ?
  `);

  const insertDate = db.prepare(`
    INSERT INTO item_dates (item_id, watched_on) VALUES (?, ?)
  `);

  const insertReviewImage = db.prepare(`
    INSERT INTO item_review_images (item_id, image_path, caption) VALUES (?, ?, ?)
  `);
  const deleteSeasons = db.prepare(`
    DELETE FROM tv_seasons WHERE item_id = ?
  `);
  const insertSeason = db.prepare(`
    INSERT INTO tv_seasons (item_id, season_number) VALUES (?, ?)
  `);

  const transaction = db.transaction(() => {
    updateItemStmt.run({
      itemId,
      type: input.type,
      title: input.title,
      sourceUrl: input.sourceUrl,
      sourceKind: input.sourceKind,
      artworkPath: input.artworkPath,
      rating: input.rating,
      review: input.review,
      platform: input.platform,
    });

    deleteDates.run(itemId);
    for (const watchedOn of input.watchedDates) {
      insertDate.run(itemId, watchedOn);
    }

    for (const image of input.reviewImages) {
      insertReviewImage.run(itemId, image.imagePath, image.caption ?? null);
    }

    deleteSeasons.run(itemId);
    if (input.type === "tv") {
      for (const season of input.seasons) {
        insertSeason.run(itemId, season.seasonNumber);
      }
    }

    return true;
  });

  return transaction();
}

export function deleteItem(itemId: number): boolean {
  const db = getDb();
  const result = db
    .prepare(
      `
      DELETE FROM items
      WHERE id = ?
    `,
    )
    .run(itemId);

  return result.changes > 0;
}

export function getRecentItems(limit: number): ItemSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      ${summarySelect}
      GROUP BY i.id
      ORDER BY date(last_watched) DESC, i.title COLLATE NOCASE ASC
      LIMIT ?
    `,
    )
    .all(limit) as SummaryRow[];

  return rows.map(mapSummary);
}

export function getItemsByType(type: ItemType): ItemSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      ${summarySelect}
      WHERE i.type = ?
      GROUP BY i.id
      ORDER BY date(last_watched) DESC, i.title COLLATE NOCASE ASC
    `,
    )
    .all(type) as SummaryRow[];

  return rows.map(mapSummary);
}

export function getUnratedItems(): ItemSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      ${summarySelect}
      WHERE i.rating IS NULL
      GROUP BY i.id
      ORDER BY date(last_watched) DESC, i.title COLLATE NOCASE ASC
    `,
    )
    .all() as SummaryRow[];

  return rows.map(mapSummary);
}

export function hasUnratedItems(): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT 1 AS has_unrated
      FROM items
      WHERE rating IS NULL
      LIMIT 1
    `,
    )
    .get() as { has_unrated?: number } | undefined;

  return row?.has_unrated === 1;
}

export function getItemById(itemId: number): ItemDetail | null {
  const db = getDb();
  const item = db
    .prepare(
      `
      SELECT
        i.id,
        i.type,
        i.title,
        i.source_url,
        i.source_kind,
        i.artwork_path,
        i.rating,
        i.review,
        i.platform,
        i.created_at,
        i.updated_at
      FROM items i
      WHERE i.id = ?
      LIMIT 1
    `,
    )
    .get(itemId) as ItemRow | undefined;

  if (!item) {
    return null;
  }

  const watchedDateRows = db
    .prepare(
      `SELECT watched_on FROM item_dates WHERE item_id = ? ORDER BY watched_on DESC`,
    )
    .all(itemId) as Array<{ watched_on: string }>;
  const reviewImageRows = db
    .prepare(
      `
      SELECT id, image_path, caption
      FROM item_review_images
      WHERE item_id = ?
      ORDER BY id ASC
    `,
    )
    .all(itemId) as Array<{
    id: number;
    image_path: string;
    caption: string | null;
  }>;
  const seasonRows = db
    .prepare(
      `
      SELECT id, season_number
      FROM tv_seasons
      WHERE item_id = ?
      ORDER BY season_number ASC
    `,
    )
    .all(itemId) as Array<{ id: number; season_number: number }>;

  const watchedDates = watchedDateRows.map((row) => row.watched_on);
  const reviewImages: ReviewImage[] = reviewImageRows.map((row) => ({
    id: row.id,
    imagePath: row.image_path,
    imageUrl: mediaUrlFromPath(row.image_path) as string,
    caption: row.caption,
  }));
  const seasons = seasonRows.map((row) => ({
    id: row.id,
    seasonNumber: row.season_number,
  }));
  const lastWatched = watchedDates[0] ?? item.created_at.slice(0, 10);

  return {
    id: item.id,
    type: item.type,
    title: item.title,
    sourceUrl: item.source_url,
    sourceKind: item.source_kind,
    artworkPath: item.artwork_path,
    artworkUrl: mediaUrlFromPath(item.artwork_path),
    rating: item.rating,
    platform: item.platform,
    review: item.review,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    watchedDates,
    lastWatched,
    seasonCount: seasons.length,
    reviewImages,
    seasons,
  };
}

export function searchItems(query: string): ItemSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      ${summarySelect}
      WHERE (
        i.title LIKE @needle OR
        COALESCE(i.review, '') LIKE @needle OR
        COALESCE(i.platform, '') LIKE @needle OR
        COALESCE(i.source_url, '') LIKE @needle
      )
      GROUP BY i.id
      ORDER BY date(last_watched) DESC, i.title COLLATE NOCASE ASC
      LIMIT 200
    `,
    )
    .all({ needle: `%${query}%` }) as SummaryRow[];

  return rows.map(mapSummary);
}

export function getTimelineItems(): ItemSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      ${summarySelect}
      GROUP BY i.id
      ORDER BY date(last_watched) DESC, i.title COLLATE NOCASE ASC
    `,
    )
    .all() as SummaryRow[];

  return rows.map(mapSummary);
}
