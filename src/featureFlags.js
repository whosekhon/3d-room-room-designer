/**
 * Feature Flags Configuration
 * 
 * These flags control whether new Phase 1/2 features are enabled.
 * Default is OFF to ensure existing functionality remains unchanged.
 */

export const FEATURE_FLAGS = {
  // Enable HouseStore (Room/Level management)
  enableHouseStore: false,
  
  // Enable 2D Plan view with drag/snap
  enable2DPlan: false,
  
  // Enable RoomSnap (future: scanning/room capture)
  enableRoomSnap: false,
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
  try {
    const saved = localStorage.getItem('roomDesigner.featureFlags');
    if (saved) {
      const parsed = JSON.parse(saved);
      return { ...FEATURE_FLAGS, ...parsed };
    }
  } catch (e) {
    console.error('Failed to load feature flags from localStorage:', e);
  }
  return { ...FEATURE_FLAGS };
};

/**
 * Update a single feature flag
 */
export const updateFeatureFlag = (flagName, value) => {
  const currentFlags = getFeatureFlags();
  const newFlags = { ...currentFlags, [flagName]: value };
  localStorage.setItem('roomDesigner.featureFlags', JSON.stringify(newFlags));
  return newFlags;
};

export default FEATURE_FLAGS;