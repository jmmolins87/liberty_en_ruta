import { NextRequest, NextResponse } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/admin/instagram/route";

const mocks = vi.hoisted(() => ({
  role: vi.fn(),
  member: vi.fn(),
  token: vi.fn(),
  oauthPreview: vi.fn(),
  publicPreview: vi.fn(),
  importOauth: vi.fn(),
  importPublic: vi.fn(),
  approval: vi.fn(),
  destination: vi.fn(),
  outgoing: vi.fn(),
  publishExisting: vi.fn(),
  publishHero: vi.fn(),
  clearDirty: vi.fn(),
  stories: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  sessionCookie: { name: "liberty-member" },
  sessionRole: mocks.role,
  isMember: mocks.member,
  sameOrigin: () => true,
}));
vi.mock("@/lib/admin-response", () => ({
  adminResponse: (status: number, error?: string) =>
    NextResponse.json(error ? { error } : {}, { status }),
  checkForm: () => null,
}));
vi.mock("@/lib/instagram-connection", () => ({
  getInstagramAccessToken: mocks.token,
  instagramConnectConfigured: () => false,
}));
vi.mock("@/lib/instagram-import", () => ({
  instagramPreview: mocks.oauthPreview,
  publicInstagramPreview: mocks.publicPreview,
  importSelection: mocks.importOauth,
  importPublicSelection: mocks.importPublic,
}));
vi.mock("@/lib/upload-approval", () => ({
  requireUploadApproval: mocks.approval,
}));
vi.mock("@/lib/instagram-publish", () => ({
  instagramDestination: mocks.destination,
}));
vi.mock("@/lib/instagram-sync", () => ({
  outgoingInstagramReview: mocks.outgoing,
  publishExistingStory: mocks.publishExisting,
  publishExistingHero: mocks.publishHero,
  clearStoryInstagramDirty: mocks.clearDirty,
}));
vi.mock("@/lib/stories", () => ({ getStories: mocks.stories }));

const preview = { items: [{ key: "DhQCTPSDlBe." + "a".repeat(64) }], skipped: 0, truncated: false };
const origin = "https://www.libertyenruta.com";

function get() {
  return new NextRequest(origin + "/api/admin/instagram", {
    headers: { cookie: "liberty-member=sesion" },
  });
}

function post(keys: string[], field = "selection") {
  const body = new FormData();
  for (const key of keys) body.append(field, key);
  return new NextRequest(origin + "/api/admin/instagram", {
    method: "POST",
    headers: { origin, cookie: "liberty-member=sesion" },
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  mocks.role.mockResolvedValue("member");
  mocks.member.mockResolvedValue(true);
  mocks.token.mockResolvedValue(null);
  mocks.publicPreview.mockResolvedValue(preview);
  mocks.approval.mockResolvedValue(null);
  mocks.destination.mockResolvedValue("disabled");
  mocks.outgoing.mockResolvedValue([]);
  mocks.publishExisting.mockResolvedValue("stories");
  mocks.publishHero.mockResolvedValue("stories");
  mocks.clearDirty.mockResolvedValue(undefined);
  mocks.stories.mockResolvedValue([{ slug: "ruta-web", title: "Ruta web" }]);
});

it("sin token comprueba el perfil público al entrar, también en la demo", async () => {
  mocks.role.mockResolvedValue("demo");
  const response = await GET(get());
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    source: "public", items: preview.items,
  });
  expect(mocks.publicPreview).toHaveBeenCalledTimes(1);
  expect(mocks.oauthPreview).not.toHaveBeenCalled();
});

it("con token OAuth comprueba primero por la vía oficial", async () => {
  mocks.token.mockResolvedValue("token");
  mocks.oauthPreview.mockResolvedValue({ ...preview, items: [] });
  const response = await GET(get());
  await expect(response.json()).resolves.toMatchObject({ source: "oauth" });
  expect(mocks.publicPreview).not.toHaveBeenCalled();
});

it("si Instagram bloquea la comprobación pública degrada sin romper el panel", async () => {
  mocks.publicPreview.mockRejectedValue(new Error("429"));
  const response = await GET(get());
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    disabled: true,
    publicCheckFailed: true,
    profileUrl: "https://www.instagram.com/liberty_en_ruta/",
  });
});

it("la demo no puede importar y el miembro importa por clave shortcode.hash", async () => {
  const key = "DhQCTPSDlBe." + "a".repeat(64);
  mocks.member.mockResolvedValue(false);
  expect((await POST(post([key]))).status).toBe(401);
  expect(mocks.importPublic).not.toHaveBeenCalled();

  mocks.member.mockResolvedValue(true);
  mocks.importPublic.mockResolvedValue([key]);
  const response = await POST(post([key]));
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ saved: [key] });
  expect(mocks.importPublic).toHaveBeenCalledWith([key]);
  expect(mocks.approval).toHaveBeenCalled();
});

it("rechaza claves que no sean shortcode.hash o id.hash, como URLs del navegador", async () => {
  const response = await POST(post(["https://www.instagram.com/p/DhQCTPSDlBe/"]));
  expect(response.status).toBe(400);
  expect(mocks.importPublic).not.toHaveBeenCalled();
  expect(mocks.approval).not.toHaveBeenCalled();
});

it("cada revisión incluye las historias web pendientes y si se puede publicar", async () => {
  mocks.outgoing.mockResolvedValue([{ slug: "ruta-web", title: "Ruta web" }]);
  const response = await GET(get());
  await expect(response.json()).resolves.toMatchObject({
    source: "public",
    connected: false,
    destination: "disabled",
    outgoing: [{ slug: "ruta-web" }],
    outgoingError: false,
  });
});

it("si la revisión saliente falla avisa sin ocultar las novedades entrantes", async () => {
  mocks.outgoing.mockRejectedValue(new Error("Blob no disponible"));
  const response = await GET(get());
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    items: preview.items, outgoing: [], outgoingError: true,
  });
});

it("publica en Instagram solo tras confirmación y revalidando que sigue pendiente", async () => {
  mocks.destination.mockResolvedValue("stories");
  mocks.outgoing.mockResolvedValue([{ slug: "ruta-web" }]);
  const response = await POST(post(["ruta-web", "ya-sincronizada"], "publish"));
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({
    results: [
      { slug: "ruta-web", result: "stories" },
      { slug: "ya-sincronizada", result: "already-synced" },
    ],
  });
  expect(mocks.publishExisting).toHaveBeenCalledTimes(1);
  expect(mocks.publishExisting).toHaveBeenCalledWith(
    expect.objectContaining({ slug: "ruta-web" }), "stories");
  // No upload-approval email for publishing existing web stories.
  expect(mocks.approval).not.toHaveBeenCalled();
});

it("sin conectar no publica nada y lo explica", async () => {
  mocks.destination.mockResolvedValue("disabled");
  const response = await POST(post(["ruta-web"], "publish"));
  expect(response.status).toBe(409);
  await expect(response.json()).resolves.toMatchObject({
    error: expect.stringContaining("No se ha publicado nada"),
  });
  expect(mocks.publishExisting).not.toHaveBeenCalled();
});

it("la demo no puede publicar en Instagram", async () => {
  mocks.member.mockResolvedValue(false);
  mocks.destination.mockResolvedValue("stories");
  expect((await POST(post(["ruta-web"], "publish"))).status).toBe(401);
  expect(mocks.publishExisting).not.toHaveBeenCalled();
});
