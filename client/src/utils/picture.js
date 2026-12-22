import { TUNING } from "./pictureAnalysis.js";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

// Reads a picture chosen by the visitor into a small grid of pixels for analysis. Nothing is uploaded anywhere.
// Returns { pixels: { data, width, height } (tiny, for the quick guess), blob (a 640 px JPEG, for the AI model), url (only to SHOW the picture) }.
export async function readPicture(file) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG, PNG, WebP...).");
  if (file.size > MAX_FILE_BYTES) throw new Error("That picture is larger than 25 MB. Choose a smaller one.");

  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This browser cannot read that picture. Try a JPG or PNG.");
  }

  const scale = Math.min(1, TUNING.analysisSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff"; // transparent areas count as white
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high"; // averages neighbouring pixels when shrinking, so thin edges (snow, wires) are not lost
  ctx.drawImage(bitmap, 0, 0, width, height);

  // A bigger copy (longest side 640 px, a JPEG without any hidden data such as GPS) for the AI model
  const scale2 = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
  const big = document.createElement("canvas");
  big.width = Math.max(1, Math.round(bitmap.width * scale2)); big.height = Math.max(1, Math.round(bitmap.height * scale2));
  const bigCtx = big.getContext("2d");
  bigCtx.fillStyle = "#ffffff"; bigCtx.fillRect(0, 0, big.width, big.height);
  bigCtx.imageSmoothingEnabled = true; bigCtx.imageSmoothingQuality = "high";
  bigCtx.drawImage(bitmap, 0, 0, big.width, big.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => big.toBlob(resolve, "image/jpeg", 0.9)) ?? file;

  return { pixels: { data: ctx.getImageData(0, 0, width, height).data, width, height }, url: URL.createObjectURL(file), blob };
}
