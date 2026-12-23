const maxBytes = 4_000_000;

// Keep in sync with the server-side limit in lib/admin-story.ts and lib/stories.ts.
export const maxPhotos = 20;
export const photoAccept = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

const standardTypes = ["image/jpeg", "image/png", "image/webp"];

// iPhone photos are often HEIC/HEIF. Some browsers (notably Safari) can decode
// them natively, which lets us convert to JPEG on the device with no extra
// dependency; where the browser cannot, we say so plainly instead of failing
// later on the server. The server also accepts HEIF when its image library
// can decode it, as a second line of defence.
export function isHeicPhoto(file: File) {
  return file.type === "image/heic" || file.type === "image/heif" ||
    (!file.type && /\.(?:heic|heif)$/i.test(file.name));
}

export const heicProblem =
  "Este navegador no ha podido convertir una foto HEIC/HEIF. Exporta esa foto como JPEG " +
  "(en iPhone: Ajustes → Cámara → Formatos → Más compatible, o comparte la foto como JPEG) y vuelve a seleccionarla.";

export function photoError(files: File[]) {
  if (!files.length) return "Selecciona al menos una foto.";
  if (files.length > maxPhotos) {
    return `Puedes subir como máximo ${maxPhotos} fotos por historia. Has seleccionado ${files.length}; quita ${files.length - maxPhotos} y vuelve a intentarlo.`;
  }
  if (files.some((file) => (!standardTypes.includes(file.type) && !isHeicPhoto(file)) || !file.size)) {
    return "Selecciona fotos en formato JPEG, PNG, WebP o HEIC/HEIF.";
  }
  return "";
}

export async function compressPhoto(file: File, target: number) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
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

// Convert a HEIC/HEIF photo to JPEG on the device when the browser can decode
// it. Metadata (date, GPS) is read from the original before this runs, so the
// converted copy intentionally carries no EXIF.
export async function normalizePhoto(file: File) {
  if (!isHeicPhoto(file)) return file;
  try {
    return await compressPhoto(file, maxBytes);
  } catch {
    throw new Error(heicProblem);
  }
}

export async function preparePhotos(data: FormData) {
  const files = data.getAll("photos").filter((entry) => entry instanceof File);
  const error = photoError(files);
  if (error) return error;

  // Process one at a time to keep decoded camera images out of memory on mobile.
  const normalized: File[] = [];
  for (const file of files) {
    try {
      normalized.push(await normalizePhoto(file));
    } catch (problem) {
      return problem instanceof Error && problem.message === heicProblem
        ? heicProblem
        : "No se han podido preparar las fotos. Prueba con archivos más pequeños.";
    }
  }
  if (normalized.reduce((total, file) => total + file.size, 0) <= maxBytes) {
    if (normalized.some((file, index) => file !== files[index])) {
      data.delete("photos");
      for (const file of normalized) data.append("photos", file);
    }
    return "";
  }

  data.delete("photos");
  const target = Math.floor(maxBytes / normalized.length);
  try {
    for (const file of normalized) {
      data.append("photos", file.size <= target ? file : await compressPhoto(file, target));
    }
    return "";
  } catch {
    return "No se han podido preparar las fotos. Prueba con archivos más pequeños.";
  }
}
