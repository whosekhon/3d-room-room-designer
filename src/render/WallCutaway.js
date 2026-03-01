/**
 * WallCutaway.js
 * 
 * Provides wall cutaway functionality to reveal interior structures.
 * Supports X, Y, Z plane cuts and freehand drawing for custom cut shapes.
 */

import * as THREE from 'three';

export class WallCutaway {
  constructor() {
    this.enabled = false;
    this.plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    this.clipPlanes = [];
    this.clippingMask = null;
    this.originalMaterials = new Map();
    this.scene = null;
    this.camera = null;
    
    // Cut parameters
    this.cutPosition = new THREE.Vector3(0, 0, 0);
    this.cutDirection = 'x'; // x, y, z, or custom
    this.customShape = null;
    
    // Visual indicators
    this.gridHelper = null;
    this.cursorHelper = null;
    this.wallMeshes = [];
    this.wallRecords = [];
    this.fadeNear = 1.2;
    this.fadeFar = 2.0;
    this.minOpacity = 0.0;
    this.fadeLerp = 0.16;
  }

  /**
   * Initialize wall cutaway with scene
   */
  init(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    
    // Create grid helper for cut reference
    this.gridHelper = new THREE.GridHelper(20, 20, 0xff0000, 0x555555);
    this.gridHelper.position.y = 0;
    this.gridHelper.visible = false;
    scene.add(this.gridHelper);
    
    // Create cursor helper
    const cursorGeometry = new THREE.RingGeometry(0.2, 0.3, 16);
    cursorGeometry.rotateX(-Math.PI / 2);
    const cursorMaterial = new THREE.MeshBasicMaterial({ 
      color: 0x00ff00, 
      transparent: true, 
      opacity: 0.8 
    });
    this.cursorHelper = new THREE.Mesh(cursorGeometry, cursorMaterial);
    this.cursorHelper.position.y = 0.1;
    this.cursorHelper.visible = false;
    scene.add(this.cursorHelper);

    this.refreshWallCache();
    
    return this;
  }

  refreshWallCache() {
    if (!this.scene) return;
    this.wallMeshes = [];
    this.wallRecords = [];

    this.scene.traverse((object) => {
      if (object?.isMesh && object.userData?.type === 'wall') {
        const box = new THREE.Box3();
        box.setFromObject(object);

        const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const clonedMaterials = sourceMaterials.map((mat) => {
          if (!mat) return mat;
          const cloned = mat.clone();
          cloned.transparent = true;
          cloned.opacity = 1;
          cloned.depthWrite = true;
          cloned.needsUpdate = true;
          return cloned;
        });

        object.material = Array.isArray(object.material) ? clonedMaterials : clonedMaterials[0];
        this.wallMeshes.push(object);
        this.wallRecords.push({
          mesh: object,
          box,
          materials: clonedMaterials,
          opacity: 1,
        });
      }
    });
  }

  setFadeDistances(near = 1.25, far = 4.5) {
    this.fadeNear = Math.max(0.1, near);
    this.fadeFar = Math.max(this.fadeNear + 0.25, far);
  }

  getCachedWallCount() {
    return this.wallRecords.length;
  }

  _restoreAllWalls(immediate = true) {
    const alpha = immediate ? 1 : this.fadeLerp;
    for (const record of this.wallRecords) {
      record.opacity = THREE.MathUtils.lerp(record.opacity, 1, alpha);
      for (const mat of record.materials) {
        if (!mat) continue;
        mat.opacity = record.opacity;
        mat.transparent = true;
        mat.depthWrite = true;
      }
    }
  }

  updateFadeFromCamera(camera = this.camera) {
    if (!camera || this.wallRecords.length === 0) return;

    if (!this.enabled) {
      this._restoreAllWalls(false);
      return;
    }

    const cameraPos = camera.position;
    const distRange = this.fadeFar - this.fadeNear;

    for (const record of this.wallRecords) {
      const dist = record.box.distanceToPoint(cameraPos);
      let targetOpacity = record.opacity;
      if (dist < this.fadeNear) targetOpacity = this.minOpacity;
      else if (dist > this.fadeFar) targetOpacity = 1;

      record.opacity = THREE.MathUtils.lerp(record.opacity, targetOpacity, this.fadeLerp);

      for (const mat of record.materials) {
        if (!mat) continue;
        mat.opacity = record.opacity;
        mat.transparent = true;
        mat.depthWrite = true;
      }
    }
  }

  /**
   * Enable cutaway mode
   */
  enable(mode = 'x', position = 0) {
    this.enabled = true;
    this.cutDirection = mode;
    this.cutPosition.set(
      mode === 'x' ? position : this.cutPosition.x,
      mode === 'y' ? position : this.cutPosition.y,
      mode === 'z' ? position : this.cutPosition.z
    );
    this.refreshWallCache();
    
    this._setupClipping();
    this._updateVisuals();
    
    return { enabled: true, mode, position: this.cutPosition };
  }

  /**
   * Disable cutaway mode
   */
  disable() {
    this.enabled = false;
    this.cutDirection = 'x';
    this._restoreAllWalls(true);
    this._updateVisuals();
    
    return { enabled: false };
  }

  /**
   * Toggle cutaway
   */
  toggle() {
    if (this.enabled) {
      return this.disable();
    }
    return this.enable();
  }

  /**
   * Move cut plane
   */
  moveCut(x, y, z) {
    this.cutPosition.set(x, y, z);
    this._updateVisuals();
    return { cutPosition: this.cutPosition };
  }

  /**
   * Draw custom cut shape (freehand)
   */
  startCustomDraw() {
    this.customShape = [];
    this.enabled = true;
    this.cutDirection = 'custom';
    this._setupClipping();
    return { drawing: true, shape: [] };
  }

