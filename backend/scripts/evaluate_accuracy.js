#!/usr/bin/env node

const fs = require('fs/promises');
const path = require('path');
const { performance } = require('perf_hooks');
const { execFile } = require('child_process');

function parseArgs(argv) {
  const args = {};
  for (const token of argv) {
    const trimmed = token.replace(/^--/, '');
    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      args[trimmed] = true;
      continue;
    }
    const key = trimmed.slice(0, separatorIndex);
    const value = trimmed.slice(separatorIndex + 1);
    args[key] = value;
  }
  return args;
}

async function readJsonFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Dataset must be a JSON array: ${filePath}`);
  }
  return parsed;
}

function normalizeString(value) {
  return String(value ?? '').trim().toLowerCase();
}

function scoreHit(hit, target) {
  if (!hit || !target) {
    return false;
  }

  const hitProductId = normalizeString(hit.productId ?? hit.id ?? hit._id);
  const hitCategory = normalizeString(hit.category ?? hit.trueCategory ?? hit.label);
  const targetProductId = normalizeString(target.trueProductId ?? target.productId ?? target.id);
  const targetCategory = normalizeString(target.trueCategory ?? target.category ?? target.label);

  if (targetProductId && hitProductId && hitProductId === targetProductId) {
    return true;
  }

  if (targetCategory && hitCategory && hitCategory === targetCategory) {
    return true;
  }

  return false;
}

function getTopKMatches(results, target, k) {
  const slice = Array.isArray(results) ? results.slice(0, k) : [];
  return slice.some((hit) => scoreHit(hit, target));
}

function firstRelevantRank(results, target) {
  if (!Array.isArray(results)) {
    return null;
  }
  for (let i = 0; i < results.length; i += 1) {
    if (scoreHit(results[i], target)) {
      return i + 1;
    }
  }
  return null;
}

function resolveEvaluator(modulePath) {
  const loaded = require(modulePath);
  const embedImage = loaded.embedImage || loaded.generateEmbedding;
  const searchSimilarProducts = loaded.searchSimilarProducts || loaded.searchSimilarByEmbedding;
  const searchSimilarByImage = loaded.searchSimilarByImage;

  if (typeof searchSimilarProducts === 'function') {
    if (typeof embedImage !== 'function') {
      throw new Error('Evaluation module must export embedImage(imagePath)');
    }

    return {
      mode: 'embedding',
      embedImage,
      searchSimilarProducts,
    };
  }

  if (typeof searchSimilarByImage === 'function') {
    return {
      mode: 'image',
      searchSimilarByImage,
    };
  }

  throw new Error('Evaluation module must export embedImage/searchSimilarProducts or searchSimilarByImage');
}

function computeMetrics(recallCounts, evaluated, totalLatencyMs) {
  const ratio = (count) => (evaluated > 0 ? count / evaluated : 0);
  const averageLatencyMs = evaluated > 0 ? totalLatencyMs / evaluated : 0;

  return {
    recall_at_1: ratio(recallCounts.recall1),
    recall_at_5: ratio(recallCounts.recall5),
    recall_at_10: ratio(recallCounts.recall10),
    recall_at_1_pct: ratio(recallCounts.recall1) * 100,
    recall_at_5_pct: ratio(recallCounts.recall5) * 100,
    recall_at_10_pct: ratio(recallCounts.recall10) * 100,
    average_latency_ms: averageLatencyMs,
  };
}

async function runEvaluation({ datasetPath, modulePath, topK = 10 }) {
  const absoluteDatasetPath = path.resolve(process.cwd(), datasetPath);
  const absoluteModulePath = path.resolve(process.cwd(), modulePath);

  const dataset = await readJsonFile(absoluteDatasetPath);
  const evaluator = resolveEvaluator(absoluteModulePath);

  let recall1 = 0;
  let recall5 = 0;
  let recall10 = 0;
  let totalLatencyMs = 0;
  let evaluated = 0;
  const queries = [];
  const failures = [];

  for (const sample of dataset) {
    if (!sample || !sample.imagePath) {
      continue;
    }

    const queryImagePath = path.resolve(path.dirname(absoluteDatasetPath), sample.imagePath);
    const startedAt = performance.now();

    try {
      const results =
        evaluator.mode === 'image'
          ? await evaluator.searchSimilarByImage(queryImagePath, topK)
          : await evaluator.searchSimilarProducts(await evaluator.embedImage(queryImagePath), topK);
      const latencyMs = performance.now() - startedAt;

      totalLatencyMs += latencyMs;
      evaluated += 1;

      const hitAt1 = getTopKMatches(results, sample, 1);
      const hitAt5 = getTopKMatches(results, sample, 5);
      const hitAt10 = getTopKMatches(results, sample, 10);

      if (hitAt1) recall1 += 1;
      if (hitAt5) recall5 += 1;
      if (hitAt10) recall10 += 1;

      queries.push({
        imagePath: sample.imagePath,
        trueProductId: sample.trueProductId ?? sample.productId ?? null,
        trueCategory: sample.trueCategory ?? sample.category ?? null,
        latencyMs: Number(latencyMs.toFixed(2)),
        recallAt1: hitAt1,
        recallAt5: hitAt5,
        recallAt10: hitAt10,
        firstRelevantRank: firstRelevantRank(results, sample),
        topProductIds: Array.isArray(results)
          ? results.slice(0, topK).map((hit) => hit.productId ?? hit.id ?? null)
          : [],
      });
    } catch (error) {
      failures.push({
        imagePath: sample.imagePath,
        error: error.message || String(error),
        latencyMs: Number((performance.now() - startedAt).toFixed(2)),
      });
    }
  }

  if (evaluated === 0) {
    throw new Error('No samples were evaluated successfully.');
  }

  const metrics = computeMetrics({ recall1, recall5, recall10 }, evaluated, totalLatencyMs);

  return {
    meta: {
      dataset: absoluteDatasetPath,
      evaluator: absoluteModulePath,
      evaluatedAt: new Date().toISOString(),
      topK,
      totalSamples: dataset.length,
      successful: evaluated,
      failed: failures.length,
      evaluatorMode: evaluator.mode,
    },
    metrics,
    queries,
    failures,
  };
}

function resolvePythonBin() {
  const venvPython = path.resolve(__dirname, '../ai-service/.venv/bin/python');
  return fs
    .access(venvPython)
    .then(() => venvPython)
    .catch(() => process.env.PYTHON_BIN || 'python3');
}

async function generatePlots(resultsPath, outputDir) {
  const pythonBin = await resolvePythonBin();
  const plotScript = path.resolve(__dirname, 'plot_evaluation_metrics.py');

  return new Promise((resolve, reject) => {
    execFile(
      pythonBin,
      [plotScript, '--input', resultsPath, '--output-dir', outputDir],
      (error, stdout, stderr) => {
        if (stdout) process.stdout.write(stdout);
        if (stderr) process.stderr.write(stderr);
        if (error) {
          error.stderr = stderr;
          return reject(error);
        }
        return resolve();
      }
    );
  });
}

function printMetrics(metrics) {
  const pct = (value) => (value * 100).toFixed(2);
  console.log(`Recall@1 %: ${pct(metrics.recall_at_1)}`);
  console.log(`Recall@5 %: ${pct(metrics.recall_at_5)}`);
  console.log(`Recall@10 %: ${pct(metrics.recall_at_10)}`);
  console.log(`Average latency (ms): ${metrics.average_latency_ms.toFixed(2)}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const datasetPath = args.dataset || args.data;
  const modulePath = args.module || args.evaluator;
  const topK = Number(args.topk || 10);
  const outputPath = args.output || args.results;
  const plotsDir = args['plots-dir'] || args.plotsDir;
  const skipPlots = Boolean(args['no-plots'] || args.noPlots);

  if (!datasetPath) {
    throw new Error('Missing required --dataset=<path-to-json>');
  }

  if (!modulePath) {
    throw new Error('Missing required --module=<path-to-evaluator-module>');
  }

  const report = await runEvaluation({ datasetPath, modulePath, topK });
  printMetrics(report.metrics);

  const defaultOutputDir = path.resolve(process.cwd(), 'outputs/evaluation');
  const resolvedOutputPath = path.resolve(
    process.cwd(),
    outputPath || path.join(defaultOutputDir, 'results.json')
  );
  await fs.mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  await fs.writeFile(resolvedOutputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`Results written to ${resolvedOutputPath}`);

  if (!skipPlots) {
    const resolvedPlotsDir = path.resolve(process.cwd(), plotsDir || defaultOutputDir);
    await generatePlots(resolvedOutputPath, resolvedPlotsDir);
    console.log(`Plots written to ${resolvedPlotsDir}`);
  }

  if (report.failures.length > 0) {
    console.error(`Skipped ${report.failures.length} sample(s) due to errors.`);
    for (const failure of report.failures.slice(0, 5)) {
      console.error(`${failure.imagePath}: ${failure.error}`);
    }
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}

module.exports = {
  runEvaluation,
  computeMetrics,
  scoreHit,
  getTopKMatches,
};
