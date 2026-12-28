import { vi } from "vitest";

// 'use cache' scopes only exist inside the Next runtime; in unit tests the
// directive is inert and cacheTag/cacheLife would throw. No-op them (and
// tag invalidation) so the underlying load/mutation logic runs as-is.
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
}));
