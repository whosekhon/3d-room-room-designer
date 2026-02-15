/**
 * Stair Model (additive)
 */

export function createStair(id, {
  fromLevelId,
  toLevelId,
  position = { x: 0, z: 0 },
  rotationY = 0,
  width = 1.2,
  rise = 0.175,
  run = 0.27,
  steps = 12,
  openingSize = 2.5,
} = {}) {
  return {
    id,
    fromLevelId,
    toLevelId,
    position,
    rotationY,
    width,
    rise,
    run,
    steps,
    openingSize,
  };
}

export default createStair;