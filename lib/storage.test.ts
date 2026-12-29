import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { deletePrivate, privateFile, privateRecords, savePrivate } from "@/lib/storage";
import type { FakeObjectStorage } from "@/test-support/fake-object-storage";

const fake = vi.hoisted(() => ({ current: null as unknown as FakeObjectStorage }));
vi.mock("@/lib/object-storage", async () => {
  const { createFakeObjectStorage } = await import("@/test-support/fake-object-storage");
  fake.current = createFakeObjectStorage();
  return fake.current;
});

const key = "messages/1.json";

beforeEach(() => {
  fake.current.__reset();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("LIBERTY_SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", "sb_secret_test");
});

it("rechaza el acceso si falta el almacén privado en producción", async () => {
  vi.stubEnv("LIBERTY_SUPABASE_SECRET_KEY", undefined);
  await expect(savePrivate(key, "{}", "application/json")).rejects.toThrow();
  await expect(privateFile(key)).rejects.toThrow();
  await expect(privateRecords("messages")).rejects.toThrow();
  await expect(deletePrivate(key)).rejects.toThrow();
  expect(fake.current.putObject).not.toHaveBeenCalled();
  expect(fake.current.getObject).not.toHaveBeenCalled();
  expect(fake.current.listObjects).not.toHaveBeenCalled();
  expect(fake.current.deleteObjects).not.toHaveBeenCalled();
});

it("usa el bucket privado para escribir sin sobrescribir", async () => {
  await savePrivate(key, "{}", "application/json");
  expect(fake.current.putObject).toHaveBeenCalledWith(
    "private", key, "{}", "application/json");
  expect(fake.current.__buckets.public.size).toBe(0);
  expect(await privateFile(key)).toEqual(Buffer.from("{}"));
  expect(fake.current.getObject).toHaveBeenCalledWith("private", key);
  await expect(savePrivate(key, "{}", "application/json")).rejects.toThrow();
  await expect(privateFile("messages/ausente.json")).rejects.toThrow("Archivo no disponible");
});

it("lista los mensajes privados sin listar los adjuntos", async () => {
  await savePrivate(key, "{}", "application/json");
  await savePrivate("messages/2.json", "{}", "application/json");
  await savePrivate("messages/3.tmp", "x", "text/plain");
  await savePrivate("attachments/foto.webp", "x", "image/webp");
  expect(await privateRecords("messages")).toEqual(["messages/2.json", key]);
  expect(fake.current.listObjects).toHaveBeenCalledWith("private", "messages");
});

it("revierte una subida privada en el bucket privado", async () => {
  const attachment = "attachments/" + randomUUID() + ".webp";
  await savePrivate(attachment, "x", "image/webp");
  await deletePrivate(attachment);
  expect(fake.current.deleteObjects).toHaveBeenCalledExactlyOnceWith("private", [attachment]);
  expect(fake.current.__buckets.private.has(attachment)).toBe(false);
});
