// npm run doctor  ->  checks everything the website needs and says, in plain words, what to fix.
// It uses only built-in Node.js features, so it works even before `npm run install:all`.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { nodeProblem, ensureEnvFile, ENV_FILE } from "./config/envSetup.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, "..");
const projectDir = path.resolve(serverDir, "..");

let fails = 0, warns = 0;
const say = (tag, text, help) => {
  console.log(`[${tag}] ${text}`);
  if (help) console.log(help.split("\n").map((l) => `       ${l}`).join("\n"));
  if (tag === "FAIL") fails++;
  if (tag === "WARN") warns++;
};
const ok = (t) => say(" OK ", t), info = (t, h) => say("INFO", t, h), warn = (t, h) => say("WARN", t, h), fail = (t, h) => say("FAIL", t, h);

console.log("\nTourism Guide: checking your setup...\n");

// 1. Node.js
const nodeIssue = nodeProblem();
if (nodeIssue) fail(`Node.js ${process.versions.node} is too old.`, nodeIssue);
else ok(`Node.js ${process.versions.node}`);
let sqliteOk = false;
try { await import("node:sqlite"); sqliteOk = true; ok("Built-in SQLite database is available"); }
catch { fail("This Node.js has no built-in SQLite.", "Install Node.js 22.13 or newer from https://nodejs.org"); }

// 2. Installed packages
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const missing = [];
for (const dir of [projectDir, serverDir, path.join(projectDir, "client")]) {
  const pkg = readJson(path.join(dir, "package.json"));
  if (!pkg) continue;
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (!fs.existsSync(path.join(dir, "node_modules", name))) missing.push(`${path.relative(projectDir, dir) || "."}: ${name}`);
  }
}
if (missing.length) {
  fail(`${missing.length} package(s) are not installed: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ", ..." : ""}`,
    `Open a terminal in this folder:\n${projectDir}\nand run:   npm run install:all`);
} else ok("All packages are installed");

// 3. server/.env (created automatically if missing)
const action = ensureEnvFile();
if (action === "created") ok("server/.env was missing, so it was created with a new JWT_SECRET");
else if (action === "filled" || action === "added") ok("JWT_SECRET was empty in server/.env, so a new one was generated");
else ok("server/.env has a JWT_SECRET");
const env = {};
try { for (const l of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) env[m[1]] = m[2]; } } catch { /* no file: fine */ }
const PORT = Number(process.env.PORT || env.PORT || 5000);
const CLIENT_PORT = (() => { try { return Number(new URL(process.env.CLIENT_URL || env.CLIENT_URL || "http://localhost:5173").port) || 5173; } catch { return 5173; } })();

// 4. Database
if (sqliteOk) {
  if (env.DB_FILE && !process.env.DB_FILE) process.env.DB_FILE = env.DB_FILE;
  try {
    const { db, DB_FILE } = await import("./db/database.js");
    ok(`Database file: ${DB_FILE}`);
    const integrity = db.prepare("PRAGMA integrity_check").get().integrity_check;
    if (integrity === "ok") ok("Database file is healthy"); else fail(`Database file is damaged (${integrity}).`, "Stop the server, delete server/data/tourism.db and start again (it is rebuilt with the sample data).\nThis removes accounts and trips.");
    const n = (sql) => Number(db.prepare(sql).get().n);
    const counts = { destinations: n("SELECT COUNT(*) n FROM destinations"), places: n("SELECT COUNT(*) n FROM places"), packages: n("SELECT COUNT(*) n FROM packages"), activities: n("SELECT COUNT(*) n FROM places WHERE type = 'activity'") };
    if (counts.destinations === 0) info("The database has no destinations yet.", "The server loads the 8 sample destinations automatically when it starts.");
    else {
      ok(`Data: ${counts.destinations} destinations, ${counts.places} places, ${counts.packages} packages`);
      if (counts.packages === 0 || counts.places === 0) warn("Places or packages are missing.", "Run:   npm run seed");
      const damaged = n("SELECT COUNT(*) n FROM destinations WHERE json_valid(tags) = 0") + n("SELECT COUNT(*) n FROM packages WHERE json_valid(itinerary) = 0") + n("SELECT COUNT(*) n FROM places WHERE interests IS NOT NULL AND json_valid(interests) = 0");
      if (damaged) warn(`${damaged} database value(s) hold damaged text (they are treated as empty).`, "Run:   npm run seed");

      // The same logic the Recommendations page uses, for every interest
      const { getRecommendations, listInterests } = await import("./controllers/recommendationController.js");
      const call = (fn, query) => { let out; let error; fn({ query }, { json: (b) => { out = b; } }, (e) => { error = e; }); return { out, error }; };
      const list = call(listInterests, {});
      if (list.error) fail(`Reading the interest list failed: ${list.error.message}`);
      else {
        const bad = [];
        for (const i of list.out.interests) { const r = call(getRecommendations, { interests: i.key }); if (r.error) bad.push(`${i.key} (${r.error.message})`); }
        const all = call(getRecommendations, { interests: list.out.interests.map((i) => i.key).join(",") });
        if (bad.length || all.error) fail(`Recommendations fail inside the server for: ${[...bad, all.error && "all interests"].filter(Boolean).join(", ")}`, "Run:   npm run seed");
        else ok("Recommendations work for every interest");
      }
    }
  } catch (err) {
    fail(`The database could not be opened: ${err.message}`, "Make sure no other program has server/data/tourism.db open, then try again.");
  }
}

