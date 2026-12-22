import { randomUUID, randomBytes, scryptSync } from "node:crypto";
import { memberEmail } from "@/lib/admin-auth";
import { passwordSnapshot } from "@/lib/admin-password";
import { writeAuthRecord } from "@/lib/auth-record";

export const testPassword = randomUUID();
const salt = randomBytes(16).toString("hex");
export const memberData = JSON.stringify({
  salt,
  hash: scryptSync(testPassword, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }).toString("hex"),
});

export async function provision() {
  const snapshot = await passwordSnapshot(memberEmail);
  if (snapshot.data !== null) throw new Error("Se requiere almacenamiento de pruebas vacío.");
  await writeAuthRecord(snapshot, memberData);
}
