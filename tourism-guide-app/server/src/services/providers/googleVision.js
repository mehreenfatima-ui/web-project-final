// Google Cloud Vision: one call returns labels (what is in the picture) and landmarks (which famous place it is).
// Needs GOOGLE_VISION_API_KEY in server/.env. Docs: https://cloud.google.com/vision/docs/request
export async function googleVision(buffer, mime, { signal } = {}) {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) throw new Error("GOOGLE_VISION_API_KEY is not set");

  const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [{
        image: { content: buffer.toString("base64") },
        features: [{ type: "LABEL_DETECTION", maxResults: 20 }, { type: "LANDMARK_DETECTION", maxResults: 3 }],
      }],
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Google Vision answered with status ${res.status}`);

  const r = (await res.json()).responses?.[0] ?? {};
  if (r.error) throw new Error(`Google Vision error: ${r.error.message}`);
  const landmark = r.landmarkAnnotations?.[0];
  return {
    available: true,
    labels: (r.labelAnnotations ?? []).map((l) => ({ name: l.description, score: l.score })),
    landmark: landmark ? { name: landmark.description, score: landmark.score } : null,
  };
}
