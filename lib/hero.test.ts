import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import {
  defaultHero, defaultHeroContent, getHeroImage, saveHeroSelection, saveHeroText, saveHeroUpload,
} from "@/lib/hero";

afterEach(() => vi.unstubAllEnvs());

it("la portada por defecto es independiente y completa", async () => {
  vi.stubEnv("LIBERTY_DATA_DIR", await mkdtemp(path.join(tmpdir(), "hero-")));
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  const hero = await getHeroImage();
  expect(hero).toEqual({ ...defaultHero, content: defaultHeroContent });
  expect(hero.height).toBeGreaterThan(hero.width);
});

it("sube, extrae metadatos y persiste la foto de portada", async () => {
  vi.stubEnv("LIBERTY_DATA_DIR", await mkdtemp(path.join(tmpdir(), "hero-")));
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  const jpeg = await sharp({ create: { width: 120, height: 160, channels: 3, background: "green" } })
    .jpeg().toBuffer();
  const saved = await saveHeroUpload(new File([jpeg], "portada.jpg", { type: "image/jpeg" }), "Foto vertical", "Pie");
  expect(saved).toMatchObject({ alt: "Foto vertical", caption: "Pie", width: 120, height: 160 });
  expect(saved.metadata).toMatchObject({ format: "jpeg", origin: "web", exifAvailable: false });
  expect(await getHeroImage()).toEqual(saved);
});

it("selecciona una foto publicada conservando metadatos", async () => {
  vi.stubEnv("LIBERTY_DATA_DIR", await mkdtemp(path.join(tmpdir(), "hero-")));
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  const saved = await saveHeroSelection({
    url: "/api/photos/navidad-2026-completa", alt: "Navidad", width: 1206, height: 1595,
    metadata: { format: "jpeg", sizeBytes: 311042, exifAvailable: false, gpsAvailable: false, origin: "instagram" },
  });
  expect((await getHeroImage()).metadata?.origin).toBe("instagram");
  expect(saved.width).toBe(1206);
});

it("cambia el texto de portada sin cambiar la foto y lo conserva al subir otra", async () => {
  vi.stubEnv("LIBERTY_DATA_DIR", await mkdtemp(path.join(tmpdir(), "hero-")));
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  const content = { title: "Nuevo título", intro: "Texto principal nuevo.", secondary: "Texto secundario." };
  const saved = await saveHeroText(content, "Pie nuevo", "Descripción nueva");
  expect(saved).toMatchObject({ url: defaultHero.url, caption: "Pie nuevo", alt: "Descripción nueva", content });
  expect((await getHeroImage()).content).toEqual(content);
  const jpeg = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } })
    .jpeg().toBuffer();
  const uploaded = await saveHeroUpload(new File([jpeg], "nueva.jpg", { type: "image/jpeg" }), "Foto nueva");
  expect(uploaded.content).toEqual(content);
  expect(uploaded.coordinates).toBeNull();
});
