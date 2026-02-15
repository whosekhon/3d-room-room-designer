import { canonicalizeFurnitureType } from './promptParser';

const ALLOWED_TYPES = [
  'table',
  'chair',
  'wardrobe',
  'bed',
  'sofa',
  'bookshelf',
  'window',
  'door',
  'curtain',
  'rug',
  'art',
  'lamp',
  'ceilingLight',
  'plant',
  'tv',
  'mirror',
  'console',
  'ottoman',
  'nightstand',
  'desk',
  'bench',
  'stool',
  'laptop',
];

const TYPE_SET = new Set(ALLOWED_TYPES.map((t) => t.toLowerCase()));

function toFiniteNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toPositiveCount(v) {
  if (v == null) return 1;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.max(1, Math.floor(n));
}

function normalizeLegacyShape(input) {
  if (!input || typeof input !== 'object') return input;

  if (Array.isArray(input.items)) return input;

  if (Array.isArray(input.furniture)) {
    return {
      roomId: input.roomId,
      items: input.furniture.map((f) => ({
        type: f?.type,
        x: Array.isArray(f?.position) ? f.position[0] : undefined,
        z: Array.isArray(f?.position) ? f.position[2] : undefined,
        rotationY: toFiniteNumber(f?.rotationY) ?? 0,
        width: toFiniteNumber(f?.dimensions?.width) ?? undefined,
        length: toFiniteNumber(f?.dimensions?.depth) ?? undefined,
      })),
      explanation: input.explanation,
    };
  }

  return input;
}

export function validateAIResponseSchema(input) {
  const normalized = normalizeLegacyShape(input);

  if (!normalized || typeof normalized !== 'object') {
    return { success: false, error: 'Top-level value must be an object.' };
  }

  if (!Array.isArray(normalized.items)) {
    return { success: false, error: 'Schema requires an "items" array.' };
  }

  const items = [];
  for (let i = 0; i < normalized.items.length; i += 1) {
    const item = normalized.items[i];
    if (!item || typeof item !== 'object') {
      return { success: false, error: `Item ${i} must be an object.` };
    }

    const rawType = String(item.type || '').trim().toLowerCase();
    const canonicalType = canonicalizeFurnitureType(rawType) || rawType;
    if (!canonicalType || !TYPE_SET.has(canonicalType)) {
      return { success: false, error: `Item ${i} has invalid type "${item.type}".` };
    }

    const count = toPositiveCount(item.count);
    if (count == null) {
      return { success: false, error: `Item ${i} has invalid count.` };
    }

    const x = item.x == null ? null : toFiniteNumber(item.x);
    const z = item.z == null ? null : toFiniteNumber(item.z);
    const rotationY = toFiniteNumber(item.rotationY);
    if (rotationY == null) {
      return { success: false, error: `Item ${i} has invalid rotationY.` };
    }

    const width = item.width == null ? null : toFiniteNumber(item.width);
    const length = item.length == null ? null : toFiniteNumber(item.length);

    items.push({
      type: canonicalType,
      count,
      x,
      z,
      rotationY,
      width,
      length,
    });
  }

  return {
    success: true,
    data: {
      roomId: typeof normalized.roomId === 'string' ? normalized.roomId : undefined,
      items,
      explanation: typeof normalized.explanation === 'string' ? normalized.explanation : undefined,
    },
  };
}

export function getAISchemaPromptSnippet() {
  return `
JSON schema:
{
  "roomId": "string (optional)",
  "items": [
    {
      "type": "table|chair|wardrobe|bed|sofa|bookshelf|window|door|curtain|rug|art|lamp|ceilingLight|plant|tv|mirror|console|ottoman|nightstand|desk|bench|stool|laptop",
      "count": "number optional (>=1)",
      "x": "number optional",
      "z": "number optional",
      "rotationY": "number required",
      "width": "number optional",
      "length": "number optional"
    }
  ]
}

Example output:
{
  "roomId": "room_1",
  "items": [
    { "type": "bed", "count": 1, "x": 0, "z": -1.2, "rotationY": 0, "width": 2.0, "length": 1.5 },
    { "type": "chair", "count": 2, "x": 1.1, "z": 0.8, "rotationY": 1.57, "width": 0.6, "length": 0.6 }
  ]
}`;
}

export { ALLOWED_TYPES };
