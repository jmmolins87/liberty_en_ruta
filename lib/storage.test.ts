import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { deletePrivate, privateFile, privateRecords, savePrivate } from "@/lib/storage";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), list: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const token = randomUUID();
const key = "messages/1.json";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", randomUUID());
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", token);
});

it("rechaza el acceso si falta el almacén privado aunque esté configurado el público", async () => {
  vi.stubEnv("INBOX_READ_WRITE_TOKEN", undefined);
  await expect(savePrivate(key, "{}", "application/json")).rejects.toThrow();
  await expect(privateFile(key)).rejects.toThrow();
  await expect(privateRecords("messages")).rejects.toThrow();
  await expect(deletePrivate(key)).rejects.toThrow();
  expect(blob.del).not.toHaveBeenCalled();
  expect(blob.put).not.toHaveBeenCalled();
  expect(blob.get).not.toHaveBeenCalled();
  expect(blob.list).not.toHaveBeenCalled();
});

it("usa el almacén privado para escribir sin sobrescribir ni leer desde la caché", async () => {
  await savePrivate(key, "{}", "application/json");
  expect(blob.put).toHaveBeenCalledWith(key, "{}", expect.objectContaining({
    token, access: "private", allowOverwrite: false, contentType: "application/json",
  }));
  blob.get.mockResolvedValueOnce({ stream: new Response("{}").body });
  expect(await privateFile(key)).toEqual(Buffer.from("{}"));
  expect(blob.get).toHaveBeenCalledWith(key, { access: "private", token, useCache: false });
  blob.get.mockResolvedValueOnce(null);
  await expect(privateFile(key)).rejects.toThrow("Archivo no disponible");
});

it("recupera todas las páginas de mensajes privados sin listar los adjuntos", async () => {
  blob.list
    .mockResolvedValueOnce({ blobs: [{ pathname: key }], cursor: "segunda" })
    .mockResolvedValueOnce({ blobs: [{ pathname: "messages/2.json" }, { pathname: "messages/3.tmp" }] });
  expect(await privateRecords("messages")).toEqual(["messages/2.json", key]);
  expect(blob.list).toHaveBeenLastCalledWith({ prefix: "messages/", cursor: "segunda", token });
});

it("revierte una subida privada con la credencial de la bandeja", async () => {
  const attachment = "attachments/" + randomUUID() + ".webp";
  await deletePrivate(attachment);
  expect(blob.del).toHaveBeenCalledExactlyOnceWith(attachment, { token });
});
