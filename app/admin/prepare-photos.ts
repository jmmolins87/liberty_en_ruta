const maxBytes = 4_000_000;
const maxFiles = 10;

export function photoError(files: File[]) {
  if (!files.length || files.length > maxFiles) return "Selecciona de una a diez fotos.";
  if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size)) {
    return "Selecciona fotos en formato JPEG, PNG o WebP.";
  }
  return "";
}

export async function compressPhoto(file: File, target: number) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    let scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (!blob) throw new Error();
      if (blob.size <= target) return new File([blob], "foto.jpg", { type: blob.type });
      scale *= Math.sqrt(target / blob.size) * 0.93;
    }
    throw new Error();
  } finally {
    bitmap.close();
  }
}

export async function preparePhotos(data: FormData) {
  const files = data.getAll("photos").filter((entry) => entry instanceof File);
  const error = photoError(files);
  if (error) return error;
  if (files.reduce((total, file) => total + file.size, 0) <= maxBytes) return "";

  data.delete("photos");
  // Process one at a time to keep decoded camera images out of memory on mobile.
  const target = Math.floor(maxBytes / files.length);
  try {
    for (const file of files) {
      data.append("photos", file.size <= target ? file : await compressPhoto(file, target));
    }
    return "";
  } catch {
    return "No se han podido preparar las fotos. Prueba con archivos más pequeños.";
  }
}
