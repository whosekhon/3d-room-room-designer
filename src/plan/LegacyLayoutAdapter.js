import { useMemo } from 'react';
import { getFeatureFlags } from '../featureFlags';
import { useHouseStore } from '../store/HouseStore';

const LEGACY_ROOMS_KEY = 'roomDesigner.rooms';
const LEGACY_DESIGN_KEY = 'roomDesign';

function getDefaultLegacyRoom() {
  return {
    id: 'room-1',
    name: 'Room 1',
    x: 0,
    z: 0,
    width: 8,
    depth: 8,
    rotation: 0,
    color: '#e0e0e0',
  };
}

function readLegacyRoomsFromStorage() {
  try {
    const roomsRaw = localStorage.getItem(LEGACY_ROOMS_KEY);
    if (roomsRaw) {
      const parsed = JSON.parse(roomsRaw);
      if (Array.isArray(parsed)) return parsed;
      if (Array.isArray(parsed?.rooms)) return parsed.rooms;
    }

    const designRaw = localStorage.getItem(LEGACY_DESIGN_KEY);
    if (designRaw) {
      const parsed = JSON.parse(designRaw);
      if (parsed?.dimensions) {
        return [
          {
            ...getDefaultLegacyRoom(),
            width: Number.isFinite(parsed.dimensions.width) ? parsed.dimensions.width : 8,
            depth: Number.isFinite(parsed.dimensions.depth) ? parsed.dimensions.depth : 8,
          },
        ];
      }
    }
  } catch (error) {
    console.warn('LegacyLayoutAdapter: failed to read legacy data', error);
  }

  return [getDefaultLegacyRoom()];
}

function mapHouseRoomToLegacyShape(room) {
  return {
    id: room.id,
    name: room.name || 'Room',
    x: Number.isFinite(room.x) ? room.x : 0,
    z: Number.isFinite(room.z) ? room.z : 0,
    width: Number.isFinite(room.width) ? room.width : 5,
    depth: Number.isFinite(room.depth) ? room.depth : 5,
    rotation: Number.isFinite(room.rotation) ? room.rotation : 0,
    color: room.color || '#e0e0e0',
  };
}

export function getRooms() {
  const flags = getFeatureFlags();
  if (!flags.enableHouseStore) {
    return readLegacyRoomsFromStorage();
  }

  const { levels, activeLevelId } = useHouseStore.getState();
  const activeLevel = levels.find((level) => level.id === activeLevelId) || levels[0];
  const rooms = activeLevel?.rooms || [];
  return rooms.map(mapHouseRoomToLegacyShape);
}

export function useLegacyLayoutRooms() {
  const flags = getFeatureFlags();
  const levels = useHouseStore((state) => state.levels);
  const activeLevelId = useHouseStore((state) => state.activeLevelId);

  return useMemo(() => {
    if (!flags.enableHouseStore) {
      return readLegacyRoomsFromStorage();
    }

    const activeLevel = levels.find((level) => level.id === activeLevelId) || levels[0];
    const rooms = activeLevel?.rooms || [];
    return rooms.map(mapHouseRoomToLegacyShape);
  }, [flags.enableHouseStore, levels, activeLevelId]);
}

export default {
  getRooms,
  useLegacyLayoutRooms,
};
