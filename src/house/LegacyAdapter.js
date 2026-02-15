import { getFeatureFlags } from '../featureFlags';
import { useHouseStore } from '../store/HouseStore';

export function getActiveRoomLegacyShape(legacyRoom) {
  const flags = getFeatureFlags();
  if (!flags.enableHouseDesigner && !flags.enableHouseStore) {
    return legacyRoom;
  }

  const state = useHouseStore.getState();
  const level = state.levels.find((l) => l.id === state.activeLevelId) || state.levels[0];
  const room = (level?.rooms || [])[0];
  if (!room) return legacyRoom;

  return {
    ...legacyRoom,
    id: room.id,
    width: room.width,
    depth: room.depth,
    height: room.height || level?.height || legacyRoom?.height,
    x: room.x,
    z: room.z,
    rotation: room.rotation || 0,
  };
}

export function mapLegacyFurnitureToRoom(furniture = [], roomId) {
  return (furniture || []).map((item) => ({
    ...item,
    roomId: item.roomId || roomId,
  }));
}

export default {
  getActiveRoomLegacyShape,
  mapLegacyFurnitureToRoom,
};