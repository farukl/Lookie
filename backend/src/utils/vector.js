function cosineSimilarity(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
    return 0;
  }

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let i = 0; i < left.length; i += 1) {
    dot += left[i] * right[i];
    leftNorm += left[i] * left[i];
    rightNorm += right[i] * right[i];
  }

  if (leftNorm === 0 || rightNorm === 0) {
    return 0;
  }

  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

function createHashedVector(text, dimensions = 256) {
  const vector = new Array(dimensions).fill(0);
  const safeText = String(text || "").toLowerCase();

  for (let i = 0; i < safeText.length; i += 1) {
    const code = safeText.charCodeAt(i);
    vector[i % dimensions] += ((code % 31) + 1) / 100;
  }

  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}

module.exports = {
  cosineSimilarity,
  createHashedVector,
};
