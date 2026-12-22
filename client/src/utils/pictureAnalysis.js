// PICTURE SEARCH, no API and no download: a small program that looks at the colours, the skyline and the straight lines in a picture
// and guesses which of the app's interests it shows. Everything runs in the visitor's browser; the picture never goes anywhere.
//
// It is a QUICK GUESS, not artificial intelligence. It can only recognise things that have a typical look:
//   mountains (blue sky above a bumpy skyline, rock and snow), lakes (calm blue-green below the horizon), waterfalls (a white vertical
//   streak), heritage (stone colours with many straight lines, like forts and mosques), food (strong warm colours in the middle) and
//   busy markets (many bright colours and lots of detail). The visitor can always correct the guess by tapping interests.
//
// All the numbers that decide the guess are in TUNING, so you can adjust them if a type of photo is often wrong.
export const TUNING = {
  pick: 0.55,        // a guess at or above this score is selected for the visitor ("likely")
  pickBy: { heritage: 0.6, shopping: 0.65, food: 0.8 }, // interests that are easier to get wrong need a higher score
  strong: 0.75,      // at or above this it is called "strong"
  possible: 0.4,     // between this and `pick` it is only mentioned as "possible"
  analysisSize: 128, // the picture is shrunk so its longest side is this many pixels before analysing
};

// pixel classes
const DARK = 1, WHITE = 2, GREY = 3, BLUE = 4, GREEN = 5, EARTH = 6, VIVID = 7, OTHER = 0;

const clamp01 = (x) => Math.max(0, Math.min(1, x));

function toClasses(data, n) {
  const cls = new Uint8Array(n), val = new Float32Array(n), sat = new Float32Array(n), hue = new Float32Array(n), lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const s = max === 0 ? 0 : d / max;
    let h = 0;
    if (d > 0) {
      if (max === r) h = 60 * (((g - b) / d) % 6);
      else if (max === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
      if (h < 0) h += 360;
    }
    val[i] = max; sat[i] = s; hue[i] = h; lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;

    let c = OTHER;
    if (max < 0.18) c = DARK;
    else if (s < 0.16) c = max >= 0.75 ? WHITE : GREY;
    else if (h >= 170 && h < 255) c = BLUE;
    else if (h >= 65 && h < 170) c = GREEN;
    else if (s >= 0.55 && max >= 0.55 && (h < 65 || h >= 330)) c = VIVID; // saturated red / orange / yellow
    else if (h >= 10 && h < 50 && s < 0.6) c = EARTH;                      // tan, brown, sandstone
    cls[i] = c;
  }
  return { cls, val, sat, hue, lum };
}

// Finds, for every column, where the sky ends (scanning down from the top).
// White may appear INSIDE the sky (clouds), so the scan passes over it, but the sky ends at the LAST BLUE pixel: white that sits
// directly on the land (snow, a wall) belongs to the land. A picture only has a sky if the sky part contains real blue
// (a white page or an overcast grey day does not).
function findHorizon(cls, val, w, h) {
  const horizon = new Int16Array(w);
  const isBlue = (i) => cls[i] === BLUE && val[i] >= 0.45;
  const isSky = (i) => isBlue(i) || cls[i] === WHITE;
  let skyPixels = 0, blueSky = 0;
  for (let x = 0; x < w; x++) {
    let row = 0, lastBlue = -1;
    while (row < h) {
      const here = isSky(row * w + x);
      const next = row + 1 < h ? isSky((row + 1) * w + x) : false;
      if (!here && !next) break; // two non-sky pixels in a row: the sky has ended
      if (isBlue(row * w + x)) lastBlue = row;
      row++;
    }
    horizon[x] = lastBlue + 1;
    for (let y = 0; y < horizon[x]; y++) { skyPixels++; if (cls[y * w + x] === BLUE) blueSky++; }
  }
  return { horizon, blueShare: skyPixels ? blueSky / skyPixels : 0 };
}

