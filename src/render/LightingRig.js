/**
 * LightingRig.js
 * 
 * Manages lighting configuration for the 3D scene, including shadows and ambient lighting.
 */

import * as THREE from 'three';

// Lighting presets configuration
const LIGHTING_PRESETS = {
  indoor: {
    name: 'Indoor',
    ambientIntensity: 0.5,
    hemisphereIntensity: 0.4,
    directionalIntensity: 1.2,
    directionalColor: 0xffffff,
    shadows: true,
    shadowsBias: 0.0001,
    description: 'Bright, realistic indoor lighting with soft shadows'
  },
  studio: {
    name: 'Studio',
    ambientIntensity: 0.7,
    hemisphereIntensity: 0.3,
    directionalIntensity: 1.5,
    directionalColor: 0xffffff,
    shadows: true,
    shadowsBias: 0.0002,
    description: 'Even studio lighting for product renders'
  },
  natural: {
    name: 'Natural',
    ambientIntensity: 0.6,
    hemisphereIntensity: 0.6,
    directionalIntensity: 1.0,
    directionalColor: 0xffffee,
    shadows: true,
    shadowsBias: 0.0001,
    description: 'Natural daylight-like lighting with warm tones'
  },
  cinematic: {
    name: 'Cinematic',
    ambientIntensity: 0.4,
    hemisphereIntensity: 0.3,
    directionalIntensity: 1.8,
    directionalColor: 0xffaacc,
    shadows: true,
    shadowsBias: 0.00015,
    description: 'Dramatic lighting with strong shadows'
  },
  minimal: {
    name: 'Minimal',
    ambientIntensity: 0.8,
    hemisphereIntensity: 0.2,
    directionalIntensity: 0.5,
    directionalColor: 0xffffff,
    shadows: false,
    shadowsBias: 0.0001,
    description: 'Soft, minimal shadows for clean renders'
  }
};

export class LightingRig {
  constructor() {
    this.scene = null;
    this.qualityLevel = 'medium';
    this.enableShadows = true;
    this.shadowsEnabled = true;
    this.maxShadows = 4;
    
    // Lighting objects
    this.ambientLight = null;
    this.directionalLight = null;
    this.hemisphereLight = null;
    this.fillLight = null;
    this.rimLight = null;
    this.shadowMap = null;
    this.currentPreset = 'reset';

    this.defaultPreset = {
      ambientIntensity: 0.45,
      ambientColor: 0xffffff,
      hemisphereIntensity: 0.25,
      hemisphereSkyColor: 0xffffff,
      hemisphereGroundColor: 0x444444,
      keyIntensity: 1.1,
      keyColor: 0xffffff,
      keyPosition: [10, 20, 10],
      fillIntensity: 0.45,
      fillColor: 0xffffff,
      fillPosition: [-8, 10, -6],
      rimIntensity: 0.2,
      rimColor: 0xffffff,
      rimPosition: [-12, 9, 12],
      shadows: true,
      shadowBias: 0.0001,
      shadowNormalBias: 0.05,
    };
    
    // Shadow configuration
    this.shadowMapSize = 1024;
    this.shadowBias = 0.0001;
    this.shadowNormalBias = 0.05;
    this.shadowNear = 0.5;
    this.shadowFar = 100;
    this.shadowOpacity = 0.8;
  }

  /**
   * Initialize lighting in a scene
   */
  init(scene, qualityConfig = {}) {
    if (this.scene === scene && this.ambientLight && this.directionalLight && this.hemisphereLight) {
      return this.getLightingState();
    }

    this.scene = scene;
    
    // Use config values or defaults
    this.shadowMapSize = qualityConfig.shadowMapSize || this.shadowMapSize;
    this.maxShadows = qualityConfig.maxShadows || this.maxShadows;
    this.enableShadows = qualityConfig.enableShadows !== undefined ? qualityConfig.enableShadows : true;
    
    // Create ambient light (always on)
    this.ambientLight = new THREE.AmbientLight(0xffffff, this.defaultPreset.ambientIntensity);
    scene.add(this.ambientLight);
    
    // Create hemisphere light for soft fill
    this.hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, this.defaultPreset.hemisphereIntensity);
    scene.add(this.hemisphereLight);
    
    // Create directional light (main shadow light)
    this.directionalLight = new THREE.DirectionalLight(0xffffff, this.defaultPreset.keyIntensity);
    this.directionalLight.position.set(...this.defaultPreset.keyPosition);
    this.directionalLight.castShadow = this.enableShadows;
    
    // Configure shadow properties
    this.setupShadow(this.directionalLight);
    
    scene.add(this.directionalLight);

