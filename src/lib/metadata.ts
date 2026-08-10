import { URL } from "node:url";

interface RemoteMetadata {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
}

interface ImdbSuggestionEntry {
  id?: string;
  l?: string;
  i?: {
    imageUrl?: string;
  };
}

interface ImdbSuggestionPayload {
  d?: ImdbSuggestionEntry[];
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseMetaTags(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const tagRegex = /<meta\s+[^>]*>/gi;
  const attrRegex = /([^\s=]+)\s*=\s*["']([^"']*)["']/gi;

  for (const tag of html.match(tagRegex) ?? []) {
    const attributes: Record<string, string> = {};
    for (const match of tag.matchAll(attrRegex)) {
      attributes[match[1].toLowerCase()] = match[2];
    }

    const key = (attributes.property || attributes.name || "").toLowerCase();
    const value = attributes.content;
    if (key && value && !map.has(key)) {
      map.set(key, decodeBasicEntities(value.trim()));
    }
  }

  return map;
}

function extractTitleFromHtml(html: string): string | null {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!titleMatch) {
    return null;
  }

  const normalized = decodeBasicEntities(titleMatch[1].replace(/\s+/g, " ").trim());
  return normalized.length > 0 ? normalized : null;
}

function normalizeAbsoluteUrl(baseUrl: string, maybeRelative: string | null): string | null {
  if (!maybeRelative) {
    return null;
  }

  try {
    return new URL(maybeRelative, baseUrl).href;
  } catch {
    return null;
  }
}

export function detectSourceKind(inputUrl: string | null): string | null {
  if (!inputUrl) {
    return null;
  }

  try {
    const host = new URL(inputUrl).hostname.toLowerCase();
    if (host.includes("imdb.com")) return "imdb";
    if (host.includes("steampowered.com")) return "steam";
    if (host.includes("gog.com")) return "gog";
    if (host.includes("wikipedia.org") || host.includes("fandom.com")) return "wiki";
    return "other";
  } catch {
    return "other";
  }
}

function extractImdbTitleId(inputUrl: string): string | null {
  const match = inputUrl.match(/\/title\/(tt\d+)|\b(tt\d+)\b/i);
  return match?.[1] ?? match?.[2] ?? null;
}

async function fetchImdbSuggestionMetadata(inputUrl: string): Promise<RemoteMetadata | null> {
  const imdbTitleId = extractImdbTitleId(inputUrl);
  if (!imdbTitleId) {
    return null;
  }

  const endpoints = [
    `https://v3.sg.media-imdb.com/suggestion/x/${imdbTitleId}.json`,
    `https://v2.sg.media-imdb.com/suggestion/t/${imdbTitleId}.json`,
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
          accept: "application/json",
          "accept-language": "en-US,en;q=0.9",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        continue;
      }

      const payload = (await response.json()) as ImdbSuggestionPayload;
      const exactMatch = payload.d?.find(
        (entry) => entry.id?.toLowerCase() === imdbTitleId.toLowerCase(),
      );

      if (!exactMatch) {
        continue;
      }

      return {
        title: exactMatch.l?.trim() || null,
        description: null,
        imageUrl: normalizeAbsoluteUrl(endpoint, exactMatch.i?.imageUrl ?? null),
      };
    } catch {
      // Try the next IMDb endpoint before falling back to the title page.
    }
  }

  return null;
}

export async function fetchRemoteMetadata(inputUrl: string): Promise<RemoteMetadata> {
  let imdbMetadata: RemoteMetadata | null = null;
  if (detectSourceKind(inputUrl) === "imdb") {
    try {
      imdbMetadata = await fetchImdbSuggestionMetadata(inputUrl);
      if (imdbMetadata?.imageUrl) {
        return imdbMetadata;
      }
    } catch {
      // Fall back to generic meta tags if IMDb's suggestion endpoint is unavailable.
    }
  }

  let response: Response;
  try {
    response = await fetch(inputUrl, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    if (imdbMetadata) {
      return imdbMetadata;
    }
    throw error;
  }

  if (!response.ok) {
    if (imdbMetadata) {
      return imdbMetadata;
    }
    throw new Error(`Cannot fetch URL (${response.status})`);
  }

  const html = await response.text();
  const metadata = parseMetaTags(html);
  const title =
    metadata.get("og:title") ??
    metadata.get("twitter:title") ??
    metadata.get("title") ??
    extractTitleFromHtml(html);
  const description = metadata.get("og:description") ?? metadata.get("description") ?? null;
  const imageUrl = normalizeAbsoluteUrl(
    response.url || inputUrl,
    metadata.get("og:image") ?? metadata.get("twitter:image") ?? null
  );

  return {
    title: imdbMetadata?.title ?? title?.trim() ?? null,
    description: description?.trim() || null,
    imageUrl
  };
}
