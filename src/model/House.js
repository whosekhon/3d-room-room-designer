/**
 * House Model
 * 
 * Represents a complete house with all levels, rooms, and connections.
 * This is the root model for the HouseStore.
 */

import { createLevel, cloneLevel, getLevelAABB, addRoomToLevel, removeRoomFromLevel, updateRoomInLevel } from './Level.js';
import { createRoom } from './Room.js';

// House modes
export const HOUSE_MODES = {
  _2D: '2D',
  _3D: '3D',
};

/**
 * Create a new House instance with default structure
 */
export function createHouse() {
  // Create default Ground Floor with one room
  const groundFloorId = 'floor_0';
  const defaultRoom = createRoom('room_1', {
    x: 0,
    z: 0,
    width: 8,
    depth: 8,
    name: 'Room 1',
    rotation: 0,
    walls: ['exterior', 'exterior', 'exterior', 'exterior'],
    color: '#e0e0e0',
  });

  const groundFloor = createLevel(groundFloorId, {
    name: 'Ground Floor',
    floor: 0,
    rooms: [defaultRoom],
    height: 2.5,
    color: '#ffffff',
  });

  return {
    id: 'house_0',
    name: 'My House',
    version: '3.0',
    createdAt: new Date().toISOString(),
    levels: [groundFloor],
    connections: [],
    mode: HOUSE_MODES._3D,
    activeLevelId: groundFloorId,
    settings: {
      gridSize: 0.5,
      snapTolerance: 0.15,
    },
    ui: {
      showOtherLevels: false,
      hideUpperLevels: false,
    },
  };
}

/**
 * Add a new level to the house
 */
export function addLevel(house, levelOptions = {}) {
  const floor = house.levels.length;
  const levelId = `floor_${floor}`;
  const level = createLevel(levelId, {
    name: floor === 0 ? 'Ground Floor' : `Floor ${floor}`,
    floor,
    ...levelOptions,
  });

  return {
    ...house,
    levels: [...house.levels, level],
    activeLevelId: levelId,
  };
}

/**
 * Remove a level from the house
 */
export function removeLevel(house, levelId) {
  if (house.levels.length <= 1) {
    // Keep at least one level
    return house;
  }

  const newLevels = house.levels.filter(l => l.id !== levelId);
  const newActiveId = house.activeLevelId === levelId 
    ? newLevels[0].id 
    : house.activeLevelId;

  return {
    ...house,
    levels: newLevels,
    activeLevelId: newActiveId,
  };
}

/**
 * Set active level
 */
export function setActiveLevel(house, levelId) {
  const level = house.levels.find(l => l.id === levelId);
  if (!level) return house;

  return {
    ...house,
    activeLevelId: levelId,
  };
}

/**
 * Add a room to a specific level
 */
export function addRoom(house, levelId, roomOptions = {}) {
  const levelIndex = house.levels.findIndex(l => l.id === levelId);
  if (levelIndex === -1) return house;

  const level = house.levels[levelIndex];
  const roomId = `room_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  
  const room = createRoom(roomId, {
    x: 0,
    z: 0,
    width: roomOptions.width || 5,
    depth: roomOptions.depth || 5,
    name: roomOptions.name || `Room ${level.rooms.length + 1}`,
    rotation: roomOptions.rotation || 0,
    walls: roomOptions.walls || ['interior', 'interior', 'interior', 'interior'],
    color: roomOptions.color || '#e0e0e0',
  });

  const newLevel = addRoomToLevel(level, room);

  return {
    ...house,
    levels: house.levels.map((l, i) => i === levelIndex ? newLevel : l),
  };
}

/**
 * Remove a room from a level
 */
export function removeRoom(house, levelId, roomId) {
  const levelIndex = house.levels.findIndex(l => l.id === levelId);
  if (levelIndex === -1) return house;

  const level = house.levels[levelIndex];
  if (level.rooms.length <= 1) {
    // Keep at least one room per level
    return house;
  }

  const newLevel = removeRoomFromLevel(level, roomId);

  return {
    ...house,
    levels: house.levels.map((l, i) => i === levelIndex ? newLevel : l),
  };
}

/**
 * Update a room's position, rotation, dimensions
 */
export function updateRoom(house, levelId, updatedRoom) {
  const levelIndex = house.levels.findIndex(l => l.id === levelId);
  if (levelIndex === -1) return house;

  const level = house.levels[levelIndex];
  const newLevel = updateRoomInLevel(level, updatedRoom);

  return {
    ...house,
    levels: house.levels.map((l, i) => i === levelIndex ? newLevel : l),
  };
}

/**
 * Move a room (for dragging operations)
 * Returns a "draft" state that can be committed or reverted
 */
export function beginMoveRoom(house, roomId) {
  // Store original position in room metadata for potential revert
  return house;
}

export function moveRoomDraft(house, roomId, draftPos) {
  // Create a draft version without committing
  return { ...house, _draft: { roomId, draftPos } };
}

export function commitMoveRoom(house) {
  // Commit the draft position
  if (!house._draft) return house;
  
  const { roomId, draftPos } = house._draft;
  const levelId = house.activeLevelId;
  
  // Actually update the room in the level
  return updateRoom(house, levelId, {
    id: roomId,
    x: draftPos.x,
    z: draftPos.z,
  });
}

/**
 * Set house mode (2D or 3D)
 */
export function setMode(house, mode) {
  return {
    ...house,
    mode,
  };
}

/**
 * Deep clone a house
 */
export function cloneHouse(house) {
  return {
    ...house,
    levels: house.levels.map(l => cloneLevel(l)),
    connections: house.connections.map(c => ({ ...c })),
    _draft: house._draft ? { ...house._draft } : null,
  };
}

/**
 * Migrate legacy data from old format to new House format
 */
export function migrateLegacyData(legacyData) {
  if (!legacyData) return createHouse();

  // Legacy format had a single "rooms" array
  // We need to put it into Level 1, Room 1
  
  const house = createHouse();
  
  // If legacy has rooms, migrate them to the first level
  if (legacyData.rooms && legacyData.rooms.length > 0) {
    const levelIndex = 0; // Ground Floor
    const level = house.levels[levelIndex];
    
    // Clear default room and add legacy rooms
    const legacyRooms = legacyData.rooms.map((room, index) => ({
      ...room,
      id: `room_${index + 1}`,
    }));
    
    const newLevel = {
      ...level,
      rooms: legacyRooms,
    };
    
    return {
      ...house,
      levels: [newLevel],
    };
  }
  
  return house;
}

/**
 * Get the active level from house
 */
export function getActiveLevel(house) {
  return house.levels.find(l => l.id === house.activeLevelId) || house.levels[0];
}

/**
 * Get all rooms in the house
 */
export function getAllRooms(house) {
  return house.levels.flatMap(level => level.rooms);
}

/**
 * Find a room by ID across all levels
 */
export function findRoomById(house, roomId) {
  for (const level of house.levels) {
    const room = level.rooms.find(r => r.id === roomId);
    if (room) return room;
  }
  return null;
}

/**
 * Get AABB of the entire house
 */
export function getHouseAABB(house) {
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  
  for (const level of house.levels) {
    const aabb = getLevelAABB(level);
    minX = Math.min(minX, aabb.minX);
    maxX = Math.max(maxX, aabb.maxX);
    minZ = Math.min(minZ, aabb.minZ);
    maxZ = Math.max(maxZ, aabb.maxZ);
  }
  
  return { minX, maxX, minZ, maxZ };
}

export default createHouse;