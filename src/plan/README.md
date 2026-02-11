# Phase 1 & 2: HouseStore + 2D Plan + SnapEngine

## Overview

This directory contains the new Phase 1 & 2 features that add house modeling capabilities (levels/rooms) and a 2D plan view with snap-to-snap functionality.

## Features

### Phase 1: HouseStore & Models
- **HouseStore**: Centralized state management for levels, rooms, and connections
- **Models**: Immutable data structures for House, Level, Room, and Connection
- **Legacy Compatibility**: Adapter layer ensures existing furniture/AI/wardrobe features continue working

### Phase 2: 2D Plan View
- **Canvas-based 2D rendering** of rooms
- **Drag & Drop** with snap-to-edge functionality
- **Ghost preview** (green = valid, red = overlap)
- **Room rotation** (key R)
- **Pan & Zoom** controls
- **Snap guides** for precise alignment

### SnapEngine
- **PURE function** architecture (no side effects, no state mutation)
- **Edge snapping**: Flush alignment with no gap
- **Corner snapping**: Corner-to-corner alignment
- **Overlap detection**: AABB-based collision detection
- **Rotation support**: Works with 0°, 90°, 180°, 270° rotations
- **Tolerance-based**: 0.15m snap tolerance

## Feature Flags

The new features are controlled by feature flags in `src/featureFlags.js`:

```javascript
export const FEATURE_FLAGS = {
  enableHouseStore: false,  // Default: OFF
  enable2DPlan: false,      // Default: OFF
  enableRoomSnap: false,    // Default: OFF
};
```

### How to Enable

1. Press `Ctrl+Shift+F` in the app to toggle the feature flags panel
2. Check the boxes for the features you want to enable
3. The app will reload and apply the changes

## Architecture

### Compatibility Adapter Layer

The `LegacyLayoutAdapter.js` ensures old and new code can coexist:

```
┌─────────────────────────────────────────────────────────────┐
│                     Feature Flags                           │
│              (enableHouseStore, enable2DPlan)               │
└─────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┴─────────────────────┐
        │                                           │
        ▼                                           ▼
┌───────────────────────┐                   ┌───────────────────────┐
│    HouseStore (v3)    │                   │   Legacy State (v2)   │
│  - Levels             │                   │   - Rooms array       │
│  - Rooms              │                   │   - Old format        │
│  - Connections        │                   └───────────────────────┘
└───────────────────────┘
        │
        ▼
┌───────────────────────┐
│ LegacyLayoutAdapter   │
│ (Adapter Layer)       │
└───────────────────────┘
        │
        ▼
┌───────────────────────┐
│  ThreeScene / Furniture │
│  (unchanged, works both │
│   with old and new data)│
└───────────────────────┘
```

### SnapEngine (PURE)

The SnapEngine is a collection of pure functions that take room data as input and return snap results without modifying state:

```javascript
snapRoomToPosition(room, otherRooms, settings) -> SnapResult
doRoomsOverlap(roomA, roomB) -> boolean
getRoomAABB(room) -> { minX, maxX, minZ, maxZ }
rotateRoom(room, angle) -> rotatedRoom
```

### State Management

- **When enabled**: HouseStore is the single source of truth for room data
- **When disabled**: Legacy state is used unchanged
- **Migration**: When enabling HouseStore, legacy data is migrated to v3 format
- **Persistence**: New data stored in `roomDesigner.house.v3` (doesn't affect legacy keys)

## Usage

### 2D Plan View Controls

- **Drag room**: Click and drag to move a room
- **Rotate room**: Press 'R' to rotate selected room 90°
- **Zoom**: Ctrl+Wheel to zoom in/out
- **Pan**: Drag empty space to pan the view
- **Snap**: Rooms snap to edges/corners within 0.15m tolerance

### Feature Toggle

- Press `Ctrl+Shift+F` to show/hide the feature flags toggle panel
- Toggle features on/off dynamically (app reloads when changed)

## Migration Strategy

### From Legacy to HouseStore

When `enableHouseStore` is turned ON:

1. Check for legacy localStorage data
2. If found: migrate to v3 format -> Level 1 -> Room 1
3. If not found: create default Ground Floor + Room 1
4. Store migrated data in `roomDesigner.house.v3`

When `enableHouseStore` is turned OFF:

1. Do NOT modify legacy data
2. Continue using legacy localStorage keys

## Testing

Run SnapEngine tests:

```bash
npm test -- src/plan/SnapEngine.test.js
```

## Future Enhancements

- Stairs between levels
- Doors and windows
- Room connections (doorways)
- Room snapping to walls
- Grid snapping
- Measurement tools
- Export floor plans