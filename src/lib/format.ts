import type { ItemType } from "~/lib/types";

const LABEL_BY_TYPE: Record<ItemType, string> = {
  film: "Film",
  tv: "TV Show",
  game: "Game"
};

export function typeLabel(type: ItemType): string {
  return LABEL_BY_TYPE[type];
}

export function starsFromRating(rating: number | null): string {
  if (!rating || rating < 1) {
    return "No rating";
  }

  return `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
}

export function formatDate(input: string | null): string {
  if (!input) {
    return "Unknown date";
  }

  const maybeDate = new Date(input);
  if (Number.isNaN(maybeDate.getTime())) {
    return input;
  }

  return maybeDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}