    this.fillLight = new THREE.DirectionalLight(0xffffff, this.defaultPreset.fillIntensity);
    this.fillLight.position.set(...this.defaultPreset.fillPosition);
    this.fillLight.castShadow = false;
    scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xffffff, this.defaultPreset.rimIntensity);
    this.rimLight.position.set(...this.defaultPreset.rimPosition);
    this.rimLight.castShadow = false;
    scene.add(this.rimLight);
    
    // Store lights for retrieval
    this.scene.userData.lights = {
      ambient: this.ambientLight,
      hemisphere: this.hemisphereLight,
      directional: this.directionalLight,
      fill: this.fillLight,
      rim: this.rimLight,
    };

    this.setPreset('reset');
    
    return this.getLightingState();
  }

  /**
   * Setup shadow properties for a light
   */
  setupShadow(light) {
    if (!light) return;
    
    light.shadow.mapSize.width = this.shadowMapSize;
    light.shadow.mapSize.height = this.shadowMapSize;
    light.shadow.bias = this.shadowBias;
    light.shadow.normalBias = this.shadowNormalBias;
    light.shadow.near = this.shadowNear;
    light.shadow.far = this.shadowFar;
    
    // Shadow camera frustum settings (adjust based on scene size)
    const halfSize = 50; // Approximate scene size
    light.shadow.camera.left = -halfSize;
    light.shadow.camera.right = halfSize;
    light.shadow.camera.top = halfSize;
    light.shadow.camera.bottom = -halfSize;
  }

  /**
   * Toggle shadows on/off
   */
  toggleShadows(enabled) {
    this.shadowsEnabled = enabled;
    if (this.directionalLight) {
      this.directionalLight.castShadow = enabled;
    }
    return { shadowsEnabled: enabled };
  }

  /**
   * Update shadow camera for current room dimensions
   */
  updateShadowCamera(roomWidth, roomLength) {
    if (!this.directionalLight) return;
    
    // Adjust shadow camera to cover room plus some padding
    const padding = 5;
    const halfWidth = (roomWidth + padding) / 2;
    const halfLength = (roomLength + padding) / 2;
    
    this.directionalLight.shadow.camera.left = -halfWidth;
    this.directionalLight.shadow.camera.right = halfWidth;
    this.directionalLight.shadow.camera.top = halfLength;
    this.directionalLight.shadow.camera.bottom = -halfLength;
    this.directionalLight.shadow.camera.updateProjectionMatrix();
  }

  /**
   * Update quality settings
   */
  updateQuality(qualityConfig) {
    this.shadowMapSize = qualityConfig.shadowMapSize || this.shadowMapSize;
    this.maxShadows = qualityConfig.maxShadows || this.maxShadows;
    
    // Reconfigure all shadow-casting lights
    if (this.directionalLight) {
      this.setupShadow(this.directionalLight);
    }
    
    return this.getLightingState();
  }

  /**
   * Get current lighting state
   */
  getLightingState() {
    return {
      shadowsEnabled: this.shadowsEnabled,
      shadowMapSize: this.shadowMapSize,
      maxShadows: this.maxShadows,
      ambientIntensity: this.ambientLight ? this.ambientLight.intensity : 0,
      hemisphereIntensity: this.hemisphereLight ? this.hemisphereLight.intensity : 0,
      directionalIntensity: this.directionalLight ? this.directionalLight.intensity : 0
    };
  }

  /**
   * Update lighting intensity
   */
  setIntensity(intensity) {
    if (this.ambientLight) this.ambientLight.intensity = intensity;
    if (this.hemisphereLight) this.hemisphereLight.intensity = intensity * 0.4;
    if (this.directionalLight) this.directionalLight.intensity = intensity;
    
    return this.getLightingState();
  }

  /**
   * Add an optional point light for additional lighting
   */
  addPointLight(position, color = 0xffffff, intensity = 1, distance = 20) {
    const pointLight = new THREE.PointLight(color, intensity, distance);
    pointLight.position.set(position.x, position.y || 5, position.z);
    pointLight.castShadow = this.enableShadows;
    this.setupShadow(pointLight);
    this.scene.add(pointLight);
    
    // Track point lights
    if (!this.scene.userData.pointLights) {
      this.scene.userData.pointLights = [];
    }
    this.scene.userData.pointLights.push(pointLight);
    
    return pointLight;
  }

  /**
   * Remove a point light
   */
  removePointLight(light) {
    if (!this.scene.userData.pointLights) return;
    
    const index = this.scene.userData.pointLights.indexOf(light);
    if (index > -1) {
      this.scene.remove(light);
      this.scene.userData.pointLights.splice(index, 1);
    }
  }

  /**
   * Set lighting preset by name
   * @param {string} presetName - Name of the preset (indoor, studio, natural, cinematic, minimal)
   * @returns {object} Current lighting state
   */
  setPreset(presetName) {
    if (!this.scene) {
      return this.getLightingState();
    }

    const PRESETS = {
      indoor: {
        ambientIntensity: 0.68,
        ambientColor: 0xfff4d6,
        hemisphereIntensity: 0.42,
        hemisphereSkyColor: 0xfff1d2,
        hemisphereGroundColor: 0x3d3228,
        keyIntensity: 0.95,
        keyColor: 0xffe8b8,
        keyPosition: [7, 14, 9],
        fillIntensity: 0.62,
        fillColor: 0xfff2db,
        fillPosition: [-7, 8, -6],
        rimIntensity: 0.18,
        rimColor: 0xfff8e8,
        rimPosition: [-10, 8, 8],
        shadows: true,
        shadowBias: 0.0001,
      },
      studio: {
        ambientIntensity: 0.35,
        ambientColor: 0xffffff,
        hemisphereIntensity: 0.18,
        hemisphereSkyColor: 0xffffff,
        hemisphereGroundColor: 0x555555,
        keyIntensity: 1.7,
        keyColor: 0xffffff,
        keyPosition: [10, 18, 7],
        fillIntensity: 1.05,
        fillColor: 0xf5f7ff,
        fillPosition: [-9, 10, -7],
        rimIntensity: 0.72,
        rimColor: 0xffffff,
        rimPosition: [-12, 9, 12],
        shadows: true,
        shadowBias: 0.00008,
      },
      natural: {
        ambientIntensity: 0.32,
        ambientColor: 0xf3f8ff,
        hemisphereIntensity: 0.26,
        hemisphereSkyColor: 0xdcecff,
        hemisphereGroundColor: 0x6a6760,
        keyIntensity: 1.45,
        keyColor: 0xfff2d8,
        keyPosition: [16, 22, -8],
        fillIntensity: 0.66,
        fillColor: 0xd8e8ff,
        fillPosition: [-10, 8, 10],
        rimIntensity: 0.2,
        rimColor: 0xeef5ff,
        rimPosition: [-6, 6, -10],
        shadows: true,
        shadowBias: 0.0001,
      },
      reset: this.defaultPreset,
    };

    const preset = PRESETS[presetName] || PRESETS.reset;
    
    this.currentPreset = presetName;
    
    // Update light intensities
    if (this.ambientLight) {
      this.ambientLight.intensity = preset.ambientIntensity;
      this.ambientLight.color.setHex(preset.ambientColor);
    }
    if (this.hemisphereLight) {
      this.hemisphereLight.intensity = preset.hemisphereIntensity;
      this.hemisphereLight.color.setHex(preset.hemisphereSkyColor);
      this.hemisphereLight.groundColor.setHex(preset.hemisphereGroundColor);
    }
    if (this.directionalLight) {
      this.directionalLight.intensity = preset.keyIntensity;
      this.directionalLight.color.setHex(preset.keyColor);
      this.directionalLight.position.set(...preset.keyPosition);
      this.directionalLight.castShadow = preset.shadows;
      if (preset.shadows) {
        this.directionalLight.shadow.bias = preset.shadowBias || 0.0001;
        this.directionalLight.shadow.normalBias = preset.shadowNormalBias || this.shadowNormalBias;
      }
    }
    if (this.fillLight) {
      this.fillLight.intensity = preset.fillIntensity;
      this.fillLight.color.setHex(preset.fillColor);
      this.fillLight.position.set(...preset.fillPosition);
    }
    if (this.rimLight) {
      this.rimLight.intensity = preset.rimIntensity;
      this.rimLight.color.setHex(preset.rimColor);
      this.rimLight.position.set(...preset.rimPosition);
    }
    
    this.shadowsEnabled = preset.shadows;
    this.enableShadows = preset.shadows;
    
    return this.getLightingState();
  }

  /**
   * Update quality settings
   * @param {object} qualityConfig - Quality configuration
   * @param {string} qualityConfig.shadowMapSize - Size of shadow maps
   * @param {string} qualityConfig.maxShadows - Maximum number of shadows
   * @returns {object} Current lighting state
   */
  setQuality(qualityConfig) {
    this.shadowMapSize = qualityConfig.shadowMapSize || this.shadowMapSize;
    this.maxShadows = qualityConfig.maxShadows || this.maxShadows;
    
    // Reconfigure all shadow-casting lights
    if (this.directionalLight) {
      this.setupShadow(this.directionalLight);
    }
    
    return this.getLightingState();
  }

  /**
   * Reset lighting to defaults
   * @returns {object} Current lighting state
   */
  reset() {
    return this.setPreset('reset');
  }

  /**
   * Clean up
   */
  dispose() {
    if (this.ambientLight) {
      this.scene.remove(this.ambientLight);
      this.ambientLight.geometry?.dispose();
      this.ambientLight.material?.dispose();
    }
    
    if (this.hemisphereLight) {
      this.scene.remove(this.hemisphereLight);
      this.hemisphereLight.geometry?.dispose();
      this.hemisphereLight.material?.dispose();
    }
    
    if (this.directionalLight) {
      this.scene.remove(this.directionalLight);
      this.directionalLight.shadow.map?.dispose();
      this.directionalLight.geometry?.dispose();
      this.directionalLight.material?.dispose();
    }
    
    // Remove point lights
    if (this.scene.userData.pointLights) {
      this.scene.userData.pointLights.forEach(light => {
        this.scene.remove(light);
        light.geometry?.dispose();
        light.material?.dispose();
      });
      this.scene.userData.pointLights = [];
    }
  }
}

export const lightingRig = new LightingRig();
