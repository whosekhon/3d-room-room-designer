import { validateAIResponseSchema } from './schema';

function extractLikelyJSONObject(raw) {
  if (typeof raw !== 'string') return '';

  const noFences = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const first = noFences.indexOf('{');
  const last = noFences.lastIndexOf('}');
  if (first === -1 || last === -1 || last <= first) {
    return noFences;
  }

  return noFences.slice(first, last + 1);
}

function tryParse(raw) {
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

export async function parseAndValidateAIJson({
  raw,
  repairJSON,
}) {
  const firstPass = tryParse(raw);
  if (firstPass.ok) {
    const validated = validateAIResponseSchema(firstPass.data);
    if (validated.success) {
      return {
        ok: true,
        parseStatus: 'success',
        attempts: 1,
        data: validated.data,
      };
    }
  }

  const extracted = extractLikelyJSONObject(raw);
  const secondPass = tryParse(extracted);
  if (secondPass.ok) {
    const validated = validateAIResponseSchema(secondPass.data);
    if (validated.success) {
      return {
        ok: true,
        parseStatus: 'success',
        attempts: 1,
        data: validated.data,
      };
    }
  }

  // Attempt 2 (repair call)
  const repairedRaw = await repairJSON(raw);
  const repairedExtracted = extractLikelyJSONObject(repairedRaw || '');
  const repairedPass = tryParse(repairedExtracted);

  if (repairedPass.ok) {
    const validated = validateAIResponseSchema(repairedPass.data);
    if (validated.success) {
      return {
        ok: true,
        parseStatus: 'repair',
        attempts: 2,
        data: validated.data,
      };
    }
    return {
      ok: false,
      parseStatus: 'fallback',
      attempts: 2,
      error: validated.error || 'Schema validation failed after repair.',
      repairedRaw,
    };
  }

  return {
    ok: false,
    parseStatus: 'fallback',
    attempts: 2,
    error: 'Could not parse valid JSON after repair attempt.',
    repairedRaw,
  };
}
