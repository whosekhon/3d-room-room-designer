/**
 * MaterialLibrary.js
 * 
 * Manages reusable materials for furniture items to ensure consistent appearance
 * and efficient rendering.
 */

import * as THREE from 'three';

// Material definitions with consistent styling
const MATERIALS = {
  wood: {
    color: 0xd4a373,
    roughness: 0.6,
    metalness: 0.1,
    name: 'Wood',
    type: 'standard'
  },
  woodDark: {
    color: 0x5c4033,
    roughness: 0.7,
    metalness: 0.05,
    name: 'Dark Wood',
    type: 'standard'
  },
  woodLight: {
    color: 0xe8d5b8,
    roughness: 0.5,
    metalness: 0.0,
    name: 'Light Wood',
    type: 'standard'
  },
  fabric: {
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    name: 'Fabric',
    type: 'standard'
  },
  leather: {
    color: 0x3d2817,
    roughness: 0.3,
    metalness: 0.05,
    name: 'Leather',
    type: 'standard'
  },
  metal: {
    color: 0x888888,
    roughness: 0.2,
    metalness: 0.8,
    name: 'Metal',
    type: 'standard'
  },
  glass: {
    color: 0xffffff,
    roughness: 0.1,
    metalness: 0.0,
    transparent: true,
    opacity: 0.7,
    name: 'Glass',
    type: 'standard'
  },
  marble: {
    color: 0xf5f5f5,
    roughness: 0.3,
    metalness: 0.1,
    name: 'Marble',
    type: 'standard'
  },
  plastic: {
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.0,
    name: 'Plastic',
    type: 'standard'
  },
  concrete: {
    color: 0x999999,
    roughness: 0.8,
    metalness: 0.0,
    name: 'Concrete',
    type: 'standard'
  },
  plaster: {
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    name: 'Plaster',
    type: 'standard'
  }
};

// Furniture type to material mapping
const MATERIAL_MAPPING = {
  // Tables
  table: 'wood',
  diningTable: 'woodDark',
  coffeeTable: 'wood',
  consoleTable: 'woodDark',
  
  // Chairs
  chair: 'fabric',
  officeChair: 'leather',
  armchair: 'leather',
  stool: 'wood',
  
  // Beds
  bed: 'fabric',
  sofa: 'fabric',
  loveseat: 'fabric',
  
  // Storage
  wardrobe: 'woodDark',
  shelf: 'wood',
  bookshelf: 'wood',
  cabinet: 'wood',
  dresser: 'woodDark',
  
  // Lighting
  lamp: 'plastic',
  floorLamp: 'metal',
  tableLamp: 'plastic',
  
  // Decor
  rug: 'fabric',
  mirror: 'glass',
  plant: 'plastic',
  painting: 'plaster',
  
  // TV/Media
  tv: 'plastic',
  mediaUnit: 'wood'
};

// Wall materials
const WALL_MATERIALS = {
  white: {
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.0
  },
  lightGray: {
    color: 0xe0e0e0,
    roughness: 0.7,
    metalness: 0.0
  },
  gray: {
    color: 0x999999,
    roughness: 0.6,
    metalness: 0.0
  },
  darkGray: {
    color: 0x444444,
    roughness: 0.7,
    metalness: 0.0
  },
  beige: {
    color: 0xd4c5a3,
    roughness: 0.8,
    metalness: 0.0
  },
  warmWhite: {
    color: 0xfafafa,
    roughness: 0.8,
    metalness: 0.0
  }
};

const FLOOR_PRESETS_V2 = {
  oak: { color: 0xc79a6b, roughness: 0.62, metalness: 0.02, repeat: [2, 2] },
  walnut: { color: 0x7a5236, roughness: 0.58, metalness: 0.03, repeat: [2, 2] },
  tile: { color: 0xd6d6d1, roughness: 0.35, metalness: 0.05, repeat: [3, 3] },
  concrete: { color: 0x9fa4a8, roughness: 0.85, metalness: 0.0, repeat: [2.5, 2.5] },
};

const WALL_PRESETS_V2 = {
  white: { color: 0xffffff, roughness: 0.85, metalness: 0.0 },
  warmWhite: { color: 0xf7f2ea, roughness: 0.85, metalness: 0.0 },
  gray: { color: 0xc6ccd3, roughness: 0.8, metalness: 0.0 },
  beige: { color: 0xd9c7a9, roughness: 0.82, metalness: 0.0 },
  accentBlue: { color: 0x9ec5ff, roughness: 0.8, metalness: 0.0 },
  accentGreen: { color: 0x9dd3b5, roughness: 0.8, metalness: 0.0 },
};

export class MaterialLibrary {
  constructor() {
    this.materials = new Map();
    this.wallMaterials = new Map();
  }

  /**
   * Initialize the material library
   */
  init() {
    // Create materials
    for (const [name, config] of Object.entries(MATERIALS)) {
      this.materials.set(name, this.createMaterial(name, config));
    }
    
    // Create wall materials
    for (const [name, config] of Object.entries(WALL_MATERIALS)) {
      this.wallMaterials.set(name, this.createMaterial(name, config, { transparent: false, opacity: 1 }));
    }
    
    return this;
  }

  /**
   * Create a material from configuration
   */
  createMaterial(name, config, extraProps = {}) {
    const baseConfig = {
      color: config.color,
      roughness: config.roughness,
      metalness: config.metalness,
      name: name,
      ...extraProps,
      ...config
    };

    // Handle special materials
    if (config.type === 'standard') {
      return new THREE.MeshStandardMaterial(baseConfig);
    }
    
    return new THREE.MeshStandardMaterial(baseConfig);
  }

  /**
   * Get a material by name
   */
  getMaterial(name) {
    return this.materials.get(name) || this.materials.get('wood');
  }

  /**
   * Get a material for a furniture type
   */
  getMaterialForFurniture(furnitureType) {
    const materialName = MATERIAL_MAPPING[furnitureType] || 'wood';
    return this.getMaterial(materialName);
  }

  /**
   * Get a wall material by name
   */
  getWallMaterial(name) {
    return this.wallMaterials.get(name) || this.wallMaterials.get('white');
  }

  /**
   * Reset all materials to default
   */
  resetMaterials() {
    this.materials.clear();
    this.wallMaterials.clear();
    return this.init();
  }

  /**
   * Dispose all materials
   */
  dispose() {
    for (const material of this.materials.values()) {
      material.dispose();
    }
    for (const material of this.wallMaterials.values()) {
      material.dispose();
    }
    this.materials.clear();
    this.wallMaterials.clear();
  }

  /**
   * Get list of available materials
   */
  getAvailableMaterials() {
    return Array.from(this.materials.entries()).map(([name, material]) => ({
      name,
      color: material.color,
      roughness: material.roughness,
      metalness: material.metalness
    }));
  }

  /**
   * Get list of available wall materials
   */
  getAvailableWallMaterials() {
    return Array.from(this.wallMaterials.entries()).map(([name, material]) => ({
      name,
      color: material.color
    }));
  }

  getFloorPreset(name = 'oak') {
    return FLOOR_PRESETS_V2[name] || FLOOR_PRESETS_V2.oak;
  }

  getWallPresetV2(name = 'white') {
    return WALL_PRESETS_V2[name] || WALL_PRESETS_V2.white;
  }

  listFloorPresetsV2() {
    return Object.keys(FLOOR_PRESETS_V2);
  }

  listWallPresetsV2() {
    return Object.keys(WALL_PRESETS_V2);
  }
}

export const materialLibrary = new MaterialLibrary();
