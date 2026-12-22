// What the AI model is asked about a photo. The model compares the photo with short sentences ("a photo of a lake") and says how
// well each one fits. You can improve the results by editing the sentences below: describe what is VISIBLE, 3 to 6 words to a short
// phrase each, and give every interest a few different ways of looking (a lake can be calm, turquoise, or have reflections).
export const MODEL = "Xenova/clip-vit-base-patch32";
export const MODEL_DOWNLOAD_MB = 154; // text model 64.5 MB + image model 89.1 MB (the small "q8" files), downloaded once

// Keep each interest PURE: do not mention another interest in its sentences (no "mountain lake", no "boat with mountains behind").
// Otherwise a photo of a lake with mountains would match the lake sentences best and the mountains would never be noticed.
export const INTEREST_CONCEPTS = [
  { key: "mountains", prompts: ["snow-capped mountains", "a high rocky mountain range", "a glacier between steep mountains"] },
  { key: "lakes", prompts: ["a calm lake", "a turquoise lake", "a lake with still water and reflections"] },
  { key: "waterfalls", prompts: ["a waterfall", "water falling over rocks in a forest"] },
  { key: "hiking", prompts: ["people hiking on a trail", "a hiker with a backpack walking on a path", "a trekking path through green hills"] },
  { key: "chairlifts", prompts: ["a chairlift", "a cable car above a pine forest"] },
  { key: "boating", prompts: ["a boat on the water", "a wooden boat on calm water"] },
  { key: "viewpoints", prompts: ["a scenic viewpoint with a wide panoramic view", "a lookout over a valley", "a view from a hilltop"] },
  { key: "adventure", prompts: ["a jeep driving on a rough dirt track", "an off-road vehicle on a dirt road", "a rope bridge over a river gorge"] },
  { key: "heritage", prompts: ["an old fort or castle", "a historic mosque with minarets", "an ancient stone monument", "a Mughal building with arches"] },
  { key: "food", prompts: ["a plate of traditional Pakistani food", "a table full of curry, rice and bread", "street food being cooked", "a cup of tea with snacks"] },
  { key: "shopping", prompts: ["a crowded market bazaar", "handicrafts and souvenirs for sale", "colourful shawls and carpets in a shop"] },
];

// Things that are NOT a travel place. They let the model say "none of the above" for selfies, screenshots and so on.
export const NOT_A_PLACE = [
  "a person taking a selfie", "a close-up portrait of a person", "an indoor room", "a screenshot of text",
  "a product on a table", "an animal", "a cartoon or a drawing", "a meme with words", "a city street with cars",
];

export const wrap = (text) => `a photo of ${text}`;

// profiles = [{ slug, name, prompts }] from GET /api/visual-profiles
// -> every concept with its sentences, plus `all`: each distinct sentence once (this is what is sent to the model)
export function buildConcepts(profiles) {
  const interests = INTEREST_CONCEPTS.map((c) => ({ key: c.key, texts: c.prompts.map(wrap) }));
  const negatives = NOT_A_PLACE.map((t) => ({ id: t, texts: [wrap(t)] }));
  const destinations = profiles.map((d) => ({ slug: d.slug, name: d.name, texts: d.prompts.map(wrap), prompts: d.prompts }));
  const all = [...new Set([...interests, ...negatives, ...destinations].flatMap((c) => c.texts))];
  return { interests, negatives, destinations, all };
}
