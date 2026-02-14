const TYPE_ALIASES = {
  table: 'table',
  tables: 'table',
  chair: 'chair',
  chairs: 'chair',
  bed: 'bed',
  beds: 'bed',
  sofa: 'sofa',
  sofas: 'sofa',
  wardrobe: 'wardrobe',
  wardrobes: 'wardrobe',
  bookshelf: 'bookshelf',
  bookshelves: 'bookshelf',
  lamp: 'lamp',
  lamps: 'lamp',
  plant: 'plant',
  plants: 'plant',
  rug: 'rug',
  rugs: 'rug',
  tv: 'tv',
  mirror: 'mirror',
  mirrors: 'mirror',
  console: 'console',
  consoles: 'console',
  ottoman: 'ottoman',
  ottomans: 'ottoman',
  nightstand: 'nightstand',
  nightstands: 'nightstand',
};

export function extractRequestedCounts(prompt = '') {
  const text = String(prompt || '').toLowerCase();
  const counts = {};
  const regex = /(\d+)\s+([a-zA-Z]+)/g;

  let match = regex.exec(text);
  while (match) {
    const amount = Number(match[1]);
    const token = TYPE_ALIASES[match[2]];
    if (token && Number.isFinite(amount) && amount > 0) {
      counts[token] = (counts[token] || 0) + Math.floor(amount);
    }
    match = regex.exec(text);
  }

  return counts;
}

export function reconcileCountsInDesign(design, requestedCounts) {
  if (!design || !Array.isArray(design.items)) return design;
  if (!requestedCounts || Object.keys(requestedCounts).length === 0) return design;

  const nextItems = [...design.items];
  Object.entries(requestedCounts).forEach(([type, wanted]) => {
    const indexes = [];

    nextItems.forEach((item, idx) => {
      if (item.type === type) {
        indexes.push(idx);
      }
    });

    if (indexes.length === 0) {
      nextItems.push({
        type,
        count: wanted,
        x: null,
        z: null,
        rotationY: 0,
        width: null,
        length: null,
      });
      return;
    }

    const first = indexes[0];
    nextItems[first] = {
      ...nextItems[first],
      count: wanted,
    };

    for (let i = 1; i < indexes.length; i += 1) {
      nextItems[indexes[i]] = {
        ...nextItems[indexes[i]],
        count: 0,
      };
    }
  });

  return {
    ...design,
    items: nextItems.filter((item) => Math.max(0, Math.floor(item.count || 1)) > 0),
  };
}
