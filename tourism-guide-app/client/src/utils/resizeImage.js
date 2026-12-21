const TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_FILE_MB = 25;

// Shrinks a photo in the browser before it is sent: it uploads faster, is cheaper to analyse, and
// drawing it again removes hidden data inside the file (such as the GPS location it was taken at).
export async function prepareImage(file, maxSide = 1280, quality = 0.85) {
  if (!TYPES.includes(file.type)) throw new Error("Please choose a JPEG, PNG or WebP photo.");
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Please choose a photo under ${MAX_FILE_MB} MB.`);

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo could not be read. Try a different JPEG, PNG or WebP file.");
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("This photo could not be prepared. Try a smaller one.");
  return blob;
}
