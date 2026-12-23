// Start-up helpers that make the server work on a fresh copy of the project with no manual setup.
// (Used by server.js and by `npm run doctor`.)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ENV_FILE = path.resolve(here, "../../.env");

export const MIN_NODE = [22, 13];

// Returns a plain-English problem, or null when this Node.js version is fine
export function nodeProblem(version = process.versions.node) {
  const [major, minor] = version.split(".").map(Number);
  if (major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])) return null;
  return `This project needs Node.js ${MIN_NODE.join(".")} or newer (the database is built into Node), but you have ${version}.\n` +
         `Install the current LTS version from https://nodejs.org, then close and reopen the terminal.`;
}

const newSecret = () => crypto.randomBytes(48).toString("hex");

// Makes sure server/.env exists and has a JWT_SECRET (the key that signs login tokens).
// Beginners often forget to copy .env.example, or leave JWT_SECRET empty, and then the whole backend refuses to start
// and every page shows "Something went wrong". This fixes that automatically for local use.
// Returns "ok" | "created" | "filled" | "added" | "skipped"
export function ensureEnvFile(file = ENV_FILE, env = process.env) {
  if (env.JWT_SECRET) return "skipped";                // set by the hosting service or the terminal: nothing to do
  if (env.NODE_ENV === "production") return "skipped"; // on a real server the secret must be set on purpose

  if (!fs.existsSync(file)) {
    fs.writeFileSync(file,
      "# Created automatically the first time the server started. You can edit it.\n" +
      "# Never share this file or commit it to Git: JWT_SECRET signs the login tokens.\n" +
      `PORT=5000\nJWT_SECRET=${newSecret()}\nCLIENT_URL=http://localhost:5173\n`, { mode: 0o600 });
    return "created";
  }
  let text = fs.readFileSync(file, "utf8");
  const line = /^JWT_SECRET=(.*)$/m.exec(text);
  if (!line) {
    text += `${text === "" || text.endsWith("\n") ? "" : "\n"}JWT_SECRET=${newSecret()}\n`;
    fs.writeFileSync(file, text);
    return "added";
  }
  if (line[1].trim() === "") {
    fs.writeFileSync(file, text.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${newSecret()}`));
    return "filled";
  }
  return "ok";
}
