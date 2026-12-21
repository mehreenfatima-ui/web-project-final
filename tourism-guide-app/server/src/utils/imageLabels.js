import { LABELS } from "./interests.js";

// Turns what an image-recognition service says it sees ("Waterfall 0.97", "Cable car 0.9"...)
// into the app's own interests. This is pure text matching, so it works with ANY provider.
// Each rule: [word or start of a word, weight].  weight < 1 means "a weaker hint".
const RULES = {
  waterfalls: [["waterfall", 1], ["cascade", 0.9]],
  lakes: [["lake", 1], ["reservoir", 0.8], ["tarn", 0.9], ["pond", 0.6], ["loch", 0.9]],
  mountains: [["mountain", 1], ["peak", 0.9], ["summit", 0.9], ["glacier", 0.9], ["snow", 0.7], ["alps", 0.9], ["alpine", 0.9],
              ["himalaya", 1], ["karakoram", 1], ["highland", 0.8], ["ridge", 0.8], ["massif", 0.9], ["hill", 0.7], ["valley", 0.6],
              ["plateau", 0.8], ["meadow", 0.6], ["cliff", 0.6]],
  hiking: [["hiking", 1], ["hike", 1], ["trek", 1], ["trail", 0.9], ["backpacking", 0.9], ["forest", 0.7], ["woodland", 0.7],
           ["walking", 0.6], ["footpath", 0.8], ["pine", 0.5]],
  chairlifts: [["chairlift", 1], ["chair lift", 1], ["ski lift", 1], ["cable car", 1], ["gondola", 0.9], ["aerial tramway", 1],
               ["cableway", 1], ["ropeway", 1], ["funicular", 0.8]],
  boating: [["boat", 0.9], ["boating", 1], ["kayak", 0.9], ["canoe", 0.9], ["watercraft", 0.8], ["paddle", 0.7], ["shikara", 1], ["rowing", 0.8]],
  viewpoints: [["viewpoint", 1], ["panorama", 0.9], ["scenic", 0.7], ["overlook", 1], ["sunset", 0.6], ["sunrise", 0.6], ["vista", 0.9], ["lookout", 1]],
  adventure: [["jeep", 1], ["off-road", 1], ["offroad", 1], ["off road", 1], ["4x4", 1], ["all-terrain", 0.9], ["adventure", 0.8],
              ["safari", 0.8], ["dirt road", 0.7], ["suv", 0.6], ["camping", 0.6]],
  heritage: [["fort", 1], ["castle", 0.9], ["mosque", 1], ["temple", 0.9], ["monument", 0.9], ["historic", 0.9], ["heritage", 1],
             ["palace", 0.9], ["ruins", 0.9], ["museum", 0.9], ["shrine", 0.9], ["minaret", 1], ["mughal", 1], ["tomb", 0.9],
             ["archaeolog", 0.9], ["landmark", 0.6], ["architecture", 0.6], ["place of worship", 0.8]],
  food: [["food", 0.8], ["dish", 0.8], ["cuisine", 0.9], ["meal", 0.7], ["kebab", 1], ["biryani", 1], ["curry", 0.9], ["barbecue", 0.9],
         ["bbq", 0.9], ["dessert", 0.7], ["bread", 0.6], ["naan", 0.9], ["tandoor", 0.9], ["chai", 0.8], ["tea", 0.6], ["restaurant", 0.7],
         ["trout", 0.7], ["paratha", 0.9], ["karahi", 1]],
  shopping: [["market", 0.8], ["bazaar", 1], ["shop", 0.6], ["handicraft", 1], ["souvenir", 1], ["textile", 0.7], ["carpet", 0.7],
             ["shawl", 0.9], ["craft", 0.8], ["boutique", 0.6], ["marketplace", 0.9]],
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "\bword" matches the start of a word, so "mountain" finds "mountains" and "mountainous" but "ridge" does not find "bridge"
const compiled = Object.entries(RULES).map(([key, words]) => [key, words.map(([w, weight]) => [new RegExp(`\\b${escape(w)}`, "i"), weight])]);

export const MIN_SCORE = 0.5;   // weaker guesses are ignored
export const MAX_INTERESTS = 5; // keep the strongest few

// labels: [{ name: "Waterfall", score: 0.97 }]
export function labelsToInterests(labels) {
  const best = new Map();
  for (const l of labels) {
    for (const [key, rules] of compiled) {
      for (const [rx, weight] of rules) {
        if (!rx.test(l.name)) continue;
        const score = l.score * weight;
        if (!best.has(key) || score > best.get(key).score) {
          best.set(key, { key, label: LABELS[key], score: Math.round(score * 100) / 100, because: l.name });
        }
      }
    }
  }
  return [...best.values()].filter((i) => i.score >= MIN_SCORE).sort((a, b) => b.score - a.score).slice(0, MAX_INTERESTS);
}
