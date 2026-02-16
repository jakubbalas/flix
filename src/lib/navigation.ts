import type { ItemType } from "~/lib/types";

const RETURN_TO_BASE_URL = "http://flix.local";

export function defaultListPath(type: ItemType): string {
  switch (type) {
    case "film":
      return "/films";
    case "tv":
      return "/tv";
    case "game":
      return "/games";
    default:
      return "/";
  }
}

export function sanitizeReturnTo(
  rawValue: string | null | undefined,
): string | null {
  if (!rawValue) {
    return null;
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed, RETURN_TO_BASE_URL);
  } catch {
    return null;
  }

  if (parsedUrl.origin !== RETURN_TO_BASE_URL) {
    return null;
  }

  const pathWithQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
  if (!pathWithQuery.startsWith("/") || pathWithQuery.startsWith("//")) {
    return null;
  }

  if (pathWithQuery.startsWith("/api/")) {
    return null;
  }

  if (pathWithQuery === "/items" || pathWithQuery.startsWith("/items/")) {
    return null;
  }

  return pathWithQuery;
}

export function withFrom(
  path: string,
  returnTo: string | null | undefined,
): string {
  const safeReturnTo = sanitizeReturnTo(returnTo);
  if (!safeReturnTo) {
    return path;
  }

  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}from=${encodeURIComponent(safeReturnTo)}`;
}