  /**
   * Add point to custom shape
   */
  addCustomPoint(x, z) {
    if (!this.customShape) return null;
    this.customShape.push({ x, z });
    this._updateCustomClipPlane();
    return { shape: this.customShape };
  }

  /**
   * Complete custom shape drawing
   */
  completeCustomDraw() {
    if (!this.customShape || this.customShape.length < 3) {
      return this.disable();
    }
    return { shape: this.customShape, completed: true };
  }

  /**
   * Hide cutaway visuals
   */
  hideVisuals() {
    if (this.gridHelper) this.gridHelper.visible = false;
    if (this.cursorHelper) this.cursorHelper.visible = false;
    if (this.clippingMask) this.clippingMask.visible = false;
    return { visualsHidden: true };
  }

  /**
   * Show cutaway visuals
   */
  showVisuals() {
    if (this.gridHelper) this.gridHelper.visible = true;
    if (this.cursorHelper) this.cursorHelper.visible = true;
    if (this.clippingMask) this.clippingMask.visible = true;
    return { visualsShown: true };
  }

  /**
   * Get cutaway state
   */
  getState() {
    return {
      enabled: this.enabled,
      mode: this.cutDirection,
      position: {
        x: this.cutPosition.x,
        y: this.cutPosition.y,
        z: this.cutPosition.z
      },
      clipPlanes: this.clipPlanes.map(p => ({
        normal: { x: p.normal.x, y: p.normal.y, z: p.normal.z },
        constant: p.constant
      }))
    };
  }

  /**
   * Setup clipping planes
   */
  _setupClipping() {
    this.clipPlanes = [];
    
    switch (this.cutDirection) {
      case 'x':
        this.clipPlanes.push(new THREE.Plane(new THREE.Vector3(1, 0, 0), -this.cutPosition.x));
        break;
      case 'y':
        this.clipPlanes.push(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.cutPosition.y));
        break;
      case 'z':
        this.clipPlanes.push(new THREE.Plane(new THREE.Vector3(0, 0, 1), -this.cutPosition.z));
        break;
      case 'custom':
        this._setupCustomClipPlanes();
        break;
      default:
        // Default to x plane cut
        this.clipPlanes.push(new THREE.Plane(new THREE.Vector3(1, 0, 0), -this.cutPosition.x));
        break;
    }
    
    this._applyClipping();
  }

  /**
   * Setup custom clip planes from shape
   */
  _setupCustomClipPlanes() {
    this.clipPlanes = [];
    
    if (!this.customShape || this.customShape.length < 3) return;
    
    // Create vertical clipping planes for each edge of the shape
    for (let i = 0; i < this.customShape.length; i++) {
      const p1 = this.customShape[i];
      const p2 = this.customShape[(i + 1) % this.customShape.length];
      
      // Calculate normal vector
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const normal = new THREE.Vector3(-dz, 0, dx).normalize();
      
      // Calculate plane constant
      const constant = normal.x * p1.x + normal.z * p1.z;
      
      this.clipPlanes.push(new THREE.Plane(normal, -constant));
    }
  }

  /**
   * Update custom clip plane
   */
  _updateCustomClipPlane() {
    if (!this.customShape || this.customShape.length < 3) return;
    
    // Update the last clip plane
    const i = this.customShape.length - 1;
    const p1 = this.customShape[i];
    const p2 = this.customShape[0];
    
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const normal = new THREE.Vector3(-dz, 0, dx).normalize();
    const constant = normal.x * p1.x + normal.z * p1.z;
    
    this.clipPlanes[0] = new THREE.Plane(normal, -constant);
    
    this._applyClipping();
  }

  /**
   * Remove clipping planes
   */
  _removeClipping() {
    this.clipPlanes = [];
    if (this.camera) {
      this.camera.clippingPlanes = [];
    }
    this._applyClipping();
  }

  /**
   * Apply clipping to scene
   */
  _applyClipping() {
    // Fade-only cutaway mode (no clipping plane swaps to avoid material churn and lag)
    return;
  }

  /**
   * Update visual indicators
   */
  _updateVisuals() {
    if (!this.gridHelper || !this.cursorHelper) return;
    
    this.gridHelper.position.set(this.cutPosition.x, 0, this.cutPosition.z);
    this.cursorHelper.position.set(this.cutPosition.x, 0.1, this.cutPosition.z);
    this.cursorHelper.position.y = 0.1;
    
    // Rotate grid based on cut direction
    if (this.cutDirection === 'x') {
      this.gridHelper.rotation.y = Math.PI / 2;
    } else if (this.cutDirection === 'z') {
      this.gridHelper.rotation.y = 0;
    } else if (this.cutDirection === 'y') {
      this.gridHelper.rotation.x = Math.PI / 2;
      this.gridHelper.position.y = this.cutPosition.y;
      this.cursorHelper.visible = false;
    } else {
      this.gridHelper.rotation.y = 0;
    }
    
    this.gridHelper.visible = this.enabled;
    this.cursorHelper.visible = this.enabled && this.cutDirection !== 'y';
  }

  /**
   * Clear cutaway
   */
  clear() {
    this.enabled = false;
    this.cutDirection = 'x';
    this.customShape = null;
    this.clipPlanes = [];
    
    this._removeClipping();
    this._updateVisuals();
    
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      this.gridHelper.material.dispose();
    }
    if (this.cursorHelper) {
      this.scene.remove(this.cursorHelper);
      this.cursorHelper.geometry.dispose();
      this.cursorHelper.material.dispose();
    }
    
    this.gridHelper = null;
    this.cursorHelper = null;
  }
}

export const wallCutaway = new WallCutaway();