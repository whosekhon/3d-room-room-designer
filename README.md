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

## AI reliability + learning system

The AI assistant now has an isolated hardening pipeline under `src/ai/*` and keeps core furniture/render logic untouched.

### What was added

- **Strict JSON contract** with schema instructions in prompts (`src/aiPrompts.js` + `src/ai/schema.js`)
- **Safe JSON parsing + repair** (`src/ai/jsonSafeParse.js`)
  - direct parse
  - fence/substring cleanup parse
  - one repair LLM call
  - fallback compiler if still invalid
- **Deterministic design compiler** (`src/ai/designCompiler.js`)
  - expands counts
  - clamps within room bounds
  - avoids overlaps via AABB checks
  - fallback placement always produces visible in-room items
- **Prompt count extraction/correction** (`src/ai/promptParser.js`)
- **Local learning (no model training)**
  - experiences + failures are stored only in browser localStorage (`src/ai/experienceLogger.js`)
  - retrieval injects similar examples + avoid-mistakes hints (`src/ai/retrieval.js`)

### Feature flags

In `src/featureFlags.js`:

- `enableAIHardening: true` (default ON)
- `enableAIDebug: false` (default OFF)

### AI debug UX

In the AI modal:

- shows active model name
- shows JSON parse status (`success`, `repair`, `fallback`)
- **Copy raw AI output** button
- **Clear AI history** button (experiences + failures)

### Overflow confirmation + unplaced list

AI now includes a room-capacity estimator (`src/ai/capacity.js`) to detect likely overcrowding:

- computes room area, occupied area, requested area, and density
- thresholds:
  - `HARD_LIMIT_COUNT` (default `25`)
  - `DENSITY_WARN` (default `0.55`)
  - `DENSITY_HARD` (default `0.75`)

When triggered, AI shows a confirmation flow before placement:

- **Replace current setup** (clear current items, then apply)
- **Add to current setup** (fit as many as possible without overlap)
- **Place anyway** (allow overlap when necessary)
- **Cancel** (do nothing)

If everything cannot fit, remaining entries go into an **Unplaced items** list in the AI modal.

### Visible local learning (no model training)

Learning is local “experience replay”, not model training:

- stores compact local experiences in `roomDesigner.ai.experiences.v1`
- retrieves top similar examples by prompt/counts/room-size bucket
- injects “Example successful layouts” and “avoid past failures” hints into prompts

UI indicators:

- `Learning: ON/OFF`
- `Examples used: N`
- `View learning log` (last 10 summaries)
- `Clear learning data`

Feature flags:

- `enableAIOverflowConfirm: true`
- `enableAILearning: true`
