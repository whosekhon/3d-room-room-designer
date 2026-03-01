/**
 * CameraTools.js
 * 
 * Provides camera control utilities for the 3D scene including orbit, zoom,
 * fit to view, and animation features.
 */

import * as THREE from 'three';

export class CameraTools {
  constructor() {
    this.cameraRef = null;
    this.controlsRef = null;
    this.glRef = null;
    this.enabled = true;
    this.activeAnimationFrame = null;
    this.focalPoint = new THREE.Vector3(0, 0, 0);
    this.minDistance = 1;
    this.maxDistance = 100;
    this.isTransformDraggingRef = null;
  }

  /**
   * Initialize camera tools with scene camera and renderer
   */
  init({ cameraRef, controlsRef, glRef, isTransformDraggingRef } = {}) {
    if (cameraRef) this.cameraRef = cameraRef;
    if (controlsRef) this.controlsRef = controlsRef;
    if (glRef) this.glRef = glRef;
    if (isTransformDraggingRef) this.isTransformDraggingRef = isTransformDraggingRef;
    return this;
  }

  _getCamera() {
    return this.cameraRef?.current || null;
  }

  _getControls() {
    return this.controlsRef?.current || null;
  }

  _isTransformDragging() {
    return !!this.isTransformDraggingRef?.current;
  }

  /**
   * Set camera position and look at a point
   */
  setCameraPosition(position, lookAt) {
    const camera = this._getCamera();
    if (!camera) return null;

    camera.position.set(position.x, position.y, position.z);
    const controls = this._getControls();

    if (lookAt) {
      if (controls) {
        controls.target.set(lookAt.x, lookAt.y, lookAt.z);
        controls.update();
      } else {
        camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
      }
    }
    this.focalPoint = new THREE.Vector3(lookAt?.x || 0, lookAt?.y || 0, lookAt?.z || 0);
    return { position: camera.position, focalPoint: this.focalPoint };
  }

  /**
   * Orbit camera around a point
   */
  orbit(azimuth, elevation, distance, lookAt = { x: 0, y: 0, z: 0 }) {
    const camera = this._getCamera();
    if (!camera) return null;

    const x = lookAt.x + distance * Math.sin(elevation) * Math.cos(azimuth);
    const y = lookAt.y + distance * Math.cos(elevation);
    const z = lookAt.z + distance * Math.sin(elevation) * Math.sin(azimuth);
    
    camera.position.set(x, y, z);
    const controls = this._getControls();
    if (controls) {
      controls.target.set(lookAt.x, lookAt.y, lookAt.z);
      controls.update();
    } else {
      camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
    }
    this.focalPoint = new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z);
    
