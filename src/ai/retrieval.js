import { loadExperiences, loadFailures } from './experienceLogger';

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

function scoreOverlap(aText, bText) {
  const a = new Set(tokenize(aText));
  const b = new Set(tokenize(bText));
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  a.forEach((token) => {
    if (b.has(token)) hit += 1;
  });
  return hit / Math.max(a.size, b.size);
}

function roomBucket(roomDims) {
  const w = Number(roomDims?.width || 4);
  const d = Number(roomDims?.depth || 4);
  const area = w * d;
  if (area < 20) return 'small';
  if (area < 45) return 'medium';
  return 'large';
}

function countsToText(counts = {}) {
  return Object.entries(counts)
    .map(([type, count]) => `${count} ${type}`)
    .join(' ');
}

function scoreExperience(prompt, requestedCounts, roomDims, exp) {
  const promptScore = scoreOverlap(prompt, `${exp.prompt || ''} ${exp.actionsSummary || ''}`);
  const countsScore = scoreOverlap(countsToText(requestedCounts), countsToText(exp.countsByType || {}));
  const bucketScore = roomBucket(roomDims) === roomBucket(exp.roomDims) ? 0.3 : 0;
  return promptScore + countsScore + bucketScore;
}

export function findSimilarExperiences(prompt, requestedCounts = {}, roomDims = {}, limit = 3) {
  const experiences = loadExperiences();
  return experiences
    .map((exp) => ({ exp, score: scoreExperience(prompt, requestedCounts, roomDims, exp) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((row) => row.exp);
}

export function buildRetrievalContext(prompt, requestedCounts = {}, roomDims = {}) {
  const examples = findSimilarExperiences(prompt, requestedCounts, roomDims, 3);
  const failures = loadFailures()
    .map((fail) => ({ fail, score: scoreOverlap(prompt, fail.prompt) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((row) => row.fail);

  return {
    examplesText: examples
      .map((exp, idx) => (
        `Example ${idx + 1}: counts=${JSON.stringify(exp.countsByType || {})}; roomBucket=${roomBucket(exp.roomDims)}; zones=${JSON.stringify((exp.finalItemsSummary || []).slice(0, 8).map((i) => ({ type: i.type, zone: (i.x >= 0 ? 'right' : 'left') + '-' + (i.z >= 0 ? 'front' : 'back') })))}; fallback=${Boolean(exp.wasFallbackUsed)}`
      ))
      .join('\n'),
    avoidText: failures
      .map((f, idx) => (`Mistake ${idx + 1}: ${f.reason} (from prompt: "${f.prompt}")`))
      .join('\n'),
    examples,
    failures,
    examplesUsedCount: examples.length,
  };
}
