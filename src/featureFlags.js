import { useSyncExternalStore } from 'react';

/**
 * Feature Flags Configuration
 * 
 * These flags control whether new Phase 1/2 features are enabled.
 * Default is OFF to ensure existing functionality remains unchanged.
 */

export const FEATURE_FLAGS = {
  // Home Pro feature gate (house mode only)
  enableHousePro: false,

  // Home Pro: first-person walkthrough (house mode only)
  enableWalkthrough: false,

  // Home Pro: smart wall auto-cutaway (house mode only)
  enableSmartWalls: false,

  // Home Pro: house templates schema/data v2
  enableHouseTemplatesV2: false,

  // Home Pro: material + lighting + quality presets v2
  enableMaterialPresetsV2: false,

  // Master flag for whole-house designer features
  enableHouseDesigner: false,

  // Enable HouseStore (Room/Level management)
  enableHouseStore: false,
  
  // Enable 2D Plan view with drag/snap
  enable2DPlan: false,
  
  // Enable RoomSnap (future: scanning/room capture)
  enableRoomSnap: false,

  // Multi-level controls in UI
  enableLevels: false,

  // Stair controls/connections
  enableStairs: false,

  // AI hardening pipeline (JSON parse/repair/schema/compiler/fallback)
  enableAIHardening: true,

  // AI debug logs/diagnostics UI
  enableAIDebug: false,

  // Ask confirmation before potentially overcrowded AI placements
  enableAIOverflowConfirm: true,

  // Local experience replay (not model training)
  enableAILearning: true,

  // Visual upgrade - IKEA-like lighting/shadows/materials/camera
  enableVisualUpgrade: false,
};

export const SAFE_FEATURE_FLAGS = Object.keys(FEATURE_FLAGS).reduce((acc, key) => {
  acc[key] = false;
  return acc;
}, {});

const FLAG_STORAGE_KEY = 'roomDesigner.featureFlags';
const DEFAULT_FEATURE_FLAGS = Object.freeze({ ...FEATURE_FLAGS });
const SAFE_FLAGS = Object.freeze({ ...SAFE_FEATURE_FLAGS });

let cachedRaw = null;
let cachedSnapshot = DEFAULT_FEATURE_FLAGS;

export const isBrowser = () => typeof window !== 'undefined';

export const isSafeMode = () => {
  if (!isBrowser()) return false;
  try {
    const params = new URLSearchParams(window.location.search || '');
    return params.get('safe') === '1';
  } catch {
    return false;
  }
};

/**
 * Helper function to check if any feature is enabled
 */
export const isAnyFeatureEnabled = () => {
  return Object.values(FEATURE_FLAGS).some(flag => flag === true);
};

/**
 * Helper function to check if all features are disabled
 */
export const areAllFeaturesDisabled = () => {
  return Object.values(FEATURE_FLAGS).every(flag => flag === false);
};

/**
 * Load feature flags from localStorage or use defaults
 */
export const getFeatureFlags = () => {
  // Stable snapshot path for useSyncExternalStore consumers
  if (isSafeMode()) {
    return SAFE_FLAGS;
  }

  const raw = isBrowser() ? (localStorage.getItem(FLAG_STORAGE_KEY) || '') : '';
  if (raw === cachedRaw) {
    return cachedSnapshot;
  }

  cachedRaw = raw;

  if (!raw) {
    cachedSnapshot = DEFAULT_FEATURE_FLAGS;
    return cachedSnapshot;
  }

  if (isSafeMode()) {
    return SAFE_FLAGS;
  }

  try {
    const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      cachedSnapshot = Object.freeze({ ...FEATURE_FLAGS, ...parsed });
      return cachedSnapshot;
      }
    cachedSnapshot = SAFE_FLAGS;
    return cachedSnapshot;
  } catch (e) {
    console.error('Failed to load feature flags from localStorage:', e);
    cachedSnapshot = SAFE_FLAGS;
    return cachedSnapshot;
  }
};

/**
 * Update a single feature flag
 */
export const updateFeatureFlag = (flagName, value) => {
  if (isSafeMode()) {
    return SAFE_FLAGS;
  }
  const currentFlags = getFeatureFlags();
  const newFlags = Object.freeze({ ...currentFlags, [flagName]: value });
  const serialized = JSON.stringify(newFlags);

  cachedRaw = serialized;
  cachedSnapshot = newFlags;

  if (isBrowser()) {
    localStorage.setItem(FLAG_STORAGE_KEY, serialized);
  }

  try {
    if (isBrowser()) {
      window.dispatchEvent(new Event('roomDesigner:flags'));
      // keep backward compatibility with existing listeners
      window.dispatchEvent(new CustomEvent('roomDesigner:featureFlagsChanged'));
    }
  } catch (e) {
    // no-op for non-browser/test envs
  }
  return newFlags;
};

export const subscribeFeatureFlags = (onChange) => {
  if (!isBrowser() || isSafeMode()) return () => {};
  const handler = () => onChange();
  window.addEventListener('storage', handler);
  window.addEventListener('roomDesigner:flags', handler);
  window.addEventListener('roomDesigner:featureFlagsChanged', handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener('roomDesigner:flags', handler);
    window.removeEventListener('roomDesigner:featureFlagsChanged', handler);
  };
};

export const useFeatureFlags = () => {
  return useSyncExternalStore(subscribeFeatureFlags, getFeatureFlags, getFeatureFlags);
};

export const resetRecoverableAppState = () => {
  if (!isBrowser()) return;
  const keys = [
    'roomDesigner.featureFlags',
    'roomDesigner.house.v3',
    'roomDesigner.rooms',
  ];
  keys.forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* no-op */ }
  });
};

export default FEATURE_FLAGS;
