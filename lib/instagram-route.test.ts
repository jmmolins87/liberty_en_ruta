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

const preview = { items: [{ key: "DhQCTPSDlBe." + "a".repeat(64) }], skipped: 0, truncated: false };
const origin = "https://www.libertyenruta.com";

function get() {
  return new NextRequest(origin + "/api/admin/instagram", {
    headers: { cookie: "liberty-member=sesion" },
  });
}

function post(keys: string[]) {
  const body = new FormData();
  for (const key of keys) body.append("selection", key);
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
