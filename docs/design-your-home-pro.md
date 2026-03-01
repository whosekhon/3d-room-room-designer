# Design Your Home Pro (House Mode)

This document defines advanced interactions for the `Design your home in 3D` flow (`mode=house`) only.

## Scope and Gating
- All Home Pro interactions render only when both conditions are true:
- `mode === 'house'`
- `enableHousePro === true`
- Room mode (`mode=room`) is out of scope and must remain unchanged.

## UI Map
- Keep existing sidebar and panels.
- Add a `Home Pro Tools` section inside the existing sidebar.
- `Home Pro Tools` is visible only in house mode + `enableHousePro`.

## Interactions to Implement

### 1) House Templates V2
- Versioned schema for house templates:
- `id`, `name`, `mode: "house"`, `version: "2"`, `thumbnail`, `data`.
- `data` includes:
- `levels[]`, `rooms[]`, `stairs[]`, `materials`, optional `furniture`.
- Template click route must open designer with:
- `/room-designer/?mode=house&template=<id>`
- On boot, template data loads into `HouseStore` and renders immediately in 3D.

### 2) 2D Plan Editing (House)
- Drag rooms with smooth interaction.
- Snap/attach rooms flush wall-to-wall with no visible gaps.
- Block overlaps.
- Support 90-degree rotation.
- Support resize handles.
- Show dimension labels for room width/depth.
- Architecture rule:
- `SnapEngine` remains pure.
- `HouseStore` remains source of truth.
- 3D derives from 2D state updates.

### 3) 3D Camera + Walkthrough (House)
- Orbit mode remains default.
- Support pan/zoom/focus selected room.
- Add `Fit to House` action.
- Walkthrough mode (`enableWalkthrough`):
- Pointer lock look.
- WASD movement.
- Shift sprint.
- Optional step-up key.
- Speed slider: slow/normal/fast.
- Collision prevents leaving house through walls.
- Exit walkthrough via ESC or UI button.

### 4) Smart Walls / Cutaway (House)
- Gate by `enableSmartWalls`.
- Auto-hide nearby walls by smoothly fading opacity down to ~0.05.
- Fade walls back in when camera moves away.
- Never fade furniture (filter via `userData.type`).
- Performance:
- Cache cloned wall materials once.
- Per-frame update should only adjust opacity.
- Add manual cutaway ON/OFF toggle in `Home Pro Tools`.

### 5) Materials, Lighting, Quality Presets (House)
- Gate by `enableMaterialPresetsV2`.
- Floor material presets: oak, walnut, tile, concrete.
- Wall presets: white, warm white, gray, beige, accent.
- Apply presets per-room and persist in save data.
- Texture scaling/wrapping should remain stable.
- Lighting presets: indoor, studio, natural.
- Quality presets: low, medium, high.
- Quality controls include DPR + shadows + lightweight post-fx settings.

## Floor Visibility Controls
- Add floor visibility controls for house mode:
- Active level selector.
- Show/hide other levels.
- Hide upper floors.
- Keep transitions instant and non-blocking.

## Performance Notes
- Prefer refs and render-loop state for per-frame camera/wall updates.
- Avoid per-frame React `setState` loops.
- Keep expensive recalculations memoized.
- Target smooth interaction at 60fps.