// Brightness change at every pixel (how sharp the detail is) and the direction of the edges
function edgeInfo(lum, w, h) {
  const mag = new Float32Array(w * h);
  let strong = 0, vertical = 0, horizontal = 0;
  const T = Math.tan((12 * Math.PI) / 180);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = lum[i + 1] - lum[i - 1], gy = lum[i + w] - lum[i - w];
      const m = Math.hypot(gx, gy) / 2;
      mag[i] = m;
      if (m > 0.1) {
        strong++;
        const ax = Math.abs(gx), ay = Math.abs(gy);
        if (ay < ax * T) vertical++;          // brightness changes sideways: a vertical line (wall, tower, window)
        else if (ax < ay * T) horizontal++;   // brightness changes up-down: a horizontal line (roof, floor, horizon)
      }
    }
  }
  const n = w * h;
  const density = strong / n;
  const enough = strong > 0.04 * n;
  return { mag, density, gridness: enough ? Math.min(vertical / strong, horizontal / strong) : 0 };
}

// A white vertical streak with darker sides is how a waterfall usually looks
function findWaterfall(cls, w, h) {
  let whiteTotal = 0;
  for (let i = 0; i < w * h; i++) if (cls[i] === WHITE) whiteTotal++;
  if (whiteTotal > 0.35 * w * h) return 0; // a mostly white picture (a page, a snowfield) is not a waterfall
  const run = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let best = 0, cur = 0;
    for (let y = 0; y < h; y++) {
      if (cls[y * w + x] === WHITE) { cur++; if (cur > best) best = cur; } else cur = 0;
    }
    run[x] = best / h;
  }
  let best = 0;
  let x = 0;
  while (x < w) {
    if (run[x] < 0.45) { x++; continue; }
    let end = x, gap = 0, peak = run[x];
    while (end + 1 < w && (run[end + 1] >= 0.45 || (gap < 1 && end + 2 < w && run[end + 2] >= 0.45))) {
      gap = run[end + 1] >= 0.45 ? 0 : gap + 1; end++; peak = Math.max(peak, run[end]);
    }
    const width = end - x + 1;
    const margin = Math.max(2, Math.round(0.06 * w));
    const side = (from, to) => { let s = 0, c = 0; for (let k = from; k < to; k++) { if (k >= 0 && k < w) { s += run[k]; c++; } } return c ? s / c : null; };
    const left = side(x - margin, x), right = side(end + 1, end + 1 + margin);
    const sidesOk = [left, right].filter((v) => v !== null).every((v) => v <= 0.2) && (left !== null || right !== null);
    if (sidesOk && width >= 0.02 * w && width <= 0.35 * w) best = Math.max(best, peak);
    x = end + 1;
  }
  return best ? clamp01(0.6 + 0.4 * ((best - 0.45) / 0.35)) : 0;
}

