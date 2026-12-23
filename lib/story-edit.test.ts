import { memberEmail } from "@/lib/admin-auth";
import { provision, testPassword } from "@/test-support/member";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/stories/edit/route";
import { approve } from "@/test-support/upload";
import publications from "@/content/instagram-stories.json";
import { sessionCookie, signIn } from "@/lib/admin-auth";
import { getStories, saveLocation, storyVersion, type Story } from "@/lib/stories";
import { requestCode, uploadMailConfig, verifyCode } from "@/lib/upload-approval";

vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: async () => {},
}));
const blob = vi.hoisted(() => ({ get: vi.fn(), list: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const origin = "https://viaje.test";
const store = "https://test.public.blob.vercel-storage.com/";
const files = new Map<string, string | Uint8Array<ArrayBuffer>>();
const user = memberEmail;
const password = testPassword;
const original = publications.find(story => story.slug === "murallas-de-noviembre")!;
const edited = {
  title: "De la muralla a la plaza", summary: "Entramos por la puerta sur y seguimos bajo los soportales.",
  startDate: "2026-11-06", endDate: "2026-11-08",
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.stubEnv("ADMIN_SESSION_SECRET", randomUUID());
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", undefined);

  files.clear();
  vi.clearAllMocks();
  const records = new Map<string, { data: string; etag: string }>();
  blob.get.mockImplementation(async (pathname: string) => {
    const record = records.get(pathname);
    return record ? { stream: new Response(record.data).body, blob: { etag: record.etag } } : null;
  });
  blob.put.mockImplementation(async (pathname: string, data: string | Buffer, options) => {
    if (pathname.startsWith("auth/")) {
      expect(options.access).toBe("private");
      expect(options.token).toBe(process.env.INBOX_READ_WRITE_TOKEN);
      expect(options.ifMatch).toBe(records.get(pathname)?.etag);
      records.set(pathname, { data: String(data), etag: randomUUID() });
      return { pathname };
    }
    if (files.has(pathname)) throw new Error("Intento de sobrescribir un objeto de Blob");
    files.set(pathname, typeof data === "string" ? data : new Uint8Array(data));
    return { pathname, url: store + pathname };
  });
  blob.list.mockImplementation(async ({ prefix }: { prefix: string }) => ({
    blobs: [...files.keys()].filter(key => key.startsWith(prefix)).map(pathname => ({ pathname, url: store + pathname })),
    hasMore: false,
  }));
  vi.stubGlobal("fetch", async (url: string) => {
    if (!url.startsWith(store)) throw new Error("Petición fuera del almacén de pruebas");
    const data = files.get(url.slice(store.length));
    return data === undefined ? new Response(null, { status: 404 }) : new Response(data);
  });
  await provision();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function formFor(story: Story, ids = ["3", "0"]) {
  const form = new FormData();
  const fields = {
    ...edited, slug: story.slug, version: storyVersion(story),
    location: story.location ?? "", region: story.region ?? "",
    latitude: String(story.coordinates?.latitude ?? ""), longitude: String(story.coordinates?.longitude ?? ""),
  };
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  ids.forEach((id, i) => {
    form.append("photoId", id);
    form.append("alt", "Parada " + (i + 1));
  });
  return form;
}

async function submit(body: FormData, member = true, source = origin, approved = false) {
  const request = new NextRequest(origin + "/api/admin/stories/edit", {
    method: "POST", headers: { origin: source }, body,
  });
  request.headers.set("content-length", String((await request.clone().arrayBuffer()).byteLength));
  if (member) request.cookies.set(sessionCookie.name, (await signIn(user, password))!);
  if (approved) await approve(request, body, "edit");
  return POST(request);
}

async function readEdited() {
  const stories = await getStories();
  const matches = stories.filter(story => story.slug === original.slug);
  expect(matches).toHaveLength(1);
  return matches[0];
}

it("retira la ubicación de una importada, intercala fotos nuevas y conserva el origen y el orden elegido", async () => {
  const form = formFor(original, ["3", "new", "0"]);
  for (const field of ["latitude", "longitude", "location", "region"]) form.set(field, "");
  const png = await sharp({ create: { width: 7, height: 4, channels: 3, background: "blue" } }).png().toBuffer();
  form.append("photos", new File([png], "plaza.png", { type: "image/png" }));
  expect((await submit(form)).status).toBe(403);
  expect(files.size).toBe(0);
  expect((await submit(form, true, origin, true)).ok).toBe(true);

  const story = await readEdited();
  expect(story).toMatchObject({ ...edited, slug: original.slug, source: original.source, coordinates: null, location: null, region: null });
  expect(story.photos).toEqual([
    { ...original.photos[3], alt: "Parada 1" },
    expect.objectContaining({ width: 7, height: 4, alt: "Parada 2" }),
    { ...original.photos[0], alt: "Parada 3" },
  ]);
  expect(story.photos[1].url.startsWith(store)).toBe(true);
  expect(files.get(story.photos[1].url.slice(store.length))).toBeInstanceOf(Uint8Array);
  expect(blob.del).not.toHaveBeenCalled();
  expect(original.photos).toHaveLength(6);
});

it("una corrección de ubicación posterior conserva la edición de texto, fechas y fotos", async () => {
  expect((await submit(formFor(original))).ok).toBe(true);
  const story = await readEdited();
  vi.setSystemTime(new Date("2026-12-20T12:01:00Z"));
  const change = {
    slug: original.slug, location: "Medinaceli", region: "Soria",
    coordinates: { latitude: 41.17, longitude: -2.43, source: "" as const },
  };
  await saveLocation(change);
  expect(await readEdited()).toMatchObject({ ...change, ...edited, source: original.source, photos: story.photos });
});

it("rechaza una edición obsoleta sin perder los cambios ya guardados", async () => {
  const stale = formFor(original);
  stale.set("title", "Cambios en otra pestaña");
  expect((await submit(formFor(original))).ok).toBe(true);
  const story = await readEdited();
  expect(storyVersion(story)).not.toBe(storyVersion(original));
  blob.put.mockClear();
  expect((await submit(stale)).status).toBe(409);
  expect(blob.put).not.toHaveBeenCalled();
  expect(await readEdited()).toEqual(story);
});

it("impide editar sin sesión y desde otro origen", async () => {
  expect((await submit(formFor(original), false)).status).toBe(401);
  expect((await submit(formFor(original), true, "https://otro.test")).status).toBe(403);
  expect(blob.put).not.toHaveBeenCalled();
});

it.each([
  ["índice inventado", ["0", "99"]],
  ["índice repetido", ["0", "0"]],
  ["foto nueva sin archivo", ["new", "0"]],
] as const)("rechaza un álbum con %s antes de guardarlo", async (_, ids) => {
  expect((await submit(formFor(original, [...ids]))).status).toBe(400);
  expect(blob.put).not.toHaveBeenCalled();
});

it("rechaza un intervalo de viaje invertido", async () => {
  const form = formFor(original);
  form.set("endDate", "2026-11-05");
  expect((await submit(form)).status).toBe(400);
  expect(blob.put).not.toHaveBeenCalled();
});

it("conserva los puntos al mover una foto, redondeados salvo confirmación, y permite borrarlos", async () => {
  const form = formFor(original, ["2", "0"]);
  for (const [latitude, longitude] of [["41,06461", "-2.64137"], ["40.55", "-1.65"]]) {
    form.append("photoLatitude", latitude);
    form.append("photoLongitude", longitude);
  }
  expect((await submit(form)).ok).toBe(true);
  const updated = await readEdited();
  // Without the gpsExact confirmation the exact point is rounded to ~100 m.
  expect(updated.photos[0]).toMatchObject({ url: original.photos[2].url, point: { latitude: 41.065, longitude: -2.641 } });
  expect(updated.photos[1]).toMatchObject({ url: original.photos[0].url, point: { latitude: 40.55, longitude: -1.65 } });
  expect(updated.coordinates).toMatchObject({ latitude: 41.065, longitude: -2.641 });

  const moved = formFor(updated, ["1", "0"]);
  moved.set("gpsExact", "on");
  moved.append("photoLatitude", "40.55");
  moved.append("photoLongitude", "-1.65");
  moved.append("photoLatitude", "");
  moved.append("photoLongitude", "");
  expect((await submit(moved)).ok).toBe(true);
  const final = await readEdited();
  expect(final.photos[0]).toMatchObject({ url: original.photos[0].url, point: { latitude: 40.55, longitude: -1.65 } });
  expect(final.photos[1].point).toBeUndefined();
  expect(final.photos[1]).toMatchObject({ url: original.photos[2].url, alt: "Parada 2" });
});

// Upload approval codes: scoped per operation and session, cooldown only
// after a successful send, recipient from the activation address when set.
function approvalRequest(session = "sesion-de-prueba") {
  const request = new NextRequest(origin + "/api/admin/upload-approval", {
    method: "POST", headers: { origin },
  });
  request.cookies.set(sessionCookie.name, session);
  return request;
}
const mailConfig = {
  email: "miembro@example.test", emails: ["miembro@example.test"],
  from: "sender@example.test", apiKey: "clave", origin,
};
function codeForm(operation: string, fingerprint = "a".repeat(64), count = "1") {
  const form = new FormData();
  form.set("operation", operation);
  form.set("fingerprint", fingerprint);
  form.set("count", count);
  return form;
}
function stubMailbox(failFirst = false) {
  const codes: string[] = [];
  const recipients: string[][] = [];
  let fail = failFirst;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    expect(url).toBe("https://api.resend.com/emails");
    if (fail) {
      fail = false;
      return new Response(null, { status: 500 });
    }
    const mail = JSON.parse(String(init?.body));
    recipients.push(mail.to);
    codes.push(/^Código para aprobar la subida: (\d{6})\b/.exec(mail.text)?.[1] ?? "");
    return Response.json({ id: "local" });
  });
  return { codes, recipients };
}

it("el código va al correo de activación si está configurado y si no al de recuperación", () => {
  vi.stubEnv("ADMIN_SITE_URL", origin);
  vi.stubEnv("ADMIN_MAIL_FROM", "sender@example.test");
  vi.stubEnv("RESEND_API_KEY", randomUUID());
  vi.stubEnv("ADMIN_RECOVERY_EMAIL", memberEmail);
  expect(uploadMailConfig()?.email).toBe(memberEmail);
  vi.stubEnv("ADMIN_ACTIVATION_EMAIL", "miembro@example.test");
  expect(uploadMailConfig()?.email).toBe(memberEmail);
  expect(uploadMailConfig()?.emails).toEqual([memberEmail, "miembro@example.test"]);
});

it("un envío fallido no inicia el enfriamiento y uno correcto sí", async () => {
  const { codes, recipients } = stubMailbox(true);
  await expect(requestCode(approvalRequest(), mailConfig, codeForm("create"))).rejects.toThrow();
  const sent = await requestCode(approvalRequest(), mailConfig, codeForm("create"));
  expect(sent.status).toBe(200);
  expect(recipients).toEqual([["miembro@example.test"]]);
  expect(codes[0]).toMatch(/^\d{6}$/);
  const tooSoon = await requestCode(approvalRequest(), mailConfig, codeForm("create"));
  expect(tooSoon.status).toBe(429);
});

it("los códigos de crear y editar conviven y solo sirven en su sesión y operación", async () => {
  const { codes } = stubMailbox();
  const create = await (await requestCode(approvalRequest(), mailConfig, codeForm("create"))).json();
  const edit = await (await requestCode(
    approvalRequest(), mailConfig, codeForm("edit", "b".repeat(64)))).json();
  expect(codes).toHaveLength(2);

  const verify = (id: string, code: string, operation: string, session?: string) => {
    const form = new FormData();
    form.set("id", id);
    form.set("code", code);
    form.set("operation", operation);
    return verifyCode(approvalRequest(session), mailConfig, form);
  };
  // Wrong session and wrong operation do not consume the create code.
  expect((await verify(create.id, codes[0], "create", "otra-sesion")).status).toBe(403);
  expect((await verify(create.id, codes[0], "edit")).status).toBe(403);
  const granted = await verify(create.id, codes[0], "create");
  expect(granted.status).toBe(200);
  expect((await granted.json()).grant).toMatch(/^[a-f0-9]{64}$/);
  // The edit code is still pending after the create code was used.
  expect((await verify(edit.id, codes[1], "edit")).status).toBe(200);
});

it("rechaza pedir código para más de 20 fotos", async () => {
  stubMailbox();
  const response = await requestCode(approvalRequest(), mailConfig, codeForm("create", "a".repeat(64), "21"));
  expect(response.status).toBe(400);
});
