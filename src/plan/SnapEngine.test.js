import {
  SNAP_TOLERANCE,
  getRoomAABB,
  doRoomsOverlap,
  rotateRoom,
  snapRoomToPosition,
} from './SnapEngine';

describe('SnapEngine (pure)', () => {
  test('SNAP_TOLERANCE is 0.15m', () => {
    expect(SNAP_TOLERANCE).toBe(0.15);
  });

  test('AABB handles 90deg rotation', () => {
    const room = { id: 'r1', x: 0, z: 0, width: 4, depth: 6, rotation: Math.PI / 2 };
    const aabb = getRoomAABB(room);
    expect(aabb.minX).toBeCloseTo(-3);
    expect(aabb.maxX).toBeCloseTo(3);
    expect(aabb.minZ).toBeCloseTo(-2);
    expect(aabb.maxZ).toBeCloseTo(2);
  });

  test('touching edges are not overlap', () => {
    const a = { id: 'a', x: 0, z: 0, width: 4, depth: 4, rotation: 0 };
    const b = { id: 'b', x: 4, z: 0, width: 4, depth: 4, rotation: 0 };
    expect(doRoomsOverlap(a, b)).toBe(false);
  });

  test('overlap detection works', () => {
    const a = { id: 'a', x: 0, z: 0, width: 4, depth: 4, rotation: 0 };
    const b = { id: 'b', x: 1, z: 1, width: 4, depth: 4, rotation: 0 };
    expect(doRoomsOverlap(a, b)).toBe(true);
  });

  test('rotation accumulates and normalizes', () => {
    const room = { id: 'a', x: 0, z: 0, width: 4, depth: 4, rotation: Math.PI * 1.5 };
    const next = rotateRoom(room, Math.PI / 2);
    expect(next.rotation).toBeCloseTo(0);
  });

  test('edge snap aligns flush and gives connection candidate', () => {
    const fixed = { id: 'fixed', x: 0, z: 0, width: 4, depth: 4, rotation: 0 };
    const moving = { id: 'moving', x: 2.92, z: 0, width: 2, depth: 2, rotation: 0 };

    const result = snapRoomToPosition(moving, [fixed], {
      snapToEdges: true,
      snapToCorners: false,
    });

    expect(result.snapped).toBe(true);
    expect(result.snapType).toBe('edge');
    expect(result.position.x).toBeCloseTo(3); // fixed.maxX(2) + movingHalf(1)
    expect(result.connectionCandidate).not.toBeNull();
    expect(result.connectionCandidate.roomAId).toBe('moving');
    expect(result.connectionCandidate.roomBId).toBe('fixed');
  });

  test('corner snap works', () => {
    const fixed = { id: 'fixed', x: 0, z: 0, width: 4, depth: 4, rotation: 0 };
    const moving = { id: 'moving', x: 2.92, z: 2.92, width: 2, depth: 2, rotation: 0 };

    const result = snapRoomToPosition(moving, [fixed], {
      snapToEdges: false,
      snapToCorners: true,
    });

    expect(result.snapped).toBe(true);
    expect(result.snapType).toBe('corner');
  });

  test('overlap blocks snap and reports overlapping room ids', () => {
    const fixed = { id: 'fixed', x: 0, z: 0, width: 4, depth: 4, rotation: 0 };
    const moving = { id: 'moving', x: 0.5, z: 0.5, width: 4, depth: 4, rotation: 0 };

    const result = snapRoomToPosition(moving, [fixed]);

    expect(result.isOverlapping).toBe(true);
    expect(result.snapped).toBe(false);
    expect(result.overlappingRoomIds).toContain('fixed');
  });

  test('grid snapping optional', () => {
    const moving = { id: 'moving', x: 1.74, z: 2.24, width: 2, depth: 2, rotation: 0 };
    const result = snapRoomToPosition(moving, [], {
      enableGridSnap: true,
      gridSize: 0.5,
      snapToEdges: false,
      snapToCorners: false,
    });

    expect(result.position.x).toBeCloseTo(1.5);
    expect(result.position.z).toBeCloseTo(2.0);
  });
});
