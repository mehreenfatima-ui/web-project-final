import { demoProvider } from "./providers/demo.js";
import { googleVision } from "./providers/googleVision.js";
import { anthropicVision } from "./providers/anthropicVision.js";

// ===========================================================================================
//  THE PLUG-IN POINT.  Choose the recognition service with IMAGE_PROVIDER in server/.env:
//     none       (default) no service connected: the website asks the visitor what they see
//     demo       a fixed fake answer, to demonstrate the feature (not real recognition)
//     google     Google Cloud Vision      (set GOOGLE_VISION_API_KEY)
//     anthropic  a Claude vision model    (set ANTHROPIC_API_KEY)
//  To add another service, write one function: (buffer, mime, { signal }) => { available, labels, landmark }
//  where labels = [{ name, score 0..1 }] and landmark = { name, score } or null, and add it to PROVIDERS.
// ===========================================================================================
const PROVIDERS = { demo: demoProvider, google: googleVision, anthropic: anthropicVision };
const TIMEOUT_MS = 20_000;

export const providerName = () => {
  const name = (process.env.IMAGE_PROVIDER || "none").toLowerCase();
  return name === "none" || name in PROVIDERS ? name : "none"; // an unknown name is treated as "none"
};

// Checks the real type from the first bytes. The Content-Type header and file name can be faked.
export function sniffImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

// Whatever a service returns is treated as untrusted text: only short strings and numbers 0..1 get through
export function sanitizeAnalysis(raw) {
  const labels = (Array.isArray(raw?.labels) ? raw.labels : [])
    .filter((l) => l && typeof l.name === "string" && l.name.trim() && typeof l.score === "number" && Number.isFinite(l.score))
    .map((l) => ({ name: l.name.trim().slice(0, 60), score: Math.min(1, Math.max(0, l.score)) }))
    .slice(0, 25);
  const lm = raw?.landmark;
  const landmark = lm && typeof lm.name === "string" && lm.name.trim()
    ? { name: lm.name.trim().slice(0, 80), score: typeof lm.score === "number" && Number.isFinite(lm.score) ? Math.min(1, Math.max(0, lm.score)) : 0 }
    : null;
  return { available: Boolean(raw?.available), labels, landmark };
}

export async function analyzeImage(buffer, mime) {
  const run = PROVIDERS[providerName()];
  if (!run) return { available: false, labels: [], landmark: null };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return sanitizeAnalysis(await run(buffer, mime, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}