// pixels: { data: Uint8ClampedArray (RGBA), width, height }
// Returns { scores: {interestKey: 0..1}, guesses: [{ key, score, level }], traits: [text], features }
export function analyzePicture({ data, width: w, height: h }) {
  const n = w * h;
  const empty = { scores: {}, guesses: [], traits: [], features: {} };
  if (w < 16 || h < 16) return empty;

  const { cls, val, sat, hue, lum } = toClasses(data, n);
  const found = findHorizon(cls, val, w, h);
  const horizon = found.horizon;
  const { mag, density: edgeDensity, gridness } = edgeInfo(lum, w, h);

  // ----- measurements -----
  let skyCols = 0, skySum = 0;
  for (let x = 0; x < w; x++) { if (horizon[x] >= 0.08 * h) skyCols++; skySum += horizon[x]; }
  const hasSky = skyCols >= 0.45 * w && found.blueShare >= 0.25;
  if (!hasSky) { horizon.fill(0); skySum = 0; skyCols = 0; } // no real sky: everything counts as "below the horizon"
  const skyFrac = skySum / n;

  // skyline shape (only when there is a sky): how tall the bumps are, and how often it jumps (buildings jump, mountains slope)
  let skylineRange = 0, bigJumps = 1;
  if (hasSky) {
    const sorted = [...horizon].sort((a, b) => a - b);
    skylineRange = (sorted[Math.floor(0.9 * (w - 1))] - sorted[Math.floor(0.1 * (w - 1))]) / h;
    let jumps = 0;
    for (let x = 0; x + 1 < w; x++) if (Math.abs(horizon[x + 1] - horizon[x]) > 0.04 * h) jumps++;
    bigJumps = jumps / (w - 1);
  }

  const below = new Float32Array(8); // class counts below the horizon
  let waterN = 0, waterY = 0, waterEdge = 0, topBlue = 0, topN = 0;
  const waterInCol = new Float32Array(w);
  const center = { n: 0, vivid: 0 };
  const topVivid = { n: 0, vivid: 0 };
  const hueBins = new Float32Array(12); let satN = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, c = cls[i];
      if (y >= horizon[x]) {
        below[c]++;
        if (c === BLUE && val[i] >= 0.25) { waterN++; waterY += y; waterEdge += mag[i]; waterInCol[x]++; }
      }
      if (y < 0.2 * h) { topN++; if (c === BLUE) topBlue++; }
      if (x >= 0.2 * w && x < 0.8 * w && y >= 0.2 * h && y < 0.8 * h) { center.n++; if (c === VIVID) center.vivid++; }
      if (y < 0.35 * h) { topVivid.n++; if (c === VIVID) topVivid.vivid++; }
      if (sat[i] >= 0.35 && val[i] >= 0.3) { hueBins[Math.min(11, Math.floor(hue[i] / 30))]++; satN++; }
    }
  }
  const snowFrac = below[WHITE] / n;
  const stoneFrac = (below[EARTH] + below[GREY]) / n;
  const blueFrac = waterN / n; // all blue below the horizon (water, but also flowers, clothes, a blue background...)
  // Real water is wide (it stretches across the picture) and is not just a blue backdrop with the blue at the top
  let waterCols = 0;
  for (let x = 0; x < w; x++) if (waterInCol[x] >= 0.08 * h) waterCols++;
  const blueBackdrop = !hasSky && topBlue / Math.max(1, topN) >= 0.4;
  const wideWater = waterCols >= 0.6 * w && !blueBackdrop;
  const waterFrac = wideWater ? blueFrac : 0;
  const waterCenterY = waterN ? waterY / waterN / h : 0;
  const waterRough = waterN ? waterEdge / waterN : 1;
  const vividCenter = center.n ? center.vivid / center.n : 0;
  const sunset = topVivid.n && topVivid.vivid / topVivid.n >= 0.4;
  const satFrac = satN / n;
  let entropy = 0;
  if (satN > 0) for (const c of hueBins) { if (c) { const p = c / satN; entropy -= p * Math.log(p); } }
  entropy /= Math.log(12);

  // ----- one score per interest, 0 to 1 -----
  const scores = {};

  // mountains: sky above a sloping (not blocky) bumpy skyline, with snow / rock on the land below
  let mountains = 0;
  if (hasSky && bigJumps <= 0.12) mountains += skylineRange >= 0.2 ? 0.55 : skylineRange >= 0.12 ? 0.42 : 0;
  if (mountains > 0) {
    const land = Math.max(1, n - skySum - waterN);
    mountains += snowFrac >= 0.08 ? 0.25 : snowFrac >= 0.03 ? 0.1 : 0;
    mountains += (below[GREY] + below[EARTH] + below[WHITE] + below[GREEN]) / land >= 0.6 ? 0.15 : 0;
    if (gridness >= 0.2) mountains *= 0.4; // many straight lines: buildings, not mountains
  }
  scores.mountains = clamp01(mountains);

  // lakes: a wide area of blue BELOW the horizon, in the lower part of the picture, and calm
  let lakes = waterFrac >= 0.1 ? 0.8 * clamp01(waterFrac / 0.35) : 0;
  if (lakes > 0) {
    if (waterRough < 0.06) lakes += 0.2; else if (waterRough > 0.12) lakes *= 0.6;
    if (waterCenterY < 0.4) lakes *= 0.5;
    if (entropy > 0.7) lakes *= 0.4; // blue among many other bright colours: cloth or toys, not a lake
  }
  scores.lakes = clamp01(lakes);

  scores.waterfalls = findWaterfall(cls, w, h);

  // heritage: stone colours AND many straight vertical + horizontal lines (walls, towers, windows)
  let heritage = 0.45 * clamp01(stoneFrac / 0.35) + 0.55 * clamp01((gridness - 0.13) / 0.12);
  if (stoneFrac < 0.08) heritage *= 0.4; // straight lines alone do not make a fort
  if (edgeDensity < 0.06) heritage *= 0.3;
  scores.heritage = clamp01(heritage);

  // food: strong warm colours (curry, tomato, fruit) in the middle, no sky, not a sunset
  let food = 0;
  if (skyFrac < 0.1 && blueFrac < 0.05 && !sunset) food = clamp01(vividCenter / 0.35);
  if (gridness > 0.22) food *= 0.5; // lots of straight lines: more likely a building
  scores.food = food;

  // shopping / bazaar: many different bright colours and lots of detail
  let shop = 0;
  if (skyFrac < 0.15 && scores.lakes < 0.5) {
    shop = 0.5 * clamp01((entropy - 0.6) / 0.25) + 0.3 * clamp01((edgeDensity - 0.12) / 0.2) + 0.2 * clamp01(satFrac / 0.5);
  }
  scores.shopping = clamp01(shop);

  const pickFor = (key) => TUNING.pickBy[key] ?? TUNING.pick;
  const level = (key, s) => (s >= Math.max(TUNING.strong, pickFor(key)) ? "strong" : s >= pickFor(key) ? "likely" : "possible");
  const guesses = Object.entries(scores)
    .filter(([, sc]) => sc >= TUNING.possible)
    .map(([key, sc]) => ({ key, score: Math.round(sc * 100) / 100, level: level(key, sc), picked: sc >= pickFor(key) }))
    .sort((a, b) => b.score - a.score);

  // ----- plain-language notes shown to the visitor -----
  const pct = (x) => `${Math.round(x * 100)}%`;
  const traits = [];
  if (hasSky) traits.push(`Sky above the horizon (about ${pct(skyFrac)} of the picture).`);
  if (hasSky && skylineRange >= 0.12 && bigJumps <= 0.12) traits.push("A bumpy, sloping skyline, like mountain ridges.");
  if (waterFrac >= 0.1) traits.push(`Blue or blue-green water below the horizon (${pct(waterFrac)}).`);
  if (snowFrac >= 0.05) traits.push(`White areas that could be snow (${pct(snowFrac)}).`);
  if (scores.waterfalls > 0) traits.push("A bright vertical streak with darker sides, like falling water.");
  if (gridness >= 0.2) traits.push("Many straight lines, typical of buildings.");
  if (stoneFrac >= 0.2) traits.push(`Stone and sand colours (${pct(stoneFrac)}).`);
  if (vividCenter >= 0.2) traits.push("Strong warm colours in the middle, as in food.");
  if (entropy >= 0.75 && satFrac >= 0.3) traits.push("Many bright colours and plenty of detail, like a busy market.");

  return {
    scores, guesses, traits,
    features: { hasSky, skyFrac, skylineRange, bigJumps, snowFrac, stoneFrac, waterFrac, blueFrac, waterCols: waterCols / w, waterRough, waterCenterY, gridness, edgeDensity, vividCenter, entropy, satFrac },
  };
}
