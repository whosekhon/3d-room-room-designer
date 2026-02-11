/**
 * Connection Model
 * 
 * Represents a connection between two rooms.
 * A connection can be a door, archway, or simply an open space.
 */

import { getRoomWalls } from './Room';

// Connection types
export const CONNECTION_TYPES = {
  NONE: 'none',          // No connection
  DOOR: 'door',          // Door opening
  ARCHWAY: 'archway',    // Archway opening
  OPENING: 'opening',    // Open space
};

/**
 * Create a new Connection instance
 */
export function createConnection(id, { 
  roomIdA, 
  roomIdB, 
  wallIdA, 
  wallIdB,
  type = CONNECTION_TYPES.OPENING,
  x = 0,  // Position along the wall (0 to wall length)
  width = 0.9,  // Door width
  height = 2.1, // Door height
  rotation = 0, // Door rotation
} = {}) {
  return {
    id,
    roomIdA,
    roomIdB,
    wallIdA,      // Wall ID on room A (N, E, S, W)
    wallIdB,      // Wall ID on room B (N, E, S, W)
    type,
    x,            // Position along wall where connection is made
    width,
    height,
    rotation,
  };
}

/**
 * Create a door connection between two rooms
 */
export function createDoorConnection(roomIdA, roomIdB, wallIdA, wallIdB, x = 0, options = {}) {
  return createConnection(
    `conn_${roomIdA}_${roomIdB}_${Date.now()}`,
    {
      roomIdA,
      roomIdB,
      wallIdA,
      wallIdB,
      type: CONNECTION_TYPES.DOOR,
      x,
      width: options.width || 0.9,
      height: options.height || 2.1,
    }
  );
}

/**
 * Create an opening connection between two rooms
 */
export function createOpeningConnection(roomIdA, roomIdB, wallIdA, wallIdB, x = 0) {
  return createConnection(
    `conn_${roomIdA}_${roomIdB}_${Date.now()}`,
    {
      roomIdA,
      roomIdB,
      wallIdA,
      wallIdB,
      type: CONNECTION_TYPES.OPENING,
      x,
    }
  );
}

/**
 * Create an archway connection between two rooms
 */
export function createArchwayConnection(roomIdA, roomIdB, wallIdA, wallIdB, x = 0) {
  return createConnection(
    `conn_${roomIdA}_${roomIdB}_${Date.now()}`,
    {
      roomIdA,
      roomIdB,
      wallIdA,
      wallIdB,
      type: CONNECTION_TYPES.ARCHWAY,
      x,
    }
  );
}

/**
 * Get the center point of a connection
 */
export function getConnectionCenter(connection, roomA, roomB) {
  const wallA = getRoomWalls(roomA).find(w => w.id === connection.wallIdA);
  const wallB = getRoomWalls(roomB).find(w => w.id === connection.wallIdB);
  
  if (!wallA || !wallB) return null;
  
  // Calculate position along the wall
  const wallDir = {
    x: wallA.end.x - wallA.start.x,
    z: wallA.end.z - wallA.start.z,
  };
  const wallLength = Math.sqrt(wallDir.x ** 2 + wallDir.z ** 2);
  
  if (wallLength === 0) return null;
  
  // Normalize direction
  const dir = {
    x: wallDir.x / wallLength,
    z: wallDir.z / wallLength,
  };
  
  return {
    x: wallA.start.x + dir.x * connection.x,
    z: wallA.start.z + dir.z * connection.x,
    y: connection.height / 2, // Height from floor
  };
}

/**
 * Check if a connection is valid (rooms are adjacent at connection point)
 */
export function isConnectionValid(connection, roomA, roomB) {
  if (roomA.id !== connection.roomIdA || roomB.id !== connection.roomIdB) {
    return false;
  }
  
  const wallA = getRoomWalls(roomA).find(w => w.id === connection.wallIdA);
  const wallB = getRoomWalls(roomB).find(w => w.id === connection.wallIdB);
  
  if (!wallA || !wallB) return false;
  
  // Check if walls are facing each other
  const dotProduct = wallA.normal.x * wallB.normal.x + wallA.normal.z * wallB.normal.z;
  const isOpposite = dotProduct < -0.9;
  
  if (!isOpposite) return false;
  
  // Check if connection position is on both walls
  const wallALength = Math.sqrt(
    (wallA.end.x - wallA.start.x) ** 2 +
    (wallA.end.z - wallA.start.z) ** 2
  );
  const wallBLength = Math.sqrt(
    (wallB.end.x - wallB.start.x) ** 2 +
    (wallB.end.z - wallB.start.z) ** 2
  );
  
  return (
    connection.x >= 0 &&
    connection.x <= wallALength &&
    connection.x >= 0 &&
    connection.x <= wallBLength
  );
}

export default createConnection;