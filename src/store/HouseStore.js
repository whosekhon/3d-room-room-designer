/**
 * HouseStore - additive v3 store
 * New key only: roomDesigner.house.v3
 */

import { create } from 'zustand';
import { createHouse, HOUSE_MODES } from '../model/House';
import { isSafeMode } from '../featureFlags';

const STORAGE_KEY = 'roomDesigner.house.v3';
const LEGACY_ROOM_KEY = 'roomDesigner.rooms';
const LEGACY_DESIGN_KEY = 'roomDesign';

const nowId = (prefix) => `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

function persistState(state) {
  try {
    const { movingDraft, ...persistable } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
  } catch (error) {
    console.warn('Failed to persist HouseStore:', error);
  }
}

function createDefaultState() {
  return {
    ...createHouse(),
    movingDraft: null,
  };
}

function withSafeHouseDefaults(state) {
  const base = createDefaultState();
  const levels = Array.isArray(state.levels) && state.levels.length > 0
    ? state.levels
    : base.levels;

  const normalizedLevels = levels.map((level, idx) => ({
    ...level,
    elevationY: Number.isFinite(level.elevationY) ? level.elevationY : ((Number.isFinite(level.floor) ? level.floor : idx) * 2.8),
    stairs: Array.isArray(level.stairs) ? level.stairs : [],
    rooms: Array.isArray(level.rooms) && level.rooms.length > 0
      ? level.rooms.map((room) => ({
          ...room,
          materials: room.materials || { floor: 'oak', wall: 'white' },
        }))
      : [{
          id: `room_${idx + 1}`,
          name: `Room ${idx + 1}`,
          x: 0,
          z: 0,
          width: 8,
          depth: 8,
          rotation: 0,
          color: '#e0e0e0',
          walls: ['interior', 'interior', 'interior', 'interior'],
          furniture: [],
          materials: { floor: 'oak', wall: 'white' },
        }],
  }));

  return {
    ...state,
    levels: normalizedLevels,
    activeLevelId: state.activeLevelId || normalizedLevels[0].id,
    settings: {
      ...base.settings,
      ...(state.settings || {}),
    },
    ui: {
      ...base.ui,
      ...(state.ui || {}),
    },
  };
}

function normalizeLegacyRooms(raw) {
  if (!raw) return [];

  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.rooms)) return raw.rooms;
  return [];
}

function mapLegacyRoomToHouseRoom(room, index) {
  return {
    id: room.id || `room_${index + 1}`,
    name: room.name || `Room ${index + 1}`,
    x: Number.isFinite(room.x) ? room.x : 0,
    z: Number.isFinite(room.z) ? room.z : 0,
    width: Number.isFinite(room.width) ? room.width : 5,
    depth: Number.isFinite(room.depth) ? room.depth : 5,
    rotation: Number.isFinite(room.rotation) ? room.rotation : 0,
    walls: Array.isArray(room.walls) ? room.walls : ['interior', 'interior', 'interior', 'interior'],
    color: room.color || '#e0e0e0',
    furniture: Array.isArray(room.furniture) ? room.furniture : [],
    materials: room.materials || { floor: 'oak', wall: 'white' },
  };
}

function migrateFromLegacyIfNeeded() {
  const base = createDefaultState();

  try {
    const legacyRoomsRaw = localStorage.getItem(LEGACY_ROOM_KEY);
    if (legacyRoomsRaw) {
      const legacyRooms = normalizeLegacyRooms(JSON.parse(legacyRoomsRaw));
      if (legacyRooms.length > 0) {
        return {
          ...base,
          levels: base.levels.map((level, idx) => (
            idx !== 0
              ? level
              : {
                  ...level,
                  rooms: legacyRooms.map(mapLegacyRoomToHouseRoom),
                }
          )),
        };
      }
    }

    // Fallback legacy format: roomDesign contains dimensions + furniture
    const legacyDesignRaw = localStorage.getItem(LEGACY_DESIGN_KEY);
    if (legacyDesignRaw) {
      const legacyDesign = JSON.parse(legacyDesignRaw);
      const width = Number.isFinite(legacyDesign?.dimensions?.width) ? legacyDesign.dimensions.width : 8;
      const depth = Number.isFinite(legacyDesign?.dimensions?.depth) ? legacyDesign.dimensions.depth : 8;

      return {
        ...base,
        levels: base.levels.map((level, idx) => (
          idx !== 0
            ? level
            : {
                ...level,
                rooms: [
                  {
                    ...level.rooms[0],
                    id: 'room_1',
                    name: 'Room 1',
                    width,
                    depth,
                  },
                ],
              }
        )),
      };
    }
  } catch (error) {
    console.warn('Failed to migrate legacy data:', error);
  }

  return base;
}

function loadInitialState() {
  if (isSafeMode()) {
    return createDefaultState();
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...withSafeHouseDefaults({
          ...createDefaultState(),
          ...parsed,
        }),
        movingDraft: null,
      };
    }
  } catch (error) {
    console.warn('Failed to load HouseStore state:', error);
  }

  return createDefaultState();
}

const updateLevelRooms = (state, levelId, roomUpdater) => {
  const resolvedLevelId = levelId || state.activeLevelId;

  return {
    ...state,
    levels: state.levels.map((level) => {
      if (level.id !== resolvedLevelId) return level;
      return {
        ...level,
        rooms: roomUpdater(level.rooms),
      };
    }),
  };
};

export const useHouseStore = create((set, get) => ({
  ...loadInitialState(),

  addLevel: (levelOptions = {}) => {
    const levelId = levelOptions.id || nowId('floor');
    set((state) => {
      const next = {
        ...state,
        levels: [
          ...state.levels,
          {
            id: levelId,
            name: levelOptions.name || `Floor ${state.levels.length}`,
            floor: Number.isFinite(levelOptions.floor) ? levelOptions.floor : state.levels.length,
            elevationY: Number.isFinite(levelOptions.elevationY) ? levelOptions.elevationY : state.levels.length * 2.8,
            height: Number.isFinite(levelOptions.height) ? levelOptions.height : 2.5,
            color: levelOptions.color || '#ffffff',
            rooms: [],
            stairs: [],
          },
        ],
        activeLevelId: levelId,
      };
      persistState(next);
      return next;
    });
    return levelId;
  },

  removeLevel: (levelId) => {
    set((state) => {
      if (state.levels.length <= 1) return state;
      const levels = state.levels.filter((level) => level.id !== levelId);
      const next = {
        ...state,
        levels,
        activeLevelId: state.activeLevelId === levelId ? levels[0]?.id : state.activeLevelId,
      };
      persistState(next);
      return next;
    });
  },

  setActiveLevel: (levelId) => {
    set((state) => {
      if (!state.levels.some((level) => level.id === levelId)) return state;
      const next = { ...state, activeLevelId: levelId };
      persistState(next);
      return next;
    });
  },

  renameLevel: (levelId, name) => {
    if (!levelId || !name?.trim()) return;
    set((state) => {
      const next = {
        ...state,
        levels: state.levels.map((level) => (
          level.id === levelId ? { ...level, name: name.trim() } : level
        )),
      };
      persistState(next);
      return next;
    });
  },

  addRoom: (levelId, roomData = {}) => {
    const roomId = roomData.id || nowId('room');
    set((state) => {
      const next = updateLevelRooms(state, levelId, (rooms) => ([
        ...rooms,
        {
          id: roomId,
          name: roomData.name || `Room ${rooms.length + 1}`,
          x: Number.isFinite(roomData.x) ? roomData.x : 0,
          z: Number.isFinite(roomData.z) ? roomData.z : 0,
          position: {
            x: Number.isFinite(roomData.x) ? roomData.x : 0,
            z: Number.isFinite(roomData.z) ? roomData.z : 0,
          },
          width: Number.isFinite(roomData.width) ? roomData.width : 5,
          depth: Number.isFinite(roomData.depth) ? roomData.depth : 5,
          length: Number.isFinite(roomData.depth) ? roomData.depth : 5,
          height: Number.isFinite(roomData.height) ? roomData.height : 2.5,
          rotation: Number.isFinite(roomData.rotation) ? roomData.rotation : 0,
          rotationY: Number.isFinite(roomData.rotation) ? roomData.rotation : 0,
          wallThickness: Number.isFinite(roomData.wallThickness) ? roomData.wallThickness : 0.1,
          walls: Array.isArray(roomData.walls) ? roomData.walls : ['interior', 'interior', 'interior', 'interior'],
          color: roomData.color || '#e0e0e0',
          furniture: Array.isArray(roomData.furniture) ? roomData.furniture : [],
          materials: roomData.materials || { floor: 'oak', wall: 'white' },
        },
      ]));
      persistState(next);
      return next;
    });
    return roomId;
  },

  removeRoom: (levelId, roomId) => {
    set((state) => {
      const next = updateLevelRooms(state, levelId, (rooms) => {
        if (rooms.length <= 1) return rooms;
        return rooms.filter((room) => room.id !== roomId);
      });
      persistState(next);
      return next;
    });
  },

  addStair: (levelId, stairData = {}) => {
    const stairId = stairData.id || nowId('stair');
    set((state) => {
      const targetIndex = state.levels.findIndex((l) => l.id === levelId);
      if (targetIndex === -1) return state;
      const nextLevels = state.levels.map((level, idx) => {
        if (idx !== targetIndex) return level;
        const toLevel = state.levels[targetIndex + 1]?.id || stairData.toLevelId || null;
        if (!toLevel) return level;
        return {
          ...level,
          stairs: [
            ...(level.stairs || []),
            {
              id: stairId,
              fromLevelId: level.id,
              toLevelId: toLevel,
              position: stairData.position || { x: 0, z: 0 },
              rotationY: Number.isFinite(stairData.rotationY) ? stairData.rotationY : 0,
              width: Number.isFinite(stairData.width) ? stairData.width : 1.2,
              steps: Number.isFinite(stairData.steps) ? stairData.steps : 12,
              openingSize: Number.isFinite(stairData.openingSize) ? stairData.openingSize : 2.5,
            },
          ],
        };
      });

      const next = { ...state, levels: nextLevels };
      persistState(next);
      return next;
    });
    return stairId;
  },

  setHouseUI: (uiPatch = {}) => {
    set((state) => {
      const next = {
        ...state,
        ui: {
          ...(state.ui || {}),
          ...uiPatch,
        },
      };
      persistState(next);
      return next;
    });
  },

  updateRoom: (levelId, roomPatch) => {
    if (!roomPatch?.id) return;
    set((state) => {
      const next = updateLevelRooms(state, levelId, (rooms) => (
        rooms.map((room) => (room.id === roomPatch.id ? { ...room, ...roomPatch } : room))
      ));
      persistState(next);
      return next;
    });
  },

  setRoomMaterials: (levelId, roomId, materials = {}) => {
    if (!roomId || !materials || typeof materials !== 'object') return;
    set((state) => {
      const next = updateLevelRooms(state, levelId, (rooms) => (
        rooms.map((room) => (
          room.id !== roomId
            ? room
            : {
                ...room,
                materials: {
                  ...(room.materials || { floor: 'oak', wall: 'white' }),
                  ...materials,
                },
              }
        ))
      ));
      persistState(next);
      return next;
    });
  },

  loadTemplateV2: (template) => {
    if (!template?.data || !Array.isArray(template.data.levels) || template.data.levels.length === 0) return false;

    set((state) => {
      const levels = template.data.levels.map((level, idx) => ({
        id: level.id || `floor_${idx}`,
        name: level.name || (idx === 0 ? 'Ground Floor' : `Floor ${idx}`),
        floor: Number.isFinite(level.floor) ? level.floor : idx,
        elevationY: Number.isFinite(level.elevationY) ? level.elevationY : idx * 2.8,
        height: Number.isFinite(level.height) ? level.height : 2.8,
        color: level.color || '#ffffff',
        stairs: Array.isArray(level.stairs) ? level.stairs : [],
        rooms: (Array.isArray(level.rooms) ? level.rooms : []).map((room, rIdx) => ({
          id: room.id || `room_${idx + 1}_${rIdx + 1}`,
          name: room.name || `Room ${rIdx + 1}`,
          x: Number(room.x || 0),
          z: Number(room.z || 0),
          position: { x: Number(room.x || 0), z: Number(room.z || 0) },
          width: Math.max(1, Number(room.width || 5)),
          depth: Math.max(1, Number(room.depth || room.length || 5)),
          length: Math.max(1, Number(room.depth || room.length || 5)),
          height: Math.max(2, Number(room.height || level.height || 2.8)),
          rotation: Number(room.rotation || 0),
          rotationY: Number(room.rotation || 0),
          wallThickness: Number(room.wallThickness || 0.1),
          walls: Array.isArray(room.walls) && room.walls.length === 4 ? room.walls : ['interior', 'interior', 'interior', 'interior'],
          color: room.color || '#e0e0e0',
          furniture: Array.isArray(room.furniture) ? room.furniture : [],
          materials: room.materials || template.data.materials || { floor: 'oak', wall: 'white' },
        })),
      }));

      const next = {
        ...state,
        id: template.id || state.id,
        name: template.name || state.name,
        version: '3.1',
        levels,
        activeLevelId: levels[0].id,
        ui: {
          ...(state.ui || {}),
          showOtherLevels: false,
          hideUpperLevels: false,
        },
        movingDraft: null,
      };
      persistState(next);
      return next;
    });
    return true;
  },

  beginMoveRoom: (roomId) => {
    set((state) => {
      const room = state.levels.flatMap((level) => level.rooms).find((r) => r.id === roomId);
      if (!room) return state;
      return {
        ...state,
        movingDraft: {
          roomId,
          origin: { x: room.x, z: room.z },
          draftPos: { x: room.x, z: room.z },
        },
      };
    });
  },

  moveRoom: (roomId, draftPos) => {
    set((state) => {
      if (!state.movingDraft || state.movingDraft.roomId !== roomId) return state;
      return {
        ...state,
        movingDraft: {
          ...state.movingDraft,
          draftPos: { x: draftPos.x, z: draftPos.z },
        },
      };
    });
  },

  commitMoveRoom: (roomId) => {
    set((state) => {
      if (!state.movingDraft || state.movingDraft.roomId !== roomId) return state;
      const { draftPos } = state.movingDraft;
      const next = {
        ...updateLevelRooms(state, state.activeLevelId, (rooms) => (
          rooms.map((room) => (room.id === roomId ? { ...room, x: draftPos.x, z: draftPos.z } : room))
        )),
        movingDraft: null,
      };
      persistState(next);
      return next;
    });
  },

  setMode: (mode) => {
    const safeMode = mode === HOUSE_MODES._2D ? HOUSE_MODES._2D : HOUSE_MODES._3D;
    set((state) => {
      const next = { ...state, mode: safeMode };
      persistState(next);
      return next;
    });
  },

  migrateLegacyData: () => {
    if (isSafeMode()) return;
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return;

    const migrated = migrateFromLegacyIfNeeded();
    set((state) => {
      const next = {
        ...state,
        ...migrated,
        movingDraft: null,
      };
      persistState(next);
      return next;
    });
  },

  getActiveLevel: () => {
    const state = get();
    return state.levels.find((level) => level.id === state.activeLevelId) || state.levels[0] || null;
  },

  getActiveLevelRooms: () => {
    const level = get().getActiveLevel();
    return level?.rooms || [];
  },

  getAllRooms: () => get().levels.flatMap((level) => level.rooms),

  findRoomById: (roomId) => get().levels.flatMap((level) => level.rooms).find((room) => room.id === roomId) || null,
}));

export default useHouseStore;
