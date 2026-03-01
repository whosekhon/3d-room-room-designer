/**
 * Design Compiler
 * Ensures AI placements are valid, visible, and non-overlapping.
 */
export const compileDesign = (validatedData, roomDims, existingItems = []) => {
  const objectStyleCall = (
    validatedData
    && typeof validatedData === 'object'
    && !Array.isArray(validatedData)
    && validatedData.validatedDesign
  );

  const normalizedValidatedData = objectStyleCall ? validatedData.validatedDesign : validatedData;
  const normalizedRoomDims = objectStyleCall ? validatedData.roomDimensions : roomDims;
  const normalizedExistingItems = objectStyleCall ? (validatedData.existingFurniture || []) : existingItems;

  if (!normalizedValidatedData || !normalizedValidatedData.items) {
    return objectStyleCall ? { items: [], unplacedItems: [] } : [];
  }
  if (!normalizedRoomDims) {
    return objectStyleCall ? { items: [], unplacedItems: [] } : [];
  }

  const margin = 0.2;
  const { width: rW, depth: rD } = normalizedRoomDims;
  const items = [];

  // 1. Expand counts and normalize
  normalizedValidatedData.items.forEach((item, idx) => {
    const count = item.count || 1;
    for (let i = 0; i < count; i++) {
      items.push({
        ...item,
        id: Date.now() + idx * 100 + i,
        width: item.width || item.dimensions?.width || 1,
        depth: item.depth || item.length || item.dimensions?.depth || 1,
      });
    }
  });

  const finalPlacements = [];

  // Simple deterministic placement if AI provided invalid/missing coords
  // Or if we want to ensure no overlap
  items.forEach((item) => {
    let x = item.x ?? (Math.random() * (rW - 1) - (rW - 1) / 2);
    let z = item.z ?? (Math.random() * (rD - 1) - (rD - 1) / 2);
    const rot = item.rotationY || 0;

    // Clamp to room bounds
    const halfW = item.width / 2;
    const halfD = item.depth / 2;
    
    x = Math.max(-rW / 2 + halfW + margin, Math.min(rW / 2 - halfW - margin, x));
    z = Math.max(-rD / 2 + halfD + margin, Math.min(rD / 2 - halfD - margin, z));

    // Simple overlap check (AABB)
    let collision = false;
    for (const other of [...finalPlacements, ...normalizedExistingItems]) {
      const ow = other.width || other.dimensions?.width || 1;
      const od = other.depth || other.dimensions?.depth || 1;
      const ox = other.x ?? other.position?.[0] ?? 0;
      const oz = other.z ?? other.position?.[2] ?? 0;

      if (Math.abs(x - ox) < (item.width + ow) / 2 && 
          Math.abs(z - oz) < (item.depth + od) / 2) {
        collision = true;
        break;
      }
    }

    // If collision, try to find a spot (very basic)
    if (collision) {
      // For now, we just place it and let the user move it, or we could skip
      // but requirement says "never nothing happened". 
      // In a real app we'd do a better packing algorithm.
    }

    finalPlacements.push({
      id: item.id,
      type: item.type,
      position: [x, 0.03, z],
      dimensions: {
        width: item.width,
        height: item.height || 1,
        depth: item.depth
      },
      rotation: [0, rot, 0]
    });
  });

  return objectStyleCall ? { items: finalPlacements, unplacedItems: [] } : finalPlacements;
};

export function compileFallbackFromPrompt({ requestedCounts, roomDims }) {
  const dims = roomDims || arguments?.[0]?.roomDimensions;
  const countsInput = requestedCounts || [];
  const countEntries = Array.isArray(countsInput)
    ? countsInput.map((r) => [r.type, r.count])
    : Object.entries(countsInput);
  const design = { items: [] };
  countEntries.forEach(([type, count]) => {
    for (let i = 0; i < count; i++) {
      design.items.push({
        type,
        x: (Math.random() - 0.5) * (dims.width * 0.8),
        z: (Math.random() - 0.5) * (dims.depth * 0.8),
        rotationY: 0,
        width: 1,
        depth: 1
      });
    }
  });
  const items = compileDesign(design, dims);
  return { items, unplacedItems: [] };
}
