import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  createInstagramState,
  exchangeInstagramCode,
  getInstagramAccessToken,
  extractInstagramCode,
  instagramAuthorizationUrl,
  instagramConnectConfigured,
  saveInstagramAppCredentials,
  saveInstagramToken,
  validInstagramState,
} from "@/lib/instagram-connection";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), list: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const files = new Map<string, string>();
const request = new Request("https://www.libertyenruta.com/api/admin/instagram/connect");

beforeEach(() => {
  files.clear();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("LIBERTY_DATA_DIR", undefined);
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID() + randomUUID());
  vi.stubEnv("ADMIN_SITE_URL", "https://www.libertyenruta.com");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("INSTAGRAM_APP_ID", "123456");
  vi.stubEnv("INSTAGRAM_APP_SECRET", randomUUID());
  vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", undefined);
  vi.clearAllMocks();
  blob.get.mockImplementation(async (key: string) => files.has(key)
    ? { stream: new Response(files.get(key)).body } : null);
  blob.put.mockImplementation(async (key: string, value: string, options) => {
    expect(options).toMatchObject({ access: "private", token: process.env.INBOX_READ_WRITE_TOKEN });
    if (files.has(key)) throw new Error("Duplicada");
    files.set(key, value);
    return { url: "https://private.test/" + key };
  });
  blob.list.mockImplementation(async ({ prefix }: { prefix: string }) => ({
    blobs: [...files.keys()].filter(key => key.startsWith(prefix)).map(pathname => ({ pathname })),
  }));
});

afterEach(() => vi.unstubAllGlobals());

it("crea una autorización con estado firmado y ambos permisos", async () => {
  const state = createInstagramState();
  expect(validInstagramState(state, state)).toBe(true);
  expect(validInstagramState(state, state + "x")).toBe(false);
  const url = new URL(await instagramAuthorizationUrl(request, state));
  expect(url.origin + url.pathname).toBe("https://www.instagram.com/oauth/authorize");
  expect(url.searchParams.get("redirect_uri")).toBe("https://www.libertyenruta.com/api/admin/instagram/connect");
  expect(url.searchParams.get("scope")).toBe("instagram_business_basic,instagram_business_content_publish");
});

it("intercambia el código, verifica la cuenta y guarda el token cifrado en privado", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.hostname + url.pathname);
    if (url.hostname === "api.instagram.com") {
      expect(String(init?.body)).toContain("grant_type=authorization_code");
      return Response.json({
        access_token: "short-token",
        user_id: 55,
        permissions: ["instagram_business_basic", "instagram_business_content_publish"],
      });
    }
    if (url.pathname === "/access_token") {
      expect(url.searchParams.get("grant_type")).toBe("ig_exchange_token");
      return Response.json({ access_token: "long-token", token_type: "bearer", expires_in: 5_184_000 });
    }
    expect(init?.headers).toMatchObject({ Authorization: "Bearer long-token" });
    return Response.json({ user_id: "55", username: "liberty_en_ruta" });
  });

  await exchangeInstagramCode("code#_", request);

  expect(calls).toEqual([
    "api.instagram.com/oauth/access_token",
    "graph.instagram.com/access_token",
    "graph.instagram.com/v26.0/me",
  ]);
  expect([...files.values()].join("")).not.toContain("long-token");
  expect(await getInstagramAccessToken()).toBe("long-token");
});

it("renueva automáticamente un token de más de 24 horas y conserva el nuevo cifrado", async () => {
  await saveInstagramToken("old-token", "55", 5_184_000, Date.now() - 25 * 60 * 60 * 1000);
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = new URL(String(input));
    expect(url.pathname).toBe("/refresh_access_token");
    expect(url.searchParams.get("grant_type")).toBe("ig_refresh_token");
    return Response.json({ access_token: "renewed-token", token_type: "bearer", expires_in: 5_184_000 });
  });

  expect(await getInstagramAccessToken()).toBe("renewed-token");
  expect(files.size).toBe(2);
  expect([...files.values()].join("")).not.toContain("renewed-token");
  expect(await getInstagramAccessToken()).toBe("renewed-token");
});

it("guarda las credenciales del asistente cifradas y las usa sin variables de entorno", async () => {
  vi.stubEnv("INSTAGRAM_APP_ID", undefined);
  vi.stubEnv("INSTAGRAM_APP_SECRET", undefined);
  expect(await instagramConnectConfigured()).toBe(false);
  await saveInstagramAppCredentials("987654321", "app-secret-del-asistente-123");
  expect([...files.values()].join("")).not.toContain("app-secret-del-asistente-123");
  expect(await instagramConnectConfigured()).toBe(true);
  const url = new URL(await instagramAuthorizationUrl(request, createInstagramState()));
  expect(url.searchParams.get("client_id")).toBe("987654321");
});

it("extrae el código OAuth pegado como código suelto o URL de vuelta", () => {
  expect(extractInstagramCode("AQD-codigo_123456")).toBe("AQD-codigo_123456");
  expect(extractInstagramCode("https://www.libertyenruta.com/api/admin/instagram/connect?code=AQD-xyz_789&state=abc#_")).toBe("AQD-xyz_789");
  expect(extractInstagramCode("no vale")).toBeNull();
});
