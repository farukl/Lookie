/**
 * Thin Node -> Python bridge for the Phase 2 visual search engine.
 *
 * Isolated helper: spawns the ai-service `bridge.py` CLI via child_process and
 * parses its JSON stdout. Not wired into any route yet — exposed for when the
 * upload pipeline is ready to use CLIP + FAISS similarity.
 *
 * Keeps the ML layer in Python and the API layer in Node, with no extra
 * long-running microservice to manage.
 */

const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const AI_SERVICE_DIR = path.resolve(__dirname, "../../../ai-service");

/** Prefer the service virtualenv interpreter when present. */
function resolvePythonBin() {
  const venvPython = path.join(AI_SERVICE_DIR, ".venv", "bin", "python");
  if (fs.existsSync(venvPython)) {
    return venvPython;
  }
  return process.env.PYTHON_BIN || "python3";
}

function runBridge(args) {
  return new Promise((resolve, reject) => {
    execFile(
      resolvePythonBin(),
      ["bridge.py", ...args],
      {
        cwd: AI_SERVICE_DIR,
        maxBuffer: 32 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (error && !stdout) {
          error.stderr = stderr;
          return reject(error);
        }
        try {
          const payload = JSON.parse(stdout.trim().split("\n").pop());
          if (payload.ok === false) {
            return reject(new Error(payload.error || "Bridge reported failure."));
          }
          return resolve(payload);
        } catch (parseError) {
          parseError.stdout = stdout;
          parseError.stderr = stderr;
          return reject(parseError);
        }
      }
    );
  });
}

/** Generate a CLIP embedding for a local image. Resolves to number[]. */
async function generateEmbedding(imagePath) {
  const payload = await runBridge(["embed", "--image", imagePath]);
  return payload.embedding;
}

/** Find the top-K visually similar products for a local image. */
async function searchSimilarByImage(imagePath, topK = 10) {
  const payload = await runBridge([
    "search",
    "--image",
    imagePath,
    "--top-k",
    String(topK),
  ]);
  return payload.results;
}

module.exports = {
  generateEmbedding,
  searchSimilarByImage,
};
