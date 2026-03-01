/**
 * QualityManager.js
 * 
 * Manages rendering quality settings and enables/disables visual upgrades
 * based on feature flags and user performance preferences.
 */

export class QualityManager {
  constructor() {
    this.enabled = false;
    this.qualityLevel = 'medium'; // 'low', 'medium', 'high', 'ultra'
    this.maxSimultaneousShadows = 4;
    this.shadowMapSize = 1024;
    this.bakeShadows = true;
    this.postProcessing = false;
    this.maxAntiAliasingSamples = 4;
  }

  /**
   * Load settings from localStorage
   */
  load() {
    try {
      const stored = localStorage.getItem('roomDesigner.renderQuality');
      if (stored) {
        const parsed = JSON.parse(stored);
        Object.assign(this, parsed);
      }
    } catch (e) {
      console.warn('QualityManager: Failed to load settings', e);
    }
  }

  /**
   * Save settings to localStorage
   */
  save() {
    try {
      localStorage.setItem('roomDesigner.renderQuality', JSON.stringify({
        qualityLevel: this.qualityLevel,
        shadowMapSize: this.shadowMapSize,
        maxSimultaneousShadows: this.maxSimultaneousShadows,
        postProcessing: this.postProcessing,
        maxAntiAliasingSamples: this.maxAntiAliasingSamples
      }));
    } catch (e) {
      console.warn('QualityManager: Failed to save settings', e);
    }
  }

  /**
   * Set quality level
   */
  setQualityLevel(level) {
    this.qualityLevel = level;
    const configs = {
      low: {
        shadowMapSize: 512,
        maxSimultaneousShadows: 2,
        postProcessing: false,
        maxAntiAliasingSamples: 2
      },
      medium: {
        shadowMapSize: 512,
        maxSimultaneousShadows: 3,
        postProcessing: false,
        maxAntiAliasingSamples: 4
      },
      high: {
        shadowMapSize: 1024,
        maxSimultaneousShadows: 4,
        postProcessing: false,
        maxAntiAliasingSamples: 4
      },
      ultra: {
        shadowMapSize: 2048,
        maxSimultaneousShadows: 6,
        postProcessing: true,
        maxAntiAliasingSamples: 8
      }
    };

    const config = configs[level] || configs.high;
    this.shadowMapSize = config.shadowMapSize;
    this.maxSimultaneousShadows = config.maxSimultaneousShadows;
    this.postProcessing = config.postProcessing;
    this.maxAntiAliasingSamples = config.maxAntiAliasingSamples;

    this.save();
    return config;
  }

  /**
   * Check if quality level requires post-processing
   */
  needsPostProcessing() {
    return this.postProcessing;
  }

  /**
   * Get current shadow configuration
   */
  getShadowConfig() {
    return {
      mapSize: this.shadowMapSize,
      maxShadows: this.maxSimultaneousShadows
    };
  }

  /**
   * Reset to defaults
   */
  reset() {
    this.qualityLevel = 'medium';
    this.shadowMapSize = 512;
    this.maxSimultaneousShadows = 3;
    this.postProcessing = false;
    this.maxAntiAliasingSamples = 4;
    this.save();
  }
}

export const qualityManager = new QualityManager();
