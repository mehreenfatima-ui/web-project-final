// Talks to the AI model worker. The first call downloads the model (about 154 MB); the browser keeps it for next time.
let worker = null;
const waiting = new Map(); // job id -> { resolve, reject, onStatus }
let next = 0;
let megabytes = 0;

const failAll = (message) => {
  for (const w of waiting.values()) w.reject(new Error(message));
  waiting.clear();
  worker?.terminate();
  worker = null;
};

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./clip.worker.js", import.meta.url), { type: "module" });
  worker.onerror = () => failAll("The AI model could not start in this browser. Try a recent Chrome, Edge, Firefox or Safari.");
  worker.onmessage = ({ data }) => {
    if (data.type === "progress") { megabytes = data.mb; waiting.forEach((w) => w.onStatus?.({ phase: "downloading", mb: megabytes })); return; }
    const w = waiting.get(data.id);
    if (!w) return;
    if (data.type === "status") { w.onStatus?.({ phase: data.phase }); return; }
    waiting.delete(data.id);
    if (data.type === "result") w.resolve({ image: data.image, vectors: data.vectors });
    else w.reject(new Error("The AI model could not load. Check your internet connection (needed once, to download it) and try again."));
  };
  return worker;
}

// blob: the photo; texts: every sentence to compare it with.
// onStatus gets { phase: "downloading", mb } | { phase: "preparing" } | { phase: "thinking" }
// Resolves to { image: Float32Array, vectors: Float32Array[] }  (vectors[i] belongs to texts[i])
export function analyzeWithClip(blob, texts, onStatus) {
  return new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject, onStatus });
    try { getWorker().postMessage({ id, blob, texts }); } catch (err) { waiting.delete(id); reject(err); }
  });
}
