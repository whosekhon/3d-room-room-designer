import { ALLOWED_TYPES } from './schema';

const FLOOR_Y = 0;
const ROOM_MARGIN = 0.15;
const LARGE_ITEM_AREA = 1.2;
const KNOWN_TYPES = new Set(ALLOWED_TYPES.map((t) => t.toLowerCase()));

const DEFAULT_DIMS = {
  table: { width: 1.5, height: 0.8, depth: 0.8 },
  chair: { width: 0.6, height: 0.9, depth: 0.6 },
  wardrobe: { width: 1.2, height: 2.4, depth: 0.6 },
  bed: { width: 2, height: 0.4, depth: 1.5 },
  sofa: { width: 2, height: 0.8, depth: 0.9 },
  bookshelf: { width: 1, height: 2, depth: 0.3 },
  window: { width: 1.2, height: 1.5, depth: 0.2 },
  door: { width: 0.9, height: 2.1, depth: 0.2 },
  curtain: { width: 1.5, height: 2.0, depth: 0.1 },
  rug: { width: 2, height: 0.02, depth: 1.5 },
  art: { width: 0.8, height: 1.0, depth: 0.05 },
  lamp: { width: 0.3, height: 0.5, depth: 0.3 },
  ceilingLight: { width: 0.4, height: 0.2, depth: 0.4 },
  plant: { width: 0.4, height: 0.8, depth: 0.4 },
  tv: { width: 1.2, height: 0.7, depth: 0.1 },
  mirror: { width: 0.6, height: 1.0, depth: 0.05 },
  console: { width: 1.2, height: 0.8, depth: 0.4 },
  ottoman: { width: 0.6, height: 0.4, depth: 0.6 },
  nightstand: { width: 0.5, height: 0.6, depth: 0.4 },
  desk: { width: 1.4, height: 0.78, depth: 0.7 },
  bench: { width: 1.2, height: 0.5, depth: 0.5 },
  stool: { width: 0.45, height: 0.75, depth: 0.45 },
  laptop: { width: 0.35, height: 0.04, depth: 0.25 },
};

