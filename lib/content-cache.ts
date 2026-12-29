import { revalidateTag } from "next/cache";

// Server cache tags for the storage-backed catalogue and hero. Reads are cached
// with 'use cache' + cacheTag; every mutation invalidates with expire: 0 so
// the next read is fresh (read-your-own-writes) without a list() per visit.
export const STORIES_TAG = "liberty-stories";
export const HERO_TAG = "liberty-hero";

function invalidate(tag: string) {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Outside the Next request runtime (unit tests, scripts) there is no
    // server cache to invalidate; the write itself already succeeded.
  }
}

export function invalidateStories() {
  invalidate(STORIES_TAG);
}

export function invalidateHero() {
  invalidate(HERO_TAG);
}
