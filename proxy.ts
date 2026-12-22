import { access } from "node:fs/promises";
import path from "node:path";
import { BlobNotFoundError, head } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import publications from "@/content/instagram-stories.json";
import { localData } from "@/lib/storage";

const imported = new Set(publications.map(story => story.slug));

// Once the layout has streamed, notFound() can change the UI but no longer the HTTP status.
async function exists(slug: string) {
  if (imported.has(slug)) return true;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{8}$/.test(slug) || slug.length > 100) return false;
  try {
    if (process.env.BLOB_READ_WRITE_TOKEN) await head("stories/" + slug + ".json");
    else await access(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ localData(), "stories", slug + ".json"));
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError || (error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split("/")[2];
  if (await exists(slug)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/historia-no-encontrada", request.url), { status: 404 });
}

export const config = { matcher: "/historias/:slug" };
