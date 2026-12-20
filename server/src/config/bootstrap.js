// Imported FIRST by server.js, before anything reads the environment.
import { nodeProblem, ensureEnvFile, ENV_FILE } from "./envSetup.js";

const problem = nodeProblem();
if (problem) {
  console.error(`\n${problem}\n`);
  process.exit(1);
}

// An EMPTY variable would stop the .env file from being loaded, so treat it as not set
if (process.env.JWT_SECRET === "") delete process.env.JWT_SECRET;

const result = ensureEnvFile();
if (result === "created") console.log(`First start: created ${ENV_FILE} with a new JWT_SECRET.`);
else if (result === "filled" || result === "added") console.log(`First start: generated a JWT_SECRET in ${ENV_FILE}.`);
