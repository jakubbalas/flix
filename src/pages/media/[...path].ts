import fs from "node:fs/promises";
import { guessContentType, resolveMediaFilePath } from "~/lib/media";

export const prerender = false;

export async function GET({ params }: { params: { path?: string } }): Promise<Response> {
  const pathSegments = params.path ?? "";
  if (!pathSegments) {
    return new Response("Not found", { status: 404 });
  }

  const absolutePath = resolveMediaFilePath(pathSegments);
  if (!absolutePath) {
    return new Response("Invalid media path", { status: 400 });
  }

  try {
    const fileBuffer = await fs.readFile(absolutePath);
    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": guessContentType(absolutePath),
        "Cache-Control": "public, max-age=86400, immutable"
      }
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
