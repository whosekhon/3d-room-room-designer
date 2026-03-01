import { aiSchema } from './schema';
import { ollamaGenerateJSON } from '../api';
import { AI_DEFAULT_MODEL } from './modelConfig';

const AI_MODEL = AI_DEFAULT_MODEL;

/**
 * Attempts to parse JSON from AI response with multiple recovery steps.
 */
export const safeParseJSON = (raw) => {
  if (!raw) throw new Error("Empty AI response");

  let clean = raw.trim();

  // 1. Direct parse
  try {
    return JSON.parse(clean);
  } catch (e) {}

  // 2. Cleanup markdown and boundaries
  if (clean.includes('```')) {
    const match = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match) clean = match[1];
  }

  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    clean = clean.substring(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(clean);
  } catch (e) {}

  throw new Error("Standard JSON parsing failed");
};

/**
 * High-level parse + validate + repair
 */
export async function parseAndValidateAIJson(params = {}) {
  const { raw, repairJSON, onDebug } = params;
  if (!raw) throw new Error('No raw text provided to parseAndValidateAIJson');

  let data = null;
  let method = 'direct';

  try {
    data = safeParseJSON(raw);
  } catch (e) {
    if (onDebug) onDebug(`Initial parse failed: ${e.message}. Attempting repair...`);

    // Attempt LLM repair via provided hook or fallback to local ollama helper
    try {
      if (typeof repairJSON === 'function') {
        const repaired = await repairJSON(raw);
        data = safeParseJSON(repaired);
      } else {
        const repairPrompt = `The following text was intended to be JSON but is invalid.\nFix it to be valid JSON matching this schema:\n{\n  "items": [\n    { "type": "string", "x": "number", "z": "number", "rotationY": "number", "width": "number", "length": "number", "count": "number" }\n  ]\n}\nReturn ONLY valid JSON.\nText:\n${raw}`;
        const repairedPayload = await ollamaGenerateJSON({ model: AI_MODEL, prompt: repairPrompt });
        // ollamaGenerateJSON returns parsed JSON most of the time, but ensure string handling
        const repairedText = typeof repairedPayload === 'string' ? repairedPayload : (repairedPayload?.response || JSON.stringify(repairedPayload));
        data = safeParseJSON(repairedText);
      }
      method = 'llm-repair';
    } catch (re) {
      if (onDebug) onDebug(`LLM repair failed: ${re.message}`);
      return { ok: false, error: 'Failed to parse AI response even after repair.' };
    }
  }

  // Validate with Zod
  try {
    const result = aiSchema.safeParse(data);
    if (!result.success) {
      if (onDebug) onDebug(`Schema validation failed: ${result.error.message}`);
      return { ok: false, error: result.error, parseStatus: 'schema-failure' };
    }
    return { ok: true, data: result.data, method, parseStatus: 'ok' };
  } catch (err) {
    if (onDebug) onDebug(`Validation threw: ${err.message}`);
    return { ok: false, error: err, parseStatus: 'validation-error' };
  }
}
