import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  deleteObjects, getObject, isOwnPublicUrl, listObjects, publicKeyFromUrl,
  publicObjectUrl, putObject, readAuthRow, rewriteLegacyPublicUrl,
  storageConfigured,
  StorageConflictError, writeAuthRow,
} from "@/lib/object-storage";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://abc123.supabase.co");
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  vi.stubEnv("LIBERTY_PUBLIC_BUCKET", undefined);
  vi.stubEnv("LIBERTY_PRIVATE_BUCKET", undefined);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

it("exige URL https y clave, y buckets distintos", () => {
  expect(storageConfigured()).toBe(true);
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "");
  expect(storageConfigured()).toBe(false);
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
  vi.stubEnv("LIBERTY_SUPABASE_URL", "http://abc123.supabase.co");
  expect(storageConfigured()).toBe(false);
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://abc123.supabase.co");
  vi.stubEnv("LIBERTY_PRIVATE_BUCKET", "liberty-public");
  expect(storageConfigured()).toBe(false);
});

it("sube sin sobrescribir y devuelve la URL pública", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ Key: "liberty-public/photos/x.webp" }));
  const { url } = await putObject("public", "photos/x.webp", Buffer.from("x"),
    "image/webp", { cacheControl: "31536000" });
  expect(url).toBe(
    "https://abc123.supabase.co/storage/v1/object/public/liberty-public/photos/x.webp");
  const [target, init] = fetchMock.mock.calls[0];
  expect(target).toBe("https://abc123.supabase.co/storage/v1/object/liberty-public/photos/x.webp");
  expect(init.method).toBe("POST");
  expect(init.headers).toMatchObject({
    apikey: "sb_secret_test", "x-upsert": "false",
    "Content-Type": "image/webp", "cache-control": "31536000",
  });
  // New-style secret keys are not JWTs: no Authorization header.
  expect(init.headers.Authorization).toBeUndefined();
});

it("convierte un duplicado en conflicto para las escrituras create-only", async () => {
  fetchMock.mockResolvedValueOnce(Response.json(
    { statusCode: "409", error: "Duplicate", message: "The resource already exists" },
    { status: 409 }));
  await expect(putObject("public", "stories/a.json", "{}", "application/json"))
    .rejects.toBeInstanceOf(StorageConflictError);
  // JSON records are never CDN-cached, or the catalogue would go stale.
  expect(fetchMock.mock.calls[0][1].headers["cache-control"]).toBe("0");
});

it("lista una carpeta paginando y salta subcarpetas", async () => {
  fetchMock.mockResolvedValueOnce(Response.json([
    { name: "a.json", id: "1" }, { name: "sub", id: null }, { name: "b.json", id: "2" },
  ]));
  expect(await listObjects("private", "messages")).toEqual([
    { pathname: "messages/a.json", url: "messages/a.json" },
    { pathname: "messages/b.json", url: "messages/b.json" },
  ]);
  const [target, init] = fetchMock.mock.calls[0];
  expect(target).toBe("https://abc123.supabase.co/storage/v1/object/list/liberty-private");
  expect(JSON.parse(init.body)).toMatchObject({ prefix: "messages", limit: 1000, offset: 0 });
});

it("lee y borra objetos privados sin URL pública", async () => {
  fetchMock.mockResolvedValueOnce(new Response("{}", {
    headers: { etag: '"v1"' },
  }));
  expect(await getObject("private", "messages/1.json"))
    .toEqual({ data: Buffer.from("{}"), etag: '"v1"' });
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect(await getObject("private", "messages/ausente.json")).toBeNull();
  fetchMock.mockResolvedValueOnce(Response.json({ message: "Successfully deleted" }));
  await deleteObjects("private", ["messages/1.json"]);
  const [target, init] = fetchMock.mock.calls[2];
  expect(target).toBe("https://abc123.supabase.co/storage/v1/object/liberty-private");
  expect(init.method).toBe("DELETE");
  expect(JSON.parse(init.body)).toEqual({ prefixes: ["messages/1.json"] });
});

it("reconoce URLs propias nuevas y heredadas de Blob", () => {
  const supabase = publicObjectUrl("photos/abc.webp");
  expect(isOwnPublicUrl(supabase)).toBe(true);
  expect(publicKeyFromUrl(supabase)).toBe("photos/abc.webp");
  const legacy = "https://l8pgjodngaeranzo.public.blob.vercel-storage.com/instagram/photos/x.jpg";
  expect(isOwnPublicUrl(legacy)).toBe(true);
  expect(publicKeyFromUrl(legacy)).toBe("instagram/photos/x.jpg");
  expect(rewriteLegacyPublicUrl(legacy)).toBe(
    "https://abc123.supabase.co/storage/v1/object/public/liberty-public/instagram/photos/x.jpg");
  expect(rewriteLegacyPublicUrl(supabase)).toBe(supabase);
  expect(rewriteLegacyPublicUrl("https://scontent.cdninstagram.com/x.jpg"))
    .toBe("https://scontent.cdninstagram.com/x.jpg");
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "");
  expect(rewriteLegacyPublicUrl(legacy)).toBe(legacy);
  expect(isOwnPublicUrl("https://scontent.cdninstagram.com/x.jpg")).toBe(false);
  expect(publicKeyFromUrl("https://example.test/photos/x.webp")).toBeNull();
});

it("auth CAS: inserta, actualiza por versión y rechaza la versión obsoleta", async () => {
  fetchMock.mockResolvedValueOnce(Response.json([
    { key: "auth/a.json", version: "v1", data: "{}" },
  ]));
  expect(await readAuthRow("auth/a.json"))
    .toEqual({ key: "auth/a.json", version: "v1", data: "{}" });

  fetchMock.mockResolvedValueOnce(new Response(null, { status: 201 }));
  await writeAuthRow({ key: "auth/nuevo.json", version: null }, "{}");
  expect(fetchMock.mock.calls[1][0]).toBe(
    "https://abc123.supabase.co/rest/v1/liberty_auth_records");
  expect(fetchMock.mock.calls[1][1].method).toBe("POST");

  fetchMock.mockResolvedValueOnce(Response.json([
    { key: "auth/a.json", version: "v2", data: "{ }" },
  ]));
  await writeAuthRow({ key: "auth/a.json", version: "v1" }, "{ }");
  expect(fetchMock.mock.calls[2][0]).toContain("version=eq.v1");
  expect(fetchMock.mock.calls[2][1].method).toBe("PATCH");

  fetchMock.mockResolvedValueOnce(Response.json([]));
  await expect(writeAuthRow({ key: "auth/a.json", version: "v1" }, "{}"))
    .rejects.toThrow("El registro ha cambiado");
});