function normalizeRoom(roomDimensions) {
  return {
    width: Number.isFinite(roomDimensions?.width) ? roomDimensions.width : 4,
    depth: Number.isFinite(roomDimensions?.depth) ? roomDimensions.depth : 4,
    height: Number.isFinite(roomDimensions?.height) ? roomDimensions.height : 2.5,
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeItem(item) {
  const type = String(item?.type || '').toLowerCase();
  if (!KNOWN_TYPES.has(type)) return null;
  const count = Math.max(1, Math.floor(Number(item.count || 1)));
  return {
    type,
    count,
    x: Number.isFinite(item.x) ? item.x : null,
    z: Number.isFinite(item.z) ? item.z : null,
    rotationY: Number.isFinite(item.rotationY) ? item.rotationY : 0,
    width: Number.isFinite(item.width) ? item.width : null,
    length: Number.isFinite(item.length) ? item.length : null,
  };
}

function expandCounts(items = []) {
  const expanded = [];
  items.forEach((item) => {
    const normalized = normalizeItem(item);
    if (!normalized) return;
    for (let i = 0; i < normalized.count; i += 1) {
      expanded.push({ ...normalized, count: 1 });
    }
  });
  return expanded;
}

function buildDims(item, room) {
  const fallback = DEFAULT_DIMS[item.type] || DEFAULT_DIMS.table;
  const width = Number.isFinite(item.width) ? item.width : fallback.width;
  const depth = Number.isFinite(item.length) ? item.length : fallback.depth;
  return {
    width: clamp(width, 0.2, room.width * 0.9),
    depth: clamp(depth, 0.2, room.depth * 0.9),
    height: fallback.height,
  };
}

function aabbOverlap(a, b) {
  return (
    Math.abs(a.x - b.x) < (a.width / 2 + b.width / 2) &&
    Math.abs(a.z - b.z) < (a.depth / 2 + b.depth / 2)
  );
}

function isValidSpot(candidate, room, occupied) {
  if (!Number.isFinite(candidate.x) || !Number.isFinite(candidate.z)) return false;
  if (Math.abs(candidate.x) > room.width / 2 || Math.abs(candidate.z) > room.depth / 2) return false;

  const withinX = Math.abs(candidate.x) + candidate.width / 2 <= room.width / 2 - ROOM_MARGIN;
  const withinZ = Math.abs(candidate.z) + candidate.depth / 2 <= room.depth / 2 - ROOM_MARGIN;
  if (!withinX || !withinZ) return false;

  return !occupied.some((other) => aabbOverlap(candidate, other));
}

function clampToRoom(x, z, dims, room) {
  const maxX = room.width / 2 - dims.width / 2 - ROOM_MARGIN;
  const maxZ = room.depth / 2 - dims.depth / 2 - ROOM_MARGIN;
  return {
    x: clamp(x, -maxX, maxX),
    z: clamp(z, -maxZ, maxZ),
  };
}

function generateWallCandidates(dims, room) {
  const maxX = room.width / 2 - dims.width / 2 - ROOM_MARGIN;
  const maxZ = room.depth / 2 - dims.depth / 2 - ROOM_MARGIN;
  return [
    { x: 0, z: -maxZ },
    { x: 0, z: maxZ },
    { x: -maxX, z: 0 },
    { x: maxX, z: 0 },
    { x: -maxX, z: -maxZ },
    { x: maxX, z: -maxZ },
    { x: -maxX, z: maxZ },
    { x: maxX, z: maxZ },
  ];
}

function generateGridCandidates(dims, room) {
  const points = [];
  const stepX = Math.max(0.6, dims.width + 0.15);
  const stepZ = Math.max(0.6, dims.depth + 0.15);

  for (let z = -room.depth / 2; z <= room.depth / 2; z += stepZ) {
    for (let x = -room.width / 2; x <= room.width / 2; x += stepX) {
      points.push(clampToRoom(x, z, dims, room));
    }
  }

  return points;
}

function fallbackLayoutFromCounts(requestedCounts = {}) {
  const items = Object.entries(requestedCounts).map(([type, count]) => ({
    type,
    count,
    rotationY: 0,
    x: null,
    z: null,
    width: null,
    length: null,
  }));
  if (items.length) {
    return { roomId: undefined, items, explanation: 'Fallback deterministic layout created.' };
  }
  return {
    roomId: undefined,
    items: [{ type: 'table', count: 1, rotationY: 0, x: null, z: null, width: null, length: null }],
    explanation: 'Fallback deterministic layout created.',
  };
}

export function compileDesign({
  validatedDesign,
  roomDimensions,
  existingFurniture = [],
  allowOverlapWhenNecessary = false,
}) {
  const room = normalizeRoom(roomDimensions);
  const expanded = expandCounts(validatedDesign?.items || []);
  const occupied = (existingFurniture || []).map((item) => ({
    x: Number(item?.position?.[0] || 0),
    z: Number(item?.position?.[2] || 0),
    width: Number(item?.dimensions?.width || 1),
    depth: Number(item?.dimensions?.depth || 1),
  }));

  const sorted = expanded
    .map((item, idx) => ({ ...item, _idx: idx }))
    .sort((a, b) => {
      const aDims = DEFAULT_DIMS[a.type] || DEFAULT_DIMS.table;
      const bDims = DEFAULT_DIMS[b.type] || DEFAULT_DIMS.table;
      return bDims.width * bDims.depth - aDims.width * aDims.depth;
    });

  const compiled = [];
  const unplacedItems = [];

  sorted.forEach((item) => {
    const dims = buildDims(item, room);

    let chosen = null;

    if (Number.isFinite(item.x) && Number.isFinite(item.z)) {
      const clamped = clampToRoom(item.x, item.z, dims, room);
      const direct = { ...clamped, width: dims.width, depth: dims.depth };
      if (isValidSpot(direct, room, occupied)) {
        chosen = clamped;
      }
    }

    if (!chosen) {
      const area = dims.width * dims.depth;
      const candidates = area >= LARGE_ITEM_AREA
        ? [...generateWallCandidates(dims, room), ...generateGridCandidates(dims, room)]
        : generateGridCandidates(dims, room);

      for (let i = 0; i < candidates.length; i += 1) {
        const candidate = candidates[i];
        const check = { ...candidate, width: dims.width, depth: dims.depth };
        if (isValidSpot(check, room, occupied)) {
          chosen = candidate;
          break;
        }
      }
    }

    if (!chosen && allowOverlapWhenNecessary) {
      chosen = clampToRoom(0, 0, dims, room);
    }

    if (!chosen) {
      unplacedItems.push({
        type: item.type,
        rotationY: item.rotationY,
        dimensions: { width: dims.width, height: dims.height, depth: dims.depth },
        reason: 'No valid non-overlapping position found in room bounds.',
      });
      return;
    }

    const box = { x: chosen.x, z: chosen.z, width: dims.width, depth: dims.depth };
    occupied.push(box);
    compiled.push({
      type: item.type,
      rotationY: item.rotationY,
      roomId: validatedDesign?.roomId,
      position: [chosen.x, FLOOR_Y, chosen.z],
      dimensions: { width: dims.width, height: dims.height, depth: dims.depth },
    });
  });

  return {
    items: compiled,
    unplacedItems,
    explanation: validatedDesign?.explanation || 'Applied deterministic AI layout.',
  };
}

export function compileFallbackFromPrompt({
  requestedCounts,
  roomDimensions,
  existingFurniture = [],
  allowOverlapWhenNecessary = false,
}) {
  const fallbackDesign = fallbackLayoutFromCounts(requestedCounts);
  const compiled = compileDesign({
    validatedDesign: fallbackDesign,
    roomDimensions,
    existingFurniture,
    allowOverlapWhenNecessary,
  });

  return {
    ...compiled,
    explanation: 'AI placement fallback used to guarantee visible placement.',
  };
}
