import { getItemById, updateItem } from "~/lib/data";
import { downloadRemoteImage, saveUploadedImage } from "~/lib/media";
import { detectSourceKind, fetchRemoteMetadata } from "~/lib/metadata";
import { sanitizeReturnTo, withFrom } from "~/lib/navigation";
import { ITEM_TYPES, type ItemType } from "~/lib/types";

export const prerender = false;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function redirectWithError(
  itemId: number,
  message: string,
  returnTo: string | null,
): Response {
  return new Response(null, {
    status: 303,
    headers: {
      Location: withFrom(
        `/items/${itemId}/edit?error=${encodeURIComponent(message)}`,
        returnTo,
      ),
    },
  });
}

function parseItemId(rawId: string | undefined): number | null {
  const parsed = Number.parseInt(rawId ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function parseType(rawType: FormDataEntryValue | null): ItemType | null {
  if (typeof rawType !== "string") return null;
  return ITEM_TYPES.includes(rawType as ItemType)
    ? (rawType as ItemType)
    : null;
}

function parseRating(rawRating: FormDataEntryValue | null): number | null {
  if (typeof rawRating !== "string" || rawRating.trim() === "") {
    return null;
  }

  const rating = Number.parseInt(rawRating, 10);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return null;
  }

  return rating;
}

function parseDates(rawDates: FormDataEntryValue | null): string[] {
  if (typeof rawDates !== "string") {
    return [];
  }

  return rawDates
    .split(/[\n,]/g)
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && ISO_DATE_REGEX.test(value))
    .sort((a, b) => b.localeCompare(a));
}

function parseSeasonNumber(rawValue: string): number | null {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }

  const prefixedMatch = trimmed.match(/^S(\d{1,3})$/i);
  if (prefixedMatch) {
    const parsed = Number.parseInt(prefixedMatch[1], 10);
    return parsed >= 1 ? parsed : null;
  }

  const numericMatch = trimmed.match(/^\d{1,3}$/);
  if (!numericMatch) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
}

function parseSeasons(formData: FormData): Array<{ seasonNumber: number }> {
  const seen = new Set<number>();

  for (const entry of formData.getAll("seasonNumbers")) {
    if (typeof entry !== "string") {
      continue;
    }

    const seasonNumber = parseSeasonNumber(entry);
    if (seasonNumber === null) {
      continue;
    }

    seen.add(seasonNumber);
  }

  // Compatibility for old textarea submissions.
  if (seen.size === 0) {
    const legacySeasons = formData.get("seasons");
    if (typeof legacySeasons === "string") {
      for (const token of legacySeasons.split(/[\n,]/g)) {
        const seasonNumber = parseSeasonNumber(token);
        if (seasonNumber === null) {
          continue;
        }

        seen.add(seasonNumber);
      }
    }
  }

  return [...seen]
    .sort((a, b) => a - b)
    .map((seasonNumber) => ({ seasonNumber }));
}

function normalizeTextValue(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function parseReturnTo(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") {
    return null;
  }

  return sanitizeReturnTo(value);
}

export async function POST({
  request,
  params,
}: {
  request: Request;
  params: { id?: string };
}): Promise<Response> {
  const itemId = parseItemId(params.id);
  if (!itemId) {
    return new Response("Invalid item id", { status: 400 });
  }

  const existingItem = getItemById(itemId);
  if (!existingItem) {
    return new Response("Item not found", { status: 404 });
  }

  const formData = await request.formData();
  const returnTo = parseReturnTo(formData.get("returnTo"));
  const type = parseType(formData.get("type"));
  if (!type) {
    return redirectWithError(itemId, "Invalid item type.", returnTo);
  }

  const sourceUrl = normalizeTextValue(formData.get("sourceUrl"));
  const sourceKind = detectSourceKind(sourceUrl);
  const manualTitle = normalizeTextValue(formData.get("title"));
  const review = normalizeTextValue(formData.get("review"));
  const platform = normalizeTextValue(formData.get("platform"));
  const manualArtworkUrl = normalizeTextValue(formData.get("artworkUrl"));
  const rating = parseRating(formData.get("rating"));
  const watchedDates = parseDates(formData.get("watchedDates"));
  const seasons = type === "tv" ? parseSeasons(formData) : [];
  const manualArtworkFile = formData.get("artworkFile");
  const hasManualArtworkUpload =
    manualArtworkFile instanceof File && manualArtworkFile.size > 0;
  const hasManualArtworkUrl = Boolean(manualArtworkUrl);
  const sourceChanged = sourceUrl !== existingItem.sourceUrl;

  let inferredTitle: string | null = null;
  let inferredArtworkUrl: string | null = null;
  const needsMetadataForTitle = sourceChanged && !manualTitle;
  const needsMetadataForArtwork =
    !hasManualArtworkUpload && !hasManualArtworkUrl && !existingItem.artworkPath;
  const shouldFetchMetadata =
    Boolean(sourceUrl) && (needsMetadataForTitle || needsMetadataForArtwork);
  if (sourceUrl && shouldFetchMetadata) {
    try {
      const metadata = await fetchRemoteMetadata(sourceUrl);
      inferredTitle = metadata.title;
      inferredArtworkUrl = metadata.imageUrl;
    } catch {
      // Metadata lookup is best-effort. Manual input still works.
    }
  }

  const title = manualTitle ?? inferredTitle ?? existingItem.title;
  if (!title) {
    return redirectWithError(
      itemId,
      "Please provide a title or a source link with readable metadata.",
      returnTo,
    );
  }

  let artworkPath: string | null = existingItem.artworkPath;
  if (hasManualArtworkUpload && manualArtworkFile instanceof File) {
    artworkPath = await saveUploadedImage(manualArtworkFile, `${type}/artwork`);
  } else if (manualArtworkUrl) {
    try {
      artworkPath = await downloadRemoteImage(
        manualArtworkUrl,
        `${type}/artwork`,
      );
    } catch {
      return redirectWithError(
        itemId,
        "Could not download artwork from that URL.",
        returnTo,
      );
    }
  } else if (!artworkPath && inferredArtworkUrl) {
    try {
      artworkPath = await downloadRemoteImage(
        inferredArtworkUrl,
        `${type}/artwork`,
      );
    } catch {
      artworkPath = null;
    }
  }

  const reviewImageEntries = formData.getAll("reviewImages");
  const reviewImages: Array<{ imagePath: string }> = [];
  for (const entry of reviewImageEntries) {
    if (!(entry instanceof File) || entry.size === 0) {
      continue;
    }

    const imagePath = await saveUploadedImage(entry, `${type}/reviews`);
    reviewImages.push({ imagePath });
  }

  const updated = updateItem(itemId, {
    type,
    title,
    sourceUrl,
    sourceKind,
    artworkPath,
    rating,
    review,
    platform,
    watchedDates,
    seasons,
    reviewImages,
  });

  if (!updated) {
    return redirectWithError(itemId, "Could not update this entry.", returnTo);
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: withFrom(`/items/${itemId}`, returnTo),
    },
  });
}
