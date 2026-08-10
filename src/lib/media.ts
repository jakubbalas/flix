import fs from "node:fs/promises";
import path from "node:path";
import { appConfig, ensureStorageDirectories } from "~/lib/config";

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml"
};

const EXT_BY_CONTENT_TYPE: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/svg+xml": ".svg"
};

function randomToken(): string {
  return Math.random().toString(36).slice(2, 10);
}

function inferExtension(imageUrl: string, contentType?: string | null): string {
  if (contentType) {
    const normalizedType = contentType.split(";")[0].trim().toLowerCase();
    if (EXT_BY_CONTENT_TYPE[normalizedType]) {
      return EXT_BY_CONTENT_TYPE[normalizedType];
    }
  }

  const extFromUrl = path.extname(new URL(imageUrl).pathname).toLowerCase();
  if (CONTENT_TYPE_BY_EXT[extFromUrl]) {
    return extFromUrl;
  }

  return ".jpg";
}

function isSupportedImageUrl(imageUrl: string, contentType?: string | null): boolean {
  if (contentType) {
    const normalizedType = contentType.split(";")[0].trim().toLowerCase();
    if (EXT_BY_CONTENT_TYPE[normalizedType]) {
      return true;
    }
  }

  const extFromUrl = path.extname(new URL(imageUrl).pathname).toLowerCase();
  return Boolean(CONTENT_TYPE_BY_EXT[extFromUrl]);
}

async function writeBinaryFile(buffer: Buffer, subDir: string, extension: string): Promise<string> {
  ensureStorageDirectories();
  const safeSubDir = subDir.replace(/[^a-z0-9/_-]/gi, "").replace(/^\//, "");
  const targetDir = path.join(appConfig.mediaDir, safeSubDir);
  await fs.mkdir(targetDir, { recursive: true });

  const filename = `${Date.now()}-${randomToken()}${extension}`;
  const absolutePath = path.join(targetDir, filename);
  await fs.writeFile(absolutePath, buffer);

  return path
    .relative(appConfig.mediaDir, absolutePath)
    .split(path.sep)
    .join("/");
}

export async function downloadRemoteImage(imageUrl: string, subDir: string): Promise<string> {
  const parsedUrl = new URL(imageUrl);
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("Image URL must use HTTP or HTTPS");
  }

  const response = await fetch(imageUrl, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
      accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      referer: parsedUrl.hostname.endsWith("media-amazon.com")
        ? "https://www.imdb.com/"
        : `${parsedUrl.protocol}//${parsedUrl.host}/`,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`Failed to download image (${response.status})`);
  }

  const contentType = response.headers.get("content-type");
  if (!isSupportedImageUrl(imageUrl, contentType)) {
    throw new Error("URL does not point to a supported image");
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.length === 0) {
    throw new Error("Downloaded image is empty");
  }
  const extension = inferExtension(imageUrl, contentType);

  return writeBinaryFile(buffer, subDir, extension);
}

export async function saveUploadedImage(file: File, subDir: string): Promise<string> {
  const extension = inferExtension(file.name || "upload.jpg", file.type);
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  return writeBinaryFile(buffer, subDir, extension);
}

export function mediaUrlFromPath(relativePath: string | null): string | null {
  if (!relativePath) {
    return null;
  }

  return `/media/${relativePath}`;
}

export function resolveMediaFilePath(pathSegments: string): string | null {
  const normalizedPath = path
    .normalize(pathSegments)
    .replace(/^(\.\.(\/|\\|$))+/, "")
    .replace(/^\/+/, "");
  const absolutePath = path.resolve(appConfig.mediaDir, normalizedPath);
  const mediaRoot = path.resolve(appConfig.mediaDir);

  if (!absolutePath.startsWith(mediaRoot)) {
    return null;
  }

  return absolutePath;
}

export function guessContentType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  return CONTENT_TYPE_BY_EXT[extension] ?? "application/octet-stream";
}
