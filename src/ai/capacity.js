const FOOTPRINTS = {
  table: { width: 1.5, depth: 0.8 },
  chair: { width: 0.6, depth: 0.6 },
  wardrobe: { width: 1.2, depth: 0.6 },
  bed: { width: 2, depth: 1.5 },
  sofa: { width: 2, depth: 0.9 },
  bookshelf: { width: 1, depth: 0.3 },
  window: { width: 1.2, depth: 0.2 },
  door: { width: 0.9, depth: 0.2 },
  curtain: { width: 1.5, depth: 0.1 },
  rug: { width: 2, depth: 1.5 },
  art: { width: 0.8, depth: 0.05 },
  lamp: { width: 0.3, depth: 0.3 },
  ceilingLight: { width: 0.4, depth: 0.4 },
  plant: { width: 0.4, depth: 0.4 },
  tv: { width: 1.2, depth: 0.1 },
  mirror: { width: 0.6, depth: 0.05 },
  console: { width: 1.2, depth: 0.4 },
  ottoman: { width: 0.6, depth: 0.6 },
  nightstand: { width: 0.5, depth: 0.4 },
};

export const CAPACITY_THRESHOLDS = {
  HARD_LIMIT_COUNT: 25,
  DENSITY_WARN: 0.55,
  DENSITY_HARD: 0.75,
};

function safeRoom(roomDimensions) {
  return {
    width: Number.isFinite(roomDimensions?.width) ? roomDimensions.width : 4,
    depth: Number.isFinite(roomDimensions?.depth) ? roomDimensions.depth : 4,
  };
}

function itemFootprintArea(type) {
  const d = FOOTPRINTS[String(type || '').toLowerCase()] || FOOTPRINTS.table;
  return d.width * d.depth;
}

function sumExistingArea(existingFurniture = []) {
  return existingFurniture.reduce((sum, item) => {
    const w = Number(item?.dimensions?.width);
    const d = Number(item?.dimensions?.depth);
    if (Number.isFinite(w) && Number.isFinite(d) && w > 0 && d > 0) return sum + (w * d);
    return sum + itemFootprintArea(item?.type);
  }, 0);
}

function sumRequestedArea(requestedCounts = {}) {
  return Object.entries(requestedCounts).reduce((sum, [type, count]) => {
    const c = Math.max(0, Number(count) || 0);
    return sum + (itemFootprintArea(type) * c);
  }, 0);
}

function requestedTotalCount(requestedCounts = {}) {
  return Object.values(requestedCounts).reduce((sum, count) => sum + Math.max(0, Number(count) || 0), 0);
}

export function estimateCapacity({ roomDimensions, existingFurniture = [], requestedCounts = {} }) {
  const room = safeRoom(roomDimensions);
  const roomFloorArea = Math.max(0.1, room.width * room.depth);
  const occupiedArea = sumExistingArea(existingFurniture);
  const requestedArea = sumRequestedArea(requestedCounts);
  const existingCount = Array.isArray(existingFurniture) ? existingFurniture.length : 0;
  const newCount = requestedTotalCount(requestedCounts);
  const totalCount = existingCount + newCount;
  const density = (occupiedArea + requestedArea) / roomFloorArea;

  const requiresConfirm = (
    totalCount > CAPACITY_THRESHOLDS.HARD_LIMIT_COUNT
    || density > CAPACITY_THRESHOLDS.DENSITY_WARN
  );

  const hardExceeded = (
    totalCount > CAPACITY_THRESHOLDS.HARD_LIMIT_COUNT
    || density > CAPACITY_THRESHOLDS.DENSITY_HARD
  );

  return {
    roomFloorArea,
    occupiedArea,
    requestedArea,
    density,
    existingCount,
    newCount,
    totalCount,
    requiresConfirm,
    hardExceeded,
    thresholds: { ...CAPACITY_THRESHOLDS },
  };
}
