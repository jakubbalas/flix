export const ITEM_TYPES = ["film", "tv", "game"] as const;

export type ItemType = (typeof ITEM_TYPES)[number];

export interface ReviewImage {
  id: number;
  imagePath: string;
  imageUrl: string;
  caption: string | null;
}

export interface TvSeason {
  id: number;
  seasonNumber: number;
}

export interface ItemSummary {
  id: number;
  type: ItemType;
  title: string;
  sourceUrl: string | null;
  sourceKind: string | null;
  artworkPath: string | null;
  artworkUrl: string | null;
  rating: number | null;
  platform: string | null;
  createdAt: string;
  lastWatched: string;
  watchedDates: string[];
  seasonCount: number;
}

export interface ItemDetail extends ItemSummary {
  review: string | null;
  updatedAt: string;
  reviewImages: ReviewImage[];
  seasons: TvSeason[];
}

export interface NewItemInput {
  type: ItemType;
  title: string;
  sourceUrl: string | null;
  sourceKind: string | null;
  artworkPath: string | null;
  rating: number | null;
  review: string | null;
  platform: string | null;
  watchedDates: string[];
  seasons: Array<{
    seasonNumber: number;
  }>;
  reviewImages: Array<{
    imagePath: string;
    caption?: string | null;
  }>;
}
