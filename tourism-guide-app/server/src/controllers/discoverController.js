import { analyzeImage, providerName, sniffImageType } from "../services/imageAnalyzer.js";
import { matchLandmark } from "../services/landmarkMatch.js";
import { labelsToInterests } from "../utils/imageLabels.js";

const NOT_CONNECTED = "Photo recognition is not connected yet. Choose what you see in the photo and we will find similar places.";
const UNAVAILABLE = "Photo recognition is temporarily unavailable. Choose what you see in the photo instead.";

// GET /api/discover/status -> is a recognition service connected?
export function status(req, res) {
  const provider = providerName();
  res.json({ provider, available: provider !== "none", demo: provider === "demo" });
}

// POST /api/discover/analyze   (body = the image file itself)
// The photo is looked at once and thrown away: it is never saved.
export async function analyze(req, res, next) {
  try {
    const photo = req.body;
    const mime = sniffImageType(photo);
    if (!mime) return res.status(415).json({ message: "Please upload a JPEG, PNG or WebP photo." });

    const provider = providerName();
    let analysis = { available: false, labels: [], landmark: null };
    let note = provider === "none" ? NOT_CONNECTED : null;

    if (provider !== "none") {
      try {
        analysis = await analyzeImage(photo, mime);
      } catch (err) {
        console.error(`[discover] ${provider} failed:`, err.message); // details stay in the server log
        note = UNAVAILABLE;
      }
    }

    res.json({
      available: analysis.available,
      provider,
      demo: provider === "demo",
      interests: labelsToInterests(analysis.labels), // what the app understood, with the label that triggered it
      labels: analysis.labels.slice(0, 10),
      landmark: analysis.landmark ? { ...analysis.landmark, match: matchLandmark(analysis.landmark.name) } : null,
      note,
    });
  } catch (err) { next(err); }
}
