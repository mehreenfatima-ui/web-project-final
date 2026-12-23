// Turns the AI model's numbers into decisions. Pure maths, no browser needed, so it can be tested on its own.
//
// How it works: the model gives the photo and every sentence a list of numbers (a "vector"). The closer two vectors point in the
// same direction, the better the sentence fits the photo (cosine similarity, roughly 0.1 for unrelated and 0.25 to 0.35 for a good fit).
// The model's own scale is: multiply by 100, then turn the scores into shares that add up to 100% (softmax).
//
// All the numbers that decide the outcome are in TUNING. They are sensible starting values for this model; if a kind of photo is often
// wrong, the page's "Show how the AI scored this picture" list shows the shares so you can see which number to change.
export const TUNING = {
  temperature: 100,        // the model's own scale
  interestMinSim: 0.21,    // an interest is found only when its match is at least this strong (unrelated sentences score about 0.15)...
  interestWindow: 0.03,    // ...and it is within this much of the BEST interest (so a photo of a lake with mountains finds both)
  maxInterests: 4,
  notAPlaceShare: 0.5,     // when the "not a place" sentences hold this much of the vote, the photo is not a travel scene
  destMinSim: 0.2,         // a destination can only "look like" the photo when the match is at least this strong (a meal looks like no destination)
  destWindow: 0.03,        // ...and it is picked when it is within this much of the BEST match (close matches are all worth showing)
  maxDestinations: 3,
  strongShare: 0.4,        // words shown to the visitor: an interest with this share of the vote is a "strong" guess, ...
  likelyShare: 0.2,        // ... this much is "likely", anything below is "possible"
};

export function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0;
}

// numbers -> shares adding up to 1 (the biggest number gets the biggest share)
export function softmax(values, temperature = TUNING.temperature) {
  if (!values.length) return [];
  const top = Math.max(...values);
  const exps = values.map((v) => Math.exp((v - top) * temperature));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

const pct = (x) => Math.round(x * 100);

// sims: the similarity of the photo to each concept's best sentence
//   { interests: [{ key, sim }], negatives: [{ id, sim }], destinations: [{ slug, name, sim, text }] }
export function decide(sims) {
  // Group 1: interests compete with the "not a place" sentences
  const g1 = [...sims.interests, ...sims.negatives];
  const shares = softmax(g1.map((c) => c.sim));
  const level = (share) => (share >= TUNING.strongShare ? "strong" : share >= TUNING.likelyShare ? "likely" : "possible");
  const interests = sims.interests.map((c, i) => ({ key: c.key, sim: c.sim, share: shares[i], level: level(shares[i]) })).sort((a, b) => b.share - a.share);
  const negativeShare = shares.slice(sims.interests.length).reduce((a, b) => a + b, 0);
  const notAPlace = negativeShare >= TUNING.notAPlaceShare;

  // The best interest plus any that are almost as close. (Shares are only used to detect "not a place" and for the wording.)
  const bySim = [...interests].sort((a, b) => b.sim - a.sim);
  const bestInterest = bySim[0]?.sim ?? 0;
  const chosen = notAPlace ? [] : bySim
    .filter((i) => i.sim >= TUNING.interestMinSim && i.sim >= bestInterest - TUNING.interestWindow)
    .slice(0, TUNING.maxInterests).map((i) => i.key);

  // Group 2: which destinations does the photo look like? Ranking by closeness: the best match, plus anything almost as close.
  const dShares = softmax(sims.destinations.map((d) => d.sim));
  const destinations = sims.destinations.map((d, i) => ({ slug: d.slug, name: d.name, sim: d.sim, share: dShares[i], text: d.text })).sort((a, b) => b.sim - a.sim);
  const bestDestination = destinations[0]?.sim ?? 0;
  const picks = notAPlace ? [] : destinations
    .filter((d) => d.sim >= TUNING.destMinSim && d.sim >= bestDestination - TUNING.destWindow)
    .slice(0, TUNING.maxDestinations);

  return { interests, chosen, notAPlace, negativeShare, destinations, picks };
}

// concepts: from buildConcepts(), each text given its vector:  texts[i] -> vectors[i]
// Returns decide()'s answer for one photo.
export function scoreImage(imageVector, concepts, vectorOf) {
  if (!imageVector?.length || ![...imageVector].some((x) => Number.isFinite(x) && x !== 0)) throw new Error("The AI model returned an unreadable result.");
  // a concept's score is its BEST sentence
  const bestOf = (texts) => {
    let sim = -1, text = "";
    for (const t of texts) { const v = vectorOf(t); if (!v) continue; const s = cosine(imageVector, v); if (s > sim) { sim = s; text = t; } }
    return { sim: sim === -1 ? 0 : sim, text };
  };
  return decide({
    interests: concepts.interests.map((c) => ({ key: c.key, sim: bestOf(c.texts).sim })),
    negatives: concepts.negatives.map((c) => ({ id: c.id, sim: bestOf(c.texts).sim })),
    destinations: concepts.destinations.map((c) => {
      const b = bestOf(c.texts);
      // show the sentence without the "a photo of " prefix
      return { slug: c.slug, name: c.name, sim: b.sim, text: b.text.replace(/^a photo of /, "") };
    }),
  });
}

export const percent = pct;
