/**
 * Level Model
 * 
 * Represents a floor/level in a house.
 * Contains rooms and connections between them.
 */

import { getRoomWalls, getRoomAABB, cloneRoom } from './Room.js';

/**
 * Create a new Level instance
 */
export function createLevel(id, { 
  name = 'Ground Floor', 
  floor = 0,
  elevationY = floor * 2.8,
  rooms = [],
  stairs = [],
  height = 2.5,
  color = '#ffffff',
} = {}) {
  return {
    id,
    name,
    floor,          // Floor number (0 = ground, 1 = first floor, etc.)
    elevationY,
    rooms,          // Array of Room objects
    stairs,
    height,         // Ceiling height in meters
    color,          // Visual color for this level
  };
}

/**
 * Add a room to a level
 */
export function addRoomToLevel(level, room) {
  return {
    ...level,
    rooms: [...level.rooms, room],
  };
}

/**
 * Remove a room from a level by ID
 */
export function removeRoomFromLevel(level, roomId) {
  return {
    ...level,
    rooms: level.rooms.filter(r => r.id !== roomId),
  };
}

/**
 * Update a room in a level
 */
export function updateRoomInLevel(level, updatedRoom) {
  return {
    ...level,
    rooms: level.rooms.map(r => r.id === updatedRoom.id ? updatedRoom : r),
  };
}

/**
 * Get rooms connected to a specific room
 * Two rooms are connected if they share an adjacent wall
 */
export function getConnectedRooms(level, roomId) {
  const room = level.rooms.find(r => r.id === roomId);
  if (!room) return [];
  
  const connected = [];
  for (const other of level.rooms) {
    if (other.id === roomId) continue;
    if (areRoomsConnected(room, other)) {
      connected.push(other);
    }
  }
  return connected;
}

/**
 * Check if two rooms are connected (share a wall segment)
 */
export function areRoomsConnected(roomA, roomB) {
  const wallsA = getRoomWalls(roomA);
  const wallsB = getRoomWalls(roomB);
  
  for (const wallA of wallsA) {
    for (const wallB of wallsB) {
      // Check if walls are adjacent (overlap)
      if (areWallsAdjacent(wallA, wallB)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Check if two wall segments are adjacent (overlap)
 */
function areWallsAdjacent(wallA, wallB) {
  // Simple check: see if wall endpoints are close to each other
  const tolerance = 0.05; // 5cm tolerance
  
  const aStart = wallA.start;
  const aEnd = wallA.end;
  const bStart = wallB.start;
  const bEnd = wallB.end;
  
  // Check if any endpoint of wallA is near any endpoint of wallB
  // AND the walls are in opposite directions (facing each other)
  
  const aDir = { x: aEnd.x - aStart.x, z: aEnd.z - aStart.z };
  const bDir = { x: bEnd.x - bStart.x, z: bEnd.z - bStart.z };
  
  // Check if walls are parallel and facing opposite directions
  const sameDir = Math.abs(aDir.x * bDir.x + aDir.z * bDir.z) > 0.9;
  const oppositeDir = Math.abs(aDir.x * bDir.x + aDir.z * bDir.z) < -0.9;
  
  if (!sameDir && !oppositeDir) return false;
  
  // Check if walls overlap
  const aLength = Math.sqrt(aDir.x * aDir.x + aDir.z * aDir.z);
  const bLength = Math.sqrt(bDir.x * bDir.x + bDir.z * bDir.z);
  
  // Find the overlapping segment
  const overlapStart = {
    x: Math.max(aStart.x, bStart.x),
    z: Math.max(aStart.z, bStart.z),
  };
  const overlapEnd = {
    x: Math.min(aEnd.x, bEnd.x),
    z: Math.min(aEnd.z, bEnd.z),
  };
  
  const overlapLength = Math.sqrt(
    (overlapEnd.x - overlapStart.x) ** 2 +
    (overlapEnd.z - overlapStart.z) ** 2
  );
  
  // Consider connected if overlap is significant (at least 10% of shorter wall)
  const minLen = Math.min(aLength, bLength);
  return overlapLength >= minLen * 0.1 && overlapLength >= tolerance;
}

/**
 * Get the AABB of the entire level (bounding all rooms)
 */
export function getLevelAABB(level) {
  if (level.rooms.length === 0) {
    return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  }
  
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  
  for (const room of level.rooms) {
    const aabb = getRoomAABB(room);
    minX = Math.min(minX, aabb.minX);
    maxX = Math.max(maxX, aabb.maxX);
    minZ = Math.min(minZ, aabb.minZ);
    maxZ = Math.max(maxZ, aabb.maxZ);
  }
  
  return { minX, maxX, minZ, maxZ };
}

/**
 * Deep clone a level
 */
export function cloneLevel(level) {
  return {
    ...level,
    rooms: level.rooms.map(r => cloneRoom(r)),
  };
}

export default createLevel;