import { expect, it } from "vitest";
import { isOptimizablePhotoUrl } from "@/lib/photo-image";

it("optimiza fotos propias de Blob y de la ruta local", () => {
  expect(isOptimizablePhotoUrl("https://abc123.public.blob.vercel-storage.com/photos/x.webp")).toBe(true);
  expect(isOptimizablePhotoUrl("/api/photos/navidad-2026-completa")).toBe(true);
});

it("deja tal cual CDN externos y vistas previas locales", () => {
  expect(isOptimizablePhotoUrl("https://scontent.cdninstagram.com/v/t51/x.jpg")).toBe(false);
  expect(isOptimizablePhotoUrl("https://lh3.googleusercontent.com/x")).toBe(false);
  expect(isOptimizablePhotoUrl("blob:http://localhost/1234")).toBe(false);
  expect(isOptimizablePhotoUrl("data:image/png;base64,AAAA")).toBe(false);
});
