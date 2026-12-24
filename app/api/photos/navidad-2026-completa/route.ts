import { navidadPhotoBase64 } from "@/lib/instagram-navidad-photo";

export async function GET() {
  return new Response(new Uint8Array(Buffer.from(navidadPhotoBase64, "base64")), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
