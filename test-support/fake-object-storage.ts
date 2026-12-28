import { randomUUID } from "node:crypto";
import { vi } from "vitest";

// In-memory stand-in for @/lib/object-storage with the same semantics the
// app relies on: create-only puts (conflict on duplicate), folder listing,
// private/public separation and compare-and-swap auth rows. Tests that used
// to mock the old Blob store mock this module instead:
//
//   const fake = vi.hoisted(() => ({ current: null as never }));
//   vi.mock("@/lib/object-storage", async () => {
//     const { createFakeObjectStorage } = await import("@/test-support/fake-object-storage");
//     fake.current = createFakeObjectStorage();
//     return fake.current;
//   });
//
// storageConfigured() follows the same env vars as the real module, so a
// test enables the remote store by stubbing LIBERTY_SUPABASE_URL and
// LIBERTY_SUPABASE_SECRET_KEY, and disables it by clearing either.

export class StorageConflictError extends Error {
  constructor() { super("El objeto ya existe"); this.name = "StorageConflictError"; }
}

type Kind = "public" | "private";

export function createFakeObjectStorage() {
  const buckets: Record<Kind, Map<string, string | Uint8Array>> = {
    public: new Map(), private: new Map(),
  };
  const auth = new Map<string, { key: string; version: string; data: string }>();

  const storageConfigured = vi.fn(() =>
    Boolean(process.env.LIBERTY_SUPABASE_URL && process.env.LIBERTY_SUPABASE_SECRET_KEY));
  const publicObjectUrl = vi.fn((key: string) =>
    "https://test.supabase.co/storage/v1/object/public/liberty-public/" + key);
  const isOwnPublicUrl = vi.fn((url: string) => {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && (
        /^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname) ||
        (/^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) &&
          parsed.pathname.startsWith("/storage/v1/object/public/")));
    } catch { return false; }
  });
  const publicKeyFromUrl = vi.fn((url: string): string | null => {
    try {
      const parsed = new URL(url);
      if (/^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)) {
        return decodeURIComponent(parsed.pathname.slice(1)) || null;
      }
      const match = parsed.pathname.match(/^\/storage\/v1\/object\/public\/[^/]+\/(.+)$/);
      return /^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) && match
        ? decodeURIComponent(match[1]) : null;
    } catch { return null; }
  });
  const rewriteLegacyPublicUrl = vi.fn((url: string) => {
    if (!storageConfigured()) return url;
    const key = publicKeyFromUrl(url);
    try {
      const parsed = new URL(url);
      return key && /^[a-z\d-]+(?:\.public\.blob)?\.vercel-storage\.com$/.test(parsed.hostname)
        ? publicObjectUrl(key) : url;
    } catch { return url; }
  });
  const putObject = vi.fn(async (
    kind: Kind, key: string, data: Buffer | string, _contentType: string,
    options: { upsert?: boolean } = {},
  ) => {
    if (!options.upsert && buckets[kind].has(key)) throw new StorageConflictError();
    buckets[kind].set(key, typeof data === "string" ? data : new Uint8Array(data));
    return { url: kind === "public" ? publicObjectUrl(key) : key };
  });
  const listObjects = vi.fn(async (kind: Kind, folder: string) => {
    const prefix = folder.replace(/\/+$/, "");
    return [...buckets[kind].keys()]
      .filter(key => !prefix || key.startsWith(prefix + "/"))
      .filter(key => !key.slice(prefix ? prefix.length + 1 : 0).includes("/"))
      .sort()
      .map(pathname => ({
        pathname,
        url: kind === "public" ? publicObjectUrl(pathname) : pathname,
      }));
  });
  const getObject = vi.fn(async (kind: Kind, key: string) => {
    const data = buckets[kind].get(key);
    if (data === undefined) return null;
    return {
      data: typeof data === "string" ? Buffer.from(data) : Buffer.from(data),
      etag: "fake-etag",
    };
  });
  const objectExists = vi.fn(async (kind: Kind, key: string) => buckets[kind].has(key));
  const deleteObjects = vi.fn(async (kind: Kind, keys: string[]) => {
    for (const key of keys) buckets[kind].delete(key);
  });
  const readAuthRow = vi.fn(async (key: string) => auth.get(key) ?? null);
  const writeAuthRow = vi.fn(async (
    snapshot: { key: string; version: string | null }, data: string,
  ) => {
    const current = auth.get(snapshot.key);
    if ((current?.version ?? null) !== snapshot.version) {
      throw new Error("El registro ha cambiado");
    }
    auth.set(snapshot.key, { key: snapshot.key, version: randomUUID(), data });
  });

  const implementations = [
    [storageConfigured, storageConfigured.getMockImplementation()],
    [publicObjectUrl, publicObjectUrl.getMockImplementation()],
    [isOwnPublicUrl, isOwnPublicUrl.getMockImplementation()],
    [publicKeyFromUrl, publicKeyFromUrl.getMockImplementation()],
    [rewriteLegacyPublicUrl, rewriteLegacyPublicUrl.getMockImplementation()],
    [putObject, putObject.getMockImplementation()],
    [listObjects, listObjects.getMockImplementation()],
    [getObject, getObject.getMockImplementation()],
    [objectExists, objectExists.getMockImplementation()],
    [deleteObjects, deleteObjects.getMockImplementation()],
    [readAuthRow, readAuthRow.getMockImplementation()],
    [writeAuthRow, writeAuthRow.getMockImplementation()],
  ] as const;

  return {
    StorageConflictError,
    storageConfigured, publicObjectUrl, isOwnPublicUrl, publicKeyFromUrl,
    rewriteLegacyPublicUrl,
    putObject, listObjects, getObject, objectExists, deleteObjects,
    readAuthRow, writeAuthRow,
    __buckets: buckets, __auth: auth,
    __put: putObject.getMockImplementation()!,
    __reset() {
      buckets.public.clear(); buckets.private.clear(); auth.clear();
      // Re-apply implementations: vi.resetAllMocks() in a test would
      // otherwise leave these as no-ops for the rest of the file.
      for (const [fn, impl] of implementations) {
        fn.mockReset();
        fn.mockImplementation(impl as never);
      }
    },
  };
}

export type FakeObjectStorage = ReturnType<typeof createFakeObjectStorage>;

/** Env stubs that turn the fake remote store on. */
export function stubStorageEnv(viRef: typeof vi) {
  viRef.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co");
  viRef.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
}
