/**
 * SnapEngine (PURE)
 * No store access, no mutation side effects.
 */

export const SNAP_TOLERANCE = 0.15;
export const GRID_SIZE_DEFAULT = 0.5;

const EPS = 1e-6;

function normalizeRotation(rotation = 0) {
  const tau = Math.PI * 2;
  let r = rotation % tau;
  if (r < 0) r += tau;
  return r;
}

export function getRoomCorners(room) {
  const cx = room.x ?? 0;
  const cz = room.z ?? 0;
  const halfW = (room.width ?? 0) / 2;
  const halfD = (room.depth ?? 0) / 2;
  const r = normalizeRotation(room.rotation ?? 0);
  const c = Math.cos(r);
  const s = Math.sin(r);

  const local = [
    { x: -halfW, z: -halfD },
    { x: halfW, z: -halfD },
    { x: halfW, z: halfD },
    { x: -halfW, z: halfD },
  ];

  return local.map((p) => ({
    x: cx + p.x * c - p.z * s,
    z: cz + p.x * s + p.z * c,
  }));
}

export function getRoomAABB(room) {
  const corners = getRoomCorners(room);
  const xs = corners.map((p) => p.x);
  const zs = corners.map((p) => p.z);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

export function getRoomWalls(room) {
  const c = getRoomCorners(room);
  return [
    { id: 'N', start: c[0], end: c[1] },
    { id: 'E', start: c[1], end: c[2] },
    { id: 'S', start: c[2], end: c[3] },
    { id: 'W', start: c[3], end: c[0] },
  ];
}

export function doRoomsOverlap(roomA, roomB) {
  const a = getRoomAABB(roomA);
  const b = getRoomAABB(roomB);

  const separated =
    a.maxX <= b.minX + EPS ||
    a.minX >= b.maxX - EPS ||
    a.maxZ <= b.minZ + EPS ||
    a.minZ >= b.maxZ - EPS;

  return !separated;
}

function findOverlaps(room, others) {
  return others.filter((r) => doRoomsOverlap(room, r)).map((r) => r.id);
}

function applyGrid(pos, settings) {
  if (!settings?.enableGridSnap) return pos;
  const grid = Number.isFinite(settings.gridSize) ? settings.gridSize : GRID_SIZE_DEFAULT;
  return {
    x: Math.round(pos.x / grid) * grid,
    z: Math.round(pos.z / grid) * grid,
  };
}

function intervalOverlap(minA, maxA, minB, maxB) {
  return Math.max(0, Math.min(maxA, maxB) - Math.max(minA, minB));
}

function edgeCandidates(movingRoom, otherRoom, tolerance) {
  const m = getRoomAABB(movingRoom);
  const o = getRoomAABB(otherRoom);
  const candidates = [];

  const xCases = [
    { delta: o.maxX - m.minX, wallA: 'W', wallB: 'E' },
    { delta: o.minX - m.maxX, wallA: 'E', wallB: 'W' },
  ];

  xCases.forEach((c) => {
    if (Math.abs(c.delta) <= tolerance) {
      const moved = { ...m, minX: m.minX + c.delta, maxX: m.maxX + c.delta };
      const overlapLen = intervalOverlap(moved.minZ, moved.maxZ, o.minZ, o.maxZ);
      if (overlapLen > EPS) {
        candidates.push({
          kind: 'edge',
          score: Math.abs(c.delta),
          position: { x: movingRoom.x + c.delta, z: movingRoom.z },
          wallA: c.wallA,
          wallB: c.wallB,
          offsetAlongWall: Math.max(moved.minZ, o.minZ) + overlapLen / 2,
        });
      }
    }
  });

  const zCases = [
    { delta: o.maxZ - m.minZ, wallA: 'N', wallB: 'S' },
    { delta: o.minZ - m.maxZ, wallA: 'S', wallB: 'N' },
  ];

  zCases.forEach((c) => {
    if (Math.abs(c.delta) <= tolerance) {
      const moved = { ...m, minZ: m.minZ + c.delta, maxZ: m.maxZ + c.delta };
      const overlapLen = intervalOverlap(moved.minX, moved.maxX, o.minX, o.maxX);
      if (overlapLen > EPS) {
        candidates.push({
          kind: 'edge',
          score: Math.abs(c.delta),
          position: { x: movingRoom.x, z: movingRoom.z + c.delta },
          wallA: c.wallA,
          wallB: c.wallB,
          offsetAlongWall: Math.max(moved.minX, o.minX) + overlapLen / 2,
        });
      }
    }
  });

  return candidates;
}

function cornerCandidates(movingRoom, otherRoom, tolerance) {
  const candidates = [];
  const movingCorners = getRoomCorners(movingRoom);
  const otherCorners = getRoomCorners(otherRoom);

  const cornerOffsets = movingCorners.map((c) => ({
    dx: c.x - movingRoom.x,
    dz: c.z - movingRoom.z,
  }));

  cornerOffsets.forEach((offset) => {
    otherCorners.forEach((target) => {
      const px = target.x - offset.dx;
      const pz = target.z - offset.dz;
      const dist = Math.hypot(px - movingRoom.x, pz - movingRoom.z);
      if (dist <= tolerance) {
        candidates.push({
          kind: 'corner',
          score: dist,
          position: { x: px, z: pz },
        });
      }
    });
  });

  return candidates;
}

export function snap(movingRoom, otherRooms, settings = {}) {
  const tolerance = Number.isFinite(settings.tolerance) ? settings.tolerance : SNAP_TOLERANCE;
  const canEdge = settings.snapToEdges !== false;
  const canCorner = settings.snapToCorners !== false;

  const basePos = applyGrid({ x: movingRoom.x, z: movingRoom.z }, settings);
  let workingRoom = { ...movingRoom, ...basePos };

  let best = {
    position: basePos,
    snapped: basePos.x !== movingRoom.x || basePos.z !== movingRoom.z,
    snapType: null,
    snappedToRoomId: null,
    connectionCandidate: null,
    isOverlapping: false,
    overlappingRoomIds: [],
  };

  let bestScore = Infinity;

  otherRooms.forEach((other) => {
    const candidates = [
      ...(canEdge ? edgeCandidates(workingRoom, other, tolerance) : []),
      ...(canCorner ? cornerCandidates(workingRoom, other, tolerance) : []),
    ];

    candidates.forEach((candidate) => {
      if (candidate.score >= bestScore) return;

      const probe = { ...workingRoom, x: candidate.position.x, z: candidate.position.z };
      const overlapIds = findOverlaps(probe, otherRooms.filter((r) => r.id !== movingRoom.id));
      if (overlapIds.length > 0) return;

      bestScore = candidate.score;
      best = {
        position: candidate.position,
        snapped: true,
        snapType: candidate.kind,
        snappedToRoomId: other.id,
        connectionCandidate:
          candidate.kind === 'edge'
            ? {
                roomAId: movingRoom.id,
                roomBId: other.id,
                wallA: candidate.wallA,
                wallB: candidate.wallB,
                offsetAlongWall: candidate.offsetAlongWall,
              }
            : null,
        isOverlapping: false,
        overlappingRoomIds: [],
      };
    });
  });

  const finalRoom = { ...movingRoom, x: best.position.x, z: best.position.z };
  const overlapIds = findOverlaps(finalRoom, otherRooms.filter((r) => r.id !== movingRoom.id));

  if (overlapIds.length > 0) {
    return {
      ...best,
      isOverlapping: true,
      overlappingRoomIds: overlapIds,
      snapped: false,
      snapType: null,
      snappedToRoomId: null,
      connectionCandidate: null,
    };
  }

  return best;
}

export function snapRoomToPosition(movingRoom, otherRooms, settings = {}) {
  return snap(movingRoom, otherRooms, settings);
}

export function rotateRoom(room, angle = Math.PI / 2) {
  return {
    ...room,
    rotation: normalizeRotation((room.rotation ?? 0) + angle),
  };
}

export default {
  snap,
  snapRoomToPosition,
  getRoomWalls,
  getRoomAABB,
  doRoomsOverlap,
  rotateRoom,
  getRoomCorners,
  SNAP_TOLERANCE,
};
