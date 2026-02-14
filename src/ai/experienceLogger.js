const EXPERIENCES_KEY = 'roomDesigner.ai.experiences.v1';
const FAILURES_KEY = 'roomDesigner.ai.failures.v1';
const MAX_ITEMS = 200;

function loadArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveArray(key, entries) {
  localStorage.setItem(key, JSON.stringify(entries.slice(-MAX_ITEMS)));
}

function summarizeFurniture(furniture = []) {
  const counts = {};
  furniture.forEach((item) => {
    const type = String(item?.type || 'unknown').toLowerCase();
    counts[type] = (counts[type] || 0) + 1;
  });
  return Object.entries(counts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, count]) => `${count} ${type}`)
    .join(', ');
}

function compactItems(items = []) {
  return (items || []).slice(0, 80).map((item) => ({
    type: item?.type,
    x: Number(item?.position?.[0] ?? item?.x ?? 0),
    z: Number(item?.position?.[2] ?? item?.z ?? 0),
    rot: Number(item?.rotationY ?? 0),
  }));
}

function toCountsByType(items = []) {
  const out = {};
  items.forEach((item) => {
    const type = String(item?.type || 'unknown').toLowerCase();
    out[type] = (out[type] || 0) + 1;
  });
  return out;
}

export function loadExperiences() {
  return loadArray(EXPERIENCES_KEY);
}

export function loadFailures() {
  return loadArray(FAILURES_KEY);
}

/**
 * Local experience replay only.
 * This does NOT train/update the model. It stores local examples for prompt retrieval.
 */
export function recordExperienceEvent({
  roomDims,
  promptUsed,
  finalFurnitureSnapshot,
  actionsSummary,
  source = 'user',
  wasFallbackUsed = false,
  unplacedCount = 0,
}) {
  const safeSnapshot = Array.isArray(finalFurnitureSnapshot) ? finalFurnitureSnapshot : [];

  const entries = loadExperiences();
  entries.push({
    id: `exp_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    ts: new Date().toISOString(),
    roomDims,
    prompt: promptUsed || '',
    finalItemsSummary: compactItems(safeSnapshot),
    countsByType: toCountsByType(safeSnapshot),
    wasFallbackUsed: Boolean(wasFallbackUsed),
    unplacedCount: Math.max(0, Number(unplacedCount) || 0),
    actionsSummary: actionsSummary || summarizeFurniture(safeSnapshot),
    source,
  });
  saveArray(EXPERIENCES_KEY, entries);
}

export function recordFailureEvent({ prompt, rawOutput, reason }) {
  const entries = loadFailures();
  entries.push({
    id: `fail_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    prompt: prompt || '',
    rawOutput: rawOutput || '',
    reason: reason || 'Unknown failure',
  });
  saveArray(FAILURES_KEY, entries);
}

export function clearAIHistory() {
  localStorage.removeItem(EXPERIENCES_KEY);
  localStorage.removeItem(FAILURES_KEY);
}

export function getRecentExperiences(limit = 10) {
  return loadExperiences().slice(-Math.max(1, limit)).reverse();
}
