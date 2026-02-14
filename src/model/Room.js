/**
 * Room Model
 * 
 * Represents a single room within a level.
 * Room is defined by position (x, z) and dimensions (width, depth).
 * Rotation is handled as a quaternion (0, 90, 180, 270 degrees around Y axis).
 */

// Wall types for a room (ordered: North, East, South, West)
export const WALL_TYPES = {
  NONE: 'none',        // No wall (can connect to another room)
  EXTERIOR: 'exterior', // Exterior wall (cannot connect)
  INTERIOR: 'interior', // Interior wall (can connect)
};

// Room rotation values in degrees
export const ROOM_ROTATIONS = {
  ROT_0: 0,
  ROT_90: 90,
  ROT_180: 180,
  ROT_270: 270,
};

/**
 * Create a new Room instance
 */
export function createRoom(id, { 
  x = 0, 
  z = 0, 
  width = 5, 
  depth = 5, 
  length = depth,
  height = 2.5,
  name = 'Room',
  rotation = ROOM_ROTATIONS.ROT_0,
  rotationY = rotation,
  wallThickness = 0.1,
  walls = [WALL_TYPES.NONE, WALL_TYPES.NONE, WALL_TYPES.NONE, WALL_TYPES.NONE],
  color = '#e0e0e0',
} = {}) {
  return {
    id,
    name,
    x,          // Center X position (meters)
    z,          // Center Z position (meters)
    position: { x, z },
    width,      // Width in X direction (meters)
    depth,      // Depth in Z direction (meters)
    length,
    height,
    rotation,   // Rotation in degrees (0, 90, 180, 270)
    rotationY,
    wallThickness,
    walls,      // Wall types [N, E, S, W]
    color,      // Visual color
    furniture: [], // Furniture instances in this room
  };
}

/**
 * Get room corners based on position, dimensions, and rotation
 * Returns array of {x, z} coordinates for each corner
 */
export function getRoomCorners(room) {
  const halfWidth = room.width / 2;
  const halfDepth = room.depth / 2;
  
  // Unrotated corners (before rotation around center)
  const corners = [
    { x: -halfWidth, z: -halfDepth }, // Top-left (in local space)
    { x: halfWidth, z: -halfDepth },  // Top-right
    { x: halfWidth, z: halfDepth },   // Bottom-right
    { x: -halfWidth, z: halfDepth },  // Bottom-left
  ];
  
  // Apply rotation if needed
  if (room.rotation === ROOM_ROTATIONS.ROT_90) {
    return corners.map(c => ({ x: c.z, z: -c.x }));
  } else if (room.rotation === ROOM_ROTATIONS.ROT_180) {
    return corners.map(c => ({ x: -c.x, z: -c.z }));
  } else if (room.rotation === ROOM_ROTATIONS.ROT_270) {
    return corners.map(c => ({ x: -c.z, z: c.x }));
  }
  
  // ROT_0 or any other value - return as-is
  return corners;
}

/**
 * Get room walls as lines (for connection detection)
 * Each wall has: start, end, normal vector, wallType
 */
export function getRoomWalls(room) {
  const corners = getRoomCorners(room);
  // Offset corners by room position
  const worldCorners = corners.map(c => ({
    x: room.x + c.x,
    z: room.z + c.z
  }));
  
  // Walls: N (top edge), E (right edge), S (bottom edge), W (left edge)
  const walls = [
    { 
      id: 'N',
      start: { ...worldCorners[0] }, 
      end: { ...worldCorners[1] },
      type: room.walls[0] || WALL_TYPES.NONE,
      normal: { x: 0, z: -1 }, // Points up (negative Z)
    },
    { 
      id: 'E',
      start: { ...worldCorners[1] }, 
      end: { ...worldCorners[2] },
      type: room.walls[1] || WALL_TYPES.NONE,
      normal: { x: 1, z: 0 }, // Points right
    },
    { 
      id: 'S',
      start: { ...worldCorners[2] }, 
      end: { ...worldCorners[3] },
      type: room.walls[2] || WALL_TYPES.NONE,
      normal: { x: 0, z: 1 }, // Points down
    },
    { 
      id: 'W',
      start: { ...worldCorners[3] }, 
      end: { ...worldCorners[0] },
      type: room.walls[3] || WALL_TYPES.NONE,
      normal: { x: -1, z: 0 }, // Points left
    },
  ];
  
  return walls;
}

/**
 * Get the effective dimensions (accounting for rotation)
 */
export function getRoomDimensions(room) {
  if (room.rotation === ROOM_ROTATIONS.ROT_90 || room.rotation === ROOM_ROTATIONS.ROT_270) {
    return {
      width: room.depth,
      depth: room.width,
    };
  }
  return {
    width: room.width,
    depth: room.depth,
  };
}

/**
 * Check if a point is inside a room
 */
export function isPointInRoom(point, room) {
  const { x: px, z: pz } = point;
  const dims = getRoomDimensions(room);
  const halfW = dims.width / 2;
  const halfD = dims.depth / 2;
  
  // Transform point to room's local space
  const dx = px - room.x;
  const dz = pz - room.z;
  
  // Rotate point opposite to room rotation
  let localX = dx;
  let localZ = dz;
  
  if (room.rotation === ROOM_ROTATIONS.ROT_90) {
    localX = dx * 0 + dz * 1;  // x = z
    localZ = dx * -1 + dz * 0; // z = -x
  } else if (room.rotation === ROOM_ROTATIONS.ROT_180) {
    localX = -dx;
    localZ = -dz;
  } else if (room.rotation === ROOM_ROTATIONS.ROT_270) {
    localX = dx * 0 - dz * 1;  // x = -z
    localZ = dx * 1 + dz * 0;  // z = x
  }
  
  // Check bounds
  return (
    localX >= -halfW && localX <= halfW &&
    localZ >= -halfD && localZ <= halfD
  );
}

/**
 * Get AABB (Axis-Aligned Bounding Box) for a room
 */
export function getRoomAABB(room) {
  const corners = getRoomCorners(room);
  const worldCorners = corners.map(c => ({
    x: room.x + c.x,
    z: room.z + c.z
  }));
  
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  
  for (const c of worldCorners) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minZ = Math.min(minZ, c.z);
    maxZ = Math.max(maxZ, c.z);
  }
  
  return { minX, maxX, minZ, maxZ };
}

/**
 * Deep clone a room
 */
export function cloneRoom(room) {
  return {
    ...room,
    walls: [...room.walls],
    furniture: room.furniture ? [...room.furniture] : [],
  };
}

export default createRoom;