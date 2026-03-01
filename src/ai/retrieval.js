import { getExperiences } from './experienceLogger';

/**
 * Finds past experiences similar to current prompt.
 * Uses simple keyword overlap.
 */
export const getRelevantExperiences = (prompt) => {
  const experiences = getExperiences();
  if (!experiences.length) return [];

  const promptWords = prompt.toLowerCase().split(/\s+/);
  
  const scored = experiences.map(exp => {
    const summaryWords = exp.summary.toLowerCase().split(/\s+/);
    const overlap = promptWords.filter(w => summaryWords.includes(w)).length;
    return { ...exp, score: overlap };
  });

  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
};

/**
 * Builds context for AI from relevant experiences, formatted for the design prompt.
 * Returns an object with examplesText, avoidText, examplesUsedCount for AIAssistant.
 */
export const buildRetrievalContext = (prompt, requestedCounts = [], roomDimensions = null) => {
  const relevant = getRelevantExperiences(prompt);
  
  let examplesText = '';
  if (relevant.length > 0) {
    examplesText = "\n--- SIMILAR PAST DESIGNS ---\n";
    relevant.forEach((exp, idx) => {
      examplesText += `Example ${idx + 1}: ${exp.summary || 'A design'}\n`;
    });
    examplesText += "------------------------------\n";
  }

  return {
    examplesText,
    avoidText: '',
    examplesUsedCount: relevant.length,
    examples: relevant,
    failures: []
  };
};
