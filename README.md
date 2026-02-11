# Room Designer

This app now includes **additive Phase 1/2 architecture** for:

- `HouseStore` (v3 house/level/room state)
- `2D Plan` canvas view
- `SnapEngine` (pure snapping/overlap logic)

Legacy furniture placement, AI assistant flow, wardrobe workflow, and existing 3D UI remain available when feature flags are OFF.

## Run

```bash
npm start
```

## Feature flags

Feature flags are defined in `src/featureFlags.js` and default to OFF:

```js
enableHouseStore: false
enable2DPlan: false
enableRoomSnap: false
```

### Toggle at runtime

- Press **Ctrl + Shift + F** in the app to open the feature panel.
- Toggle a flag; app reloads automatically.

## What each flag does

- `enableHouseStore`: enables v3 house state + migration into `roomDesigner.house.v3`
- `enable2DPlan`: enables 2D Plan / 3D View switching UI
- `enableRoomSnap`: enables edge/corner snap behavior in 2D drag

## Persistence + migration

- New store key: **`roomDesigner.house.v3`**
- Legacy keys are read for migration only when `enableHouseStore` is ON.
- Legacy keys are **not overwritten** by v3 when flags are OFF.

## 2D Plan controls (when enabled)

- Click room: select room
- Drag room: move room
- Ghost color:
  - Green = valid
  - Red = overlap (drop blocked)
- `R`: rotate selected room by 90°
- `Ctrl + Mouse Wheel`: zoom
- Drag empty space: pan
- `+ Room` button: add a room to active level

## SnapEngine tests

```bash
npm test -- --watch=false src/plan/SnapEngine.test.js
```
