import { expect, it } from "vitest";
import { contactSchema, messageSchema, topics } from "@/lib/validations";

const data = {
  tipo: topics[0], nombre: " Lucía ", email: "lucia@example.org",
  ruta: " Los Caños ", mensaje: "Llegamos al atardecer.", permiso: true,
};

it.each(topics)("acepta %s sin cuenta social ni fotografía", (tipo) => {
  expect(contactSchema.parse({ ...data, tipo })).toMatchObject({ tipo, nombre: "Lucía", ruta: "Los Caños" });
});

it.each([
  { tipo: "publicar" }, { nombre: " a " }, { email: "sin-arroba" }, { ruta: "  xy " },
  { mensaje: "muy corto" }, { mensaje: "a".repeat(5001) }, { permiso: false },
  { foto: new File(["texto"], "foto.pdf", { type: "application/pdf" }) },
  { foto: new File([new Uint8Array(10 * 1024 * 1024 + 1)], "foto.jpg", { type: "image/jpeg" }) },
])("rechaza datos inválidos en la propuesta %#", (change) => {
  expect(contactSchema.safeParse({ ...data, ...change }).success).toBe(false);
});

it.each(["image/jpeg", "image/png", "image/webp"])("acepta %s para su decodificación en el servidor", (type) => {
  const foto = new File(["foto"], "foto", { type });
  expect(contactSchema.parse({ ...data, foto }).foto).toEqual(foto);
});

it("normaliza el correo y admite saltos de línea solo en el mensaje", () => {
  const parsed = messageSchema.parse({
    nombre: "Lucía", email: "  LUCIA@Example.ORG ", ruta: "Los Caños",
    mensaje: "Primera línea.\nSegunda línea del relato.", permiso: true,
  });
  expect(parsed.email).toBe("lucia@example.org");
  expect(parsed.mensaje).toContain("\n");
});

it.each([
  { nombre: "Lucía\r\nBcc: otro@example.org" },
  { ruta: "Ruta\u0000oculta" },
  { mensaje: "Texto con control \u0007 incluido." },
])("rechaza caracteres de control en %#", (change) => {
  expect(contactSchema.safeParse({ ...data, ...change }).success).toBe(false);
});
