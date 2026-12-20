// Runs the AI vision model (CLIP) in the background so the page never freezes. Everything happens inside the visitor's browser:
// the photo is never uploaded. The model files (about 154 MB) are downloaded once from Hugging Face and kept by the browser.
import { AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from "@huggingface/transformers";
import { MODEL } from "./visualConcepts.js";

let loading = null;                 // the models are loaded once, on first use, and kept for the next photos
const downloaded = new Map();       // file -> bytes downloaded so far
const textCache = new Map();        // sentence -> its vector (computed once per visit)

function report(p) {
  if (p?.status === "progress" && typeof p.loaded === "number") {
    downloaded.set(p.file, p.loaded);
    self.postMessage({ type: "progress", mb: Math.round([...downloaded.values()].reduce((a, b) => a + b, 0) / 1e6) });
  }
}

function load() {
  loading ??= (async () => {
    const models = { dtype: "q8", progress_callback: report }; // "q8" = the small files, about 154 MB instead of about 600 MB
    const [tokenizer, processor, textModel, visionModel] = await Promise.all([
      AutoTokenizer.from_pretrained(MODEL, { progress_callback: report }),
      AutoProcessor.from_pretrained(MODEL, { progress_callback: report }),
      CLIPTextModelWithProjection.from_pretrained(MODEL, models),
      CLIPVisionModelWithProjection.from_pretrained(MODEL, models),
    ]);
    return { tokenizer, processor, textModel, visionModel };
  })().catch((err) => { loading = null; throw err; }); // allow a retry after a failed download
  return loading;
}

async function handle({ id, blob, texts }) {
  try {
    const m = await load();
    self.postMessage({ type: "status", id, phase: "preparing" });

    const missing = [...new Set(texts)].filter((t) => !textCache.has(t));
    for (let i = 0; i < missing.length; i += 32) {
      const batch = missing.slice(i, i + 32);
      const { text_embeds } = await m.textModel(m.tokenizer(batch, { padding: true, truncation: true }));
      const dim = text_embeds.dims[1];
      batch.forEach((t, j) => textCache.set(t, Float32Array.from(text_embeds.data.slice(j * dim, (j + 1) * dim))));
    }

    self.postMessage({ type: "status", id, phase: "thinking" });
    const url = URL.createObjectURL(blob);
    let image;
    try {
      const { image_embeds } = await m.visionModel(await m.processor(await RawImage.read(url)));
      image = Float32Array.from(image_embeds.data);
    } finally {
      URL.revokeObjectURL(url);
    }
    self.postMessage({ type: "result", id, image, vectors: texts.map((t) => textCache.get(t)) });
  } catch (err) {
    console.error("AI model problem:", err);
    self.postMessage({ type: "error", id, message: String(err?.message || err) });
  }
}

// one photo at a time
let chain = Promise.resolve();
self.onmessage = (e) => { chain = chain.then(() => handle(e.data)); };
