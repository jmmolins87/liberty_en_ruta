export type UploadAction = "create" | "edit" | "import";

async function sha256(data: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

// Use the same representation on both sides of multipart encoding. Form fields
// can change line endings in transit, and the server discards original filenames.
export async function uploadFingerprint(action: UploadAction, form: FormData) {
  const fields = [];
  for (const [name, value] of form) {
    fields.push([name, typeof value === "string"
      ? value.replace(/\r\n?/g, "\n")
      : [value.type, value.size, await sha256(await value.arrayBuffer())]]);
  }
  return sha256(new TextEncoder().encode(JSON.stringify([action, fields])).buffer);
}
