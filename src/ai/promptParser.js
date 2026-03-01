/**
 * Lightweight prompt parser to extract requested item counts.
 */
export const extractRequestedCounts = (prompt) => {
  const counts = [];
  const regex = /(\d+)\s+(tables|chairs|beds|sofas|wardrobes|bookshelves|windows|doors|plants|lamps|rugs|arts|tvs|mirrors|consoles|ottomans|nightstands|desks|benches|stools|laptops)/gi;
  
  let match;
  while ((match = regex.exec(prompt)) !== null) {
    counts.push({
      count: parseInt(match[1], 10),
      type: match[2].toLowerCase().replace(/s$/, '') // simple de-pluralize
    });
  }
  
  return counts;
};

/**
 * Ensure the parsed design contains at least the requested counts for each type.
 * Accepts either an array of requested counts (from `extractRequestedCounts`) or
 * an object map { type: count }.
 * Returns a normalized design object: { items: [...] }
 */
export function reconcileCountsInDesign(design, requestedCounts = []) {
  const items = Array.isArray(design?.items) ? [...design.items] : Array.isArray(design) ? [...design] : [];

  // Normalize requestedCounts into a map
  const reqMap = {};
  if (Array.isArray(requestedCounts)) {
    requestedCounts.forEach((r) => {
      if (r && r.type) reqMap[String(r.type).toLowerCase()] = Number(r.count) || 0;
    });
  } else if (requestedCounts && typeof requestedCounts === 'object') {
    Object.entries(requestedCounts).forEach(([k, v]) => { reqMap[String(k).toLowerCase()] = Number(v) || 0; });
  }

  // Count existing items
  const counts = {};
  items.forEach((it) => {
    const t = (it.type || '').toLowerCase();
    if (!t) return;
    counts[t] = (counts[t] || 0) + 1;
  });

  // For each requested type, add placeholder copies if needed
  Object.entries(reqMap).forEach(([type, desired]) => {
    const have = counts[type] || 0;
    if (desired > have) {
      const template = items.find((it) => (it.type || '').toLowerCase() === type) || { type, x: 0, z: 0, rotationY: 0, width: 1, length: 1, dimensions: { width: 1, depth: 1 } };
      for (let i = 0; i < desired - have; i += 1) {
        const copy = {
          ...template,
          id: Date.now() + Math.floor(Math.random() * 10000) + i,
          x: (template.x || 0) + (i + 1) * 0.5,
          z: (template.z || 0) + (i + 1) * 0.5,
        };
        items.push(copy);
      }
    }
  });

  return { items };
}