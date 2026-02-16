import { deleteItem, getItemById } from "~/lib/data";
import { defaultListPath, sanitizeReturnTo } from "~/lib/navigation";

export const prerender = false;

function parseItemId(rawId: string | undefined): number | null {
  const parsed = Number.parseInt(rawId ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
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

  const formData = await request.formData();
  const requestUrl = new URL(request.url);
  const returnTo =
    parseReturnTo(formData.get("returnTo")) ??
    sanitizeReturnTo(requestUrl.searchParams.get("from"));

  const existingItem = getItemById(itemId);
  if (!existingItem) {
    return new Response("Item not found", { status: 404 });
  }

  const deleted = deleteItem(itemId);
  if (!deleted) {
    return new Response("Could not delete item", { status: 500 });
  }

  return new Response(null, {
    status: 303,
    headers: {
      Location: returnTo ?? defaultListPath(existingItem.type),
    },
  });
}