    return { position: camera.position };
  }

  /**
   * Zoom to fit all objects in view
   */
  fitToView(objects, padding = 1.2) {
    const camera = this._getCamera();
    if (!camera) return null;
    if (!objects || objects.length === 0) return null;
    
    const box = new THREE.Box3();
    objects.forEach(obj => {
      if (obj.visible) {
        box.expandByObject(obj);
      }
    });
    
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    
    // Calculate distance based onFOV and bounding box size
    const fov = (camera.fov * Math.PI) / 180;
    const distance = (size.length() / 2) * padding / Math.tan(fov / 2);
    
    // Position camera above and in front of the object
    const position = {
      x: center.x + distance * 0.5,
      y: center.y + distance * 0.5,
      z: center.z + distance * 0.5
    };
    
    this.setCameraPosition(position, center);
    
    return { center, distance };
  }

  /**
   * Smoothly animate camera to a new position
   */
  animateTo(targetPosition, targetLookAt = null, duration = 1000, easing = 'easeInOutQuad') {
    return new Promise((resolve) => {
      const camera = this._getCamera();
      if (!camera) {
        resolve({ success: false, reason: 'camera-not-ready' });
        return;
      }
      const startPos = camera.position.clone();
      const startLookAt = this.focalPoint.clone();
      const endLookAt = targetLookAt ? new THREE.Vector3(targetLookAt.x, targetLookAt.y, targetLookAt.z) : startLookAt;
      const controls = this._getControls();
      
      const startTime = performance.now();
      if (this.activeAnimationFrame) {
        cancelAnimationFrame(this.activeAnimationFrame);
        this.activeAnimationFrame = null;
      }
      
      const animate = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easedProgress = this._easing[easing](progress);
        
        // Interpolate position
        camera.position.lerpVectors(startPos, targetPosition, easedProgress);
        
        // Interpolate look at
        this.focalPoint.lerpVectors(startLookAt, endLookAt, easedProgress);
        if (controls) {
          controls.target.copy(this.focalPoint);
          controls.update();
        } else {
          camera.lookAt(this.focalPoint);
        }
        
        if (progress < 1) {
          this.activeAnimationFrame = requestAnimationFrame(animate);
        } else {
          if (controls) {
            controls.target.copy(this.focalPoint);
            controls.update();
          } else {
            camera.lookAt(this.focalPoint);
          }
          this.activeAnimationFrame = null;
          resolve({ success: true, position: camera.position });
        }
      };
      
      this.activeAnimationFrame = requestAnimationFrame(animate);
    });
  }

  /**
   * Quick snap to predefined view
   */
  snapToView(viewType) {
    if (!this._getCamera()) return { success: false, reason: 'camera-not-ready' };
    if (this._isTransformDragging()) return { success: false, reason: 'transform-dragging' };

    const controls = this._getControls();
    const lookAt = controls
      ? { x: controls.target.x, y: controls.target.y, z: controls.target.z }
      : { x: this.focalPoint.x, y: this.focalPoint.y, z: this.focalPoint.z };

    const camera = this._getCamera();
    const dist = Math.max(this.minDistance, Math.min(this.maxDistance, camera.position.distanceTo(new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z)) || 25));
    
    const views = {
      iso: new THREE.Vector3(1, 0.85, 1).normalize(),
      top: new THREE.Vector3(0, 1, 0),
      front: new THREE.Vector3(0, 0.2, 1).normalize(),
      left: new THREE.Vector3(-1, 0.2, 0).normalize(),
      right: new THREE.Vector3(1, 0.2, 0).normalize(),
    };
    
    const direction = views[viewType] || views.iso;
    const targetPosition = new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z).addScaledVector(direction, dist);

    this.animateTo(targetPosition, lookAt, 450, 'easeInOutCubic');
    
    return { success: true, position: targetPosition, lookAt };
  }

  /**
   * Get camera state
   */
  getCameraState() {
    const camera = this._getCamera();
    if (!camera) return null;
    return {
      position: {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z
      },
      lookAt: {
        x: this.focalPoint.x,
        y: this.focalPoint.y,
        z: this.focalPoint.z
      }
    };
  }

  /**
   * Save current camera view
   */
  saveView(name) {
    const state = this.getCameraState();
    if (!state) return null;
    const views = JSON.parse(localStorage.getItem('roomDesigner.cameraViews') || '{}');
    views[name] = state;
    localStorage.setItem('roomDesigner.cameraViews', JSON.stringify(views));
    return { name, state };
  }

  /**
   * Load a saved camera view
   */
  loadView(name) {
    const views = JSON.parse(localStorage.getItem('roomDesigner.cameraViews') || '{}');
    const state = views[name];
    if (state) {
      this.setCameraPosition(state.position, state.lookAt);
    }
    return state;
  }

  /**
   * Reset camera to default position
   */
  reset() {
    this.snapToView('iso');
  }

  // Easing functions
  _easing = {
    linear: (t) => t,
    easeInOutQuad: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    easeInOutCubic: (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    easeOutExpo: (t) => t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
  };
}

export const cameraTools = new CameraTools();