// 5. Is the server running, and does the website reach it?
const getJson = async (url) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch { return null; }
};
const portFree = (port) => new Promise((resolve) => {
  const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
  s.listen(port);
});
const health = await getJson(`http://localhost:${PORT}/api/health`);
if (health?.body?.status === "ok") {
  ok(`Backend is running on port ${PORT}`);
  const rec = await getJson(`http://localhost:${PORT}/api/recommendations?interests=lakes`);
  if (rec?.status === 200 && rec.body.recommendations?.length) ok("Backend answers recommendation requests");
  else fail(`Backend answered ${rec?.status ?? "nothing"} for recommendations: ${rec?.body?.message ?? "no message"}`, "Look at the terminal where the server runs: the real error is printed there.");
  const viaSite = await getJson(`http://localhost:${CLIENT_PORT}/api/health`);
  if (viaSite?.body?.status === "ok") ok(`The website (port ${CLIENT_PORT}) reaches the backend`);
  else info(`The website is not running on port ${CLIENT_PORT}, or cannot reach the backend.`, "Start both with:   npm run dev\nThen open http://localhost:" + CLIENT_PORT);
} else if (health) {
  fail(`Something answers on port ${PORT} but it is not this server (status ${health.status}).`, `Close the program using port ${PORT}, or change PORT in server/.env and the proxy in client/vite.config.js.`);
} else if (await portFree(PORT)) {
  info(`The backend is not running right now (port ${PORT} is free).`, "Start it with:   npm run dev   (run it from this folder:\n" + projectDir + ")\nIf recommendations say \"Something went wrong\" or \"Cannot reach the server\", this is the reason.");
} else {
  fail(`Port ${PORT} is used by another program.`, `Close it, or change PORT in server/.env and the proxy in client/vite.config.js.`);
}

// 6. Can THIS computer reach the two free services? (needed for the live weather forecast and the nearby places)
const reach = async (name, url, what) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { "user-agent": "TourismGuideApp/1.0 (doctor)" } });
    if (res.ok) ok(`${name} can be reached (${what})`);
    else warn(`${name} answered with error ${res.status}.`, "It may be busy. Try again in a few minutes.");
  } catch {
    warn(`${name} cannot be reached from this computer (${what} will show a message instead).`,
      "Check your internet connection, VPN or firewall. Everything else keeps working without it.");
  }
};
await reach("Open-Meteo (weather)", "https://api.open-meteo.com/v1/forecast?latitude=35.9&longitude=74.3&daily=weather_code&forecast_days=1&timezone=auto", "live forecast in the itinerary");
await reach("OpenStreetMap Overpass (nearby places)", "https://overpass-api.de/api/status", "nearby places on the map");
await reach("Hugging Face (AI model download)", "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/config.json", "the one-time AI model download for picture search");

console.log(`\n${fails ? `${fails} problem(s) found. Fix the [FAIL] lines above, then run  npm run doctor  again.` : warns ? "No blocking problems, but see the [WARN] lines above." : "Everything looks good."}\n`);
process.exit(fails ? 1 : 0);
