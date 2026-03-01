const STORAGE_KEY = 'roomDesigner.ai.experiences.v1';
const MAX_EXPERIENCES = 200;

export const logExperience = (roomDims, items, summary) => {
  try {
    const experiences = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const payload = (roomDims && typeof roomDims === 'object' && !Array.isArray(roomDims) && roomDims.finalFurnitureSnapshot)
      ? roomDims
      : null;
    const normalizedRoomDims = payload?.roomDims || roomDims;
    const normalizedItems = payload?.finalFurnitureSnapshot || items || [];
    const normalizedSummary = payload?.actionsSummary || summary || '';
    
    const newExp = {
      timestamp: Date.now(),
      roomDims: normalizedRoomDims,
      items: normalizedItems.map(it => ({
        type: it.type,
        position: it.position,
        dimensions: it.dimensions
      })),
      summary: normalizedSummary,
      id: `${Date.now()}_${Math.floor(Math.random() * 100000)}`,
      ts: Date.now(),
      actionsSummary: payload?.actionsSummary,
      wasFallbackUsed: payload?.wasFallbackUsed,
      unplacedCount: payload?.unplacedCount,
    };

    experiences.unshift(newExp);
    
    // Cap size
    const capped = experiences.slice(0, MAX_EXPERIENCES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
  } catch (e) {
    console.error("Failed to log experience", e);
  }
};

export const logFailure = (prompt, rawOutput, reason) => {
  try {
    const payload = (prompt && typeof prompt === 'object' && !Array.isArray(prompt)) ? prompt : null;
    const failures = JSON.parse(localStorage.getItem('roomDesigner.ai.failures') || '[]');
    failures.push({
      timestamp: Date.now(),
      prompt: payload?.prompt || prompt,
      rawOutput: payload?.rawOutput || rawOutput,
      reason: payload?.reason || reason
    });
    localStorage.setItem('roomDesigner.ai.failures', JSON.stringify(failures.slice(-50)));
  } catch (e) {}
};

export const recordExperienceEvent = logExperience;
export const recordFailureEvent = logFailure;

export function getRecentExperiences(limit = 10) {
  return getExperiences().slice(-limit).reverse();
}

export function clearAIHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('roomDesigner.ai.failures');
  } catch (e) {}
}

export const getExperiences = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch (e) {
    return [];
  }
};
