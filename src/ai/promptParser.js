const TYPE_ALIASES = {
  table: 'table',
  tables: 'table',
  tablecross: 'table',
  tableround: 'table',
  tablecoffee: 'table',
  chair: 'chair',
  chairs: 'chair',
  chairmoderncushion: 'chair',
  chairdesk: 'chair',
  bed: 'bed',
  beds: 'bed',
  beddouble: 'bed',
  bedsingle: 'bed',
  sofa: 'sofa',
  sofas: 'sofa',
  loungesofa: 'sofa',
  loungedesignsofa: 'sofa',
  wardrobe: 'wardrobe',
  wardrobes: 'wardrobe',
  closet: 'wardrobe',
  bookshelf: 'bookshelf',
  bookshelves: 'bookshelf',
  bookcase: 'bookshelf',
  bookcaseclosedwide: 'bookshelf',
  lamp: 'lamp',
  lamps: 'lamp',
  lamproundfloor: 'lamp',
  plant: 'plant',
  plants: 'plant',
  pottedplant: 'plant',
  rug: 'rug',
  rugs: 'rug',
  rugrectangle: 'rug',
  tv: 'tv',
  television: 'tv',
  televisionmodern: 'tv',
  mirror: 'mirror',
  mirrors: 'mirror',
  bathroommirror: 'mirror',
  console: 'console',
  consoles: 'console',
  sidetabledrawers: 'console',
  ottoman: 'ottoman',
  ottomans: 'ottoman',
  nightstand: 'nightstand',
  nightstands: 'nightstand',
  desk: 'desk',
  desks: 'desk',
  bench: 'bench',
  benches: 'bench',
  stool: 'stool',
  stools: 'stool',
  laptop: 'laptop',
  laptops: 'laptop',
  doorwayopen: 'door',
  doorway: 'door',
};

export function canonicalizeFurnitureType(token = '') {
  const key = String(token || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return TYPE_ALIASES[key] || null;
}

export function extractRequestedCounts(prompt = '') {
  const text = String(prompt || '').toLowerCase();
  const counts = {};
  const regex = /(\d+)\s+([a-zA-Z0-9_-]+)/g;

  let match = regex.exec(text);
  while (match) {
    const amount = Number(match[1]);
    const token = canonicalizeFurnitureType(match[2]);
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
