/**
 * Plan2D - 2D Plan View Component
 * 
 * Renders a 2D top-down view of rooms with:
 * - Grid background
 * - Room rectangles with labels
 * - Selection highlight
 * - Ghost preview (green = valid, red = overlap)
 * - Snap guides
 * - Pan and zoom
 * - Room dragging with snap
 * - Room rotation (key R)
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useHouseStore } from '../store/HouseStore';
import { getFeatureFlags } from '../featureFlags';
import {
  getRoomAABB,
  snapRoomToPosition,
  rotateRoom,
  getRoomCorners,
} from './SnapEngine';

// Scale: pixels per meter
const SCALE = 50;

/**
 * Convert world coordinates to screen coordinates
 */
export function worldToScreen(x, z, { panX, panY, zoom }) {
  return {
    x: x * SCALE * zoom + panX,
    y: z * SCALE * zoom + panY,
  };
}

/**
 * Convert screen coordinates to world coordinates
 */
export function screenToWorld(screenX, screenY, { panX, panY, zoom }) {
  return {
    x: (screenX - panX) / (SCALE * zoom),
    z: (screenY - panY) / (SCALE * zoom),
  };
}

/**
 * Draw a rounded rectangle
 */
function drawRoom(ctx, room, options = {}) {
  const { isSelected = false, isGhost = false, ghostStatus = 'valid' } = options;
  
  const corners = getRoomCorners(room);
  
  // Convert corners to screen coordinates
  const screenCorners = corners.map(c => worldToScreen(c.x, c.z, options));
  
  // Draw room body
  ctx.fillStyle = isGhost 
    ? (ghostStatus === 'valid' ? 'rgba(0, 255, 0, 0.3)' : 'rgba(255, 0, 0, 0.3)')
    : room.color || '#e0e0e0';
  
  if (screenCorners.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(screenCorners[0].x, screenCorners[0].y);
    for (let i = 1; i < screenCorners.length; i++) {
      ctx.lineTo(screenCorners[i].x, screenCorners[i].y);
    }
    ctx.closePath();
    ctx.fill();
  }
  
  // Draw border
  ctx.strokeStyle = isSelected ? '#007bff' : (isGhost ? 'rgba(0,0,0,0.5)' : '#666');
  ctx.lineWidth = isSelected ? 3 : 2;
  ctx.stroke();
  
  // Draw label
  if (!isGhost) {
    const labelPos = worldToScreen(room.x, room.z, options);
    ctx.fillStyle = '#333';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Draw a background for the label
    const label = room.name || 'Room';
    const textWidth = ctx.measureText(label).width;
    const padding = 4;
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillRect(labelPos.x - textWidth / 2 - padding, labelPos.y - 10, textWidth + padding * 2, 20);
    
    ctx.fillStyle = '#333';
    ctx.fillText(label, labelPos.x, labelPos.y);
  }
  
  // Draw rotation handle if selected
  if (isSelected && !isGhost) {
    const rotationHandlePos = worldToScreen(room.x + 1, room.z, options);
    ctx.fillStyle = '#ff0000';
    ctx.beginPath();
    ctx.arc(rotationHandlePos.x, rotationHandlePos.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw grid
 */
function drawGrid(ctx, width, height, options) {
  const zoom = options.zoom || 1;
  const gridSize = 2; // 2 meters
  const gridScreenSize = gridSize * SCALE * zoom;
  
  if (gridScreenSize < 10) return;
  
  ctx.strokeStyle = '#ddd';
  ctx.lineWidth = 1;
  
  // Calculate offset to keep grid centered on pan
  const origin = screenToWorld(0, 0, options);
  
  const startX = Math.floor(origin.x / gridSize) * gridSize;
  const endX = startX + (width / (SCALE * zoom)) + gridSize * 2;
  const startZ = Math.floor(origin.z / gridSize) * gridSize;
  const endZ = startZ + (height / (SCALE * zoom)) + gridSize * 2;
  
  ctx.beginPath();
  
  // Vertical lines
  for (let x = startX; x < endX; x += gridSize) {
    const screenX = worldToScreen(x, 0, options).x;
    ctx.moveTo(screenX, 0);
    ctx.lineTo(screenX, height);
  }
  
  // Horizontal lines
  for (let z = startZ; z < endZ; z += gridSize) {
    const screenY = worldToScreen(0, z, options).y;
    ctx.moveTo(0, screenY);
    ctx.lineTo(width, screenY);
  }
  
  ctx.stroke();
  
  // Draw axis markers
  ctx.strokeStyle = '#666';
  ctx.lineWidth = 2;
  
  // X axis
  const xAxisScreen = worldToScreen(0, 0, options);
  ctx.beginPath();
  ctx.moveTo(0, xAxisScreen.y);
  ctx.lineTo(width, xAxisScreen.y);
  ctx.stroke();
  
  // Z axis
  ctx.beginPath();
  ctx.moveTo(xAxisScreen.x, 0);
  ctx.lineTo(xAxisScreen.x, height);
  ctx.stroke();
}

export default function Plan2D({ style }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 400, y: 300 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState(null);
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [ghostRoom, setGhostRoom] = useState(null);
  const [snapPreview, setSnapPreview] = useState(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState(null);
  
  const flags = getFeatureFlags();
  const {
    levels,
    activeLevelId,
    addRoom,
    updateRoom,
  } = useHouseStore();
  
  const activeLevel = levels.find(l => l.id === activeLevelId) || levels[0];
  const rooms = activeLevel?.rooms || [];
  
  // Get selected room
  const selectedRoom = rooms.find(r => r.id === selectedRoomId);
  
  // Handle mouse down - start dragging room
  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0) return; // Left click only
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Convert to world coordinates
    const worldPos = screenToWorld(mouseX, mouseY, { panX: pan.x, panY: pan.y, zoom });
    
    // Check if clicked on a room
    let clickedRoom = null;
    for (const room of rooms) {
      const aabb = getRoomAABB(room);
      if (worldPos.x >= aabb.minX && worldPos.x <= aabb.maxX &&
          worldPos.z >= aabb.minZ && worldPos.z <= aabb.maxZ) {
        clickedRoom = room;
        break;
      }
    }
    
    if (clickedRoom) {
      setIsDragging(true);
      setDragStart({ mouseX, mouseY, room: clickedRoom });
      setSelectedRoomId(clickedRoom.id);
      setSnapPreview(null);
    } else {
      setIsPanning(true);
      setPanStart({ mouseX, mouseY });
      setSelectedRoomId(null);
    }
  }, [rooms, pan]);
  
  // Handle mouse move
  const handleMouseMove = useCallback((e) => {
    if (!canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    if (isPanning) {
      const dx = mouseX - panStart.mouseX;
      const dy = mouseY - panStart.mouseY;
      setPan({ x: pan.x + dx, y: pan.y + dy });
      setPanStart({ mouseX, mouseY });
      return;
    }
    
    if (isDragging && dragStart) {
      const worldPos = screenToWorld(mouseX, mouseY, { panX: pan.x, panY: pan.y, zoom });
      
      // Calculate movement delta
      const prevWorldPos = screenToWorld(dragStart.mouseX, dragStart.mouseY, { panX: pan.x, panY: pan.y, zoom });
      const delta = {
        x: worldPos.x - prevWorldPos.x,
        z: worldPos.z - prevWorldPos.z,
      };
      
      // Create ghost room with new position
      const ghost = {
        ...dragStart.room,
        x: dragStart.room.x + delta.x,
        z: dragStart.room.z + delta.z,
      };
      
      setGhostRoom(ghost);
      
      // Calculate snap
      const snapResult = snapRoomToPosition(
        ghost,
        rooms.filter(r => r.id !== ghost.id),
        { snapToEdges: flags.enableRoomSnap, snapToCorners: flags.enableRoomSnap }
      );
      
      if (snapResult.snapped) {
        setSnapPreview({
          position: snapResult.position,
          connection: snapResult.connectionCandidate,
        });
      } else {
        setSnapPreview(null);
      }
    }
  }, [isDragging, isPanning, dragStart, pan, zoom, rooms, flags.enableRoomSnap]);
  
  // Handle mouse up
  const handleMouseUp = useCallback((e) => {
    if (isDragging && dragStart && ghostRoom) {
      // Commit the move
      const snapResult = snapRoomToPosition(
        ghostRoom,
        rooms.filter(r => r.id !== ghostRoom.id),
        { snapToEdges: flags.enableRoomSnap, snapToCorners: flags.enableRoomSnap }
      );
      
      if (!snapResult.isOverlapping) {
        const finalPos = snapResult.snapped ? snapResult.position : { x: ghostRoom.x, z: ghostRoom.z };
        // Valid move - commit to store
        updateRoom(activeLevel.id, {
          id: ghostRoom.id,
          x: finalPos.x,
          z: finalPos.z,
        });
      }
    }
    
    setIsDragging(false);
    setIsPanning(false);
    setDragStart(null);
    setPanStart(null);
    setGhostRoom(null);
    setSnapPreview(null);
  }, [isDragging, dragStart, ghostRoom, rooms, activeLevel, updateRoom, flags.enableRoomSnap]);
  
  // Handle wheel zoom
  const handleWheel = useCallback((e) => {
    if (!e.ctrlKey) return;
    
    e.preventDefault();
    
    const zoomSensitivity = 0.001;
    const newZoom = Math.min(Math.max(zoom - e.deltaY * zoomSensitivity, 0.25), 4);
    setZoom(newZoom);
  }, [zoom]);
  
  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'r' || e.key === 'R') {
        if (selectedRoom) {
          const rotated = rotateRoom(selectedRoom, Math.PI / 2);
          updateRoom(activeLevel.id, {
            id: selectedRoom.id,
            rotation: rotated.rotation,
          });
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedRoom, activeLevel, updateRoom]);
  
  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    
    // Clear canvas
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    
    // Draw grid
    drawGrid(ctx, width, height, { panX: pan.x, panY: pan.y, zoom });
    
    // Draw rooms
    rooms.forEach(room => {
      const isSelected = room.id === selectedRoomId;
      
      // Draw regular room
      if (room.id !== ghostRoom?.id) {
        drawRoom(ctx, room, {
          isSelected,
          panX: pan.x,
          panY: pan.y,
          zoom,
        });
      }
    });
    
    // Draw ghost room
    if (ghostRoom) {
      const snapResult = snapRoomToPosition(
        ghostRoom,
        rooms.filter(r => r.id !== ghostRoom.id),
        { snapToEdges: flags.enableRoomSnap, snapToCorners: flags.enableRoomSnap }
      );
      const ghostStatus = snapResult.isOverlapping ? 'overlap' : 'valid';
      
      drawRoom(ctx, ghostRoom, {
        isGhost: true,
        ghostStatus,
        panX: pan.x,
        panY: pan.y,
        zoom,
      });
      
      // Draw snap preview
      if (snapPreview && snapPreview.position) {
        ctx.strokeStyle = '#00ff00';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 2;
        
        // Draw a small marker at the snapped position
        const pos = worldToScreen(snapPreview.position.x, snapPreview.position.z, {
          panX: pan.x,
          panY: pan.y,
          zoom,
        });
        
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 5, 0, Math.PI * 2);
        ctx.stroke();
        
        ctx.setLineDash([]);
      }
    }
    
    // Draw selection highlight
    if (selectedRoom && !ghostRoom) {
      const corners = getRoomCorners(selectedRoom);
      const screenCorners = corners.map(c => worldToScreen(c.x, c.z, { panX: pan.x, panY: pan.y, zoom }));
      
      ctx.strokeStyle = '#007bff';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.min(...screenCorners.map(c => c.x)),
        Math.min(...screenCorners.map(c => c.y)),
        Math.max(...screenCorners.map(c => c.x)) - Math.min(...screenCorners.map(c => c.x)),
        Math.max(...screenCorners.map(c => c.y)) - Math.min(...screenCorners.map(c => c.y))
      );
    }
  }, [rooms, selectedRoomId, ghostRoom, snapPreview, pan, zoom, flags.enableRoomSnap]);
  
  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && canvasRef.current) {
        canvasRef.current.width = containerRef.current.clientWidth;
        canvasRef.current.height = containerRef.current.clientHeight;
      }
    };
    
    window.addEventListener('resize', handleResize);
    handleResize();
    
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!flags.enable2DPlan) return null;
  
  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        position: 'relative',
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          cursor: isPanning ? 'grab' : (isDragging ? 'grabbing' : 'crosshair'),
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      />
      
      {/* Zoom controls */}
      <div style={{
        position: 'absolute',
        top: 10,
        right: 10,
        background: 'rgba(255, 255, 255, 0.9)',
        borderRadius: 4,
        padding: '5px',
        display: 'flex',
        gap: '5px',
        flexDirection: 'column',
      }}>
        <button
          onClick={() => setZoom(z => Math.min(z * 1.2, 4))}
          style={{ padding: '5px 10px' }}
        >
          +
        </button>
        <button
          onClick={() => setZoom(z => Math.max(z / 1.2, 0.25))}
          style={{ padding: '5px 10px' }}
        >
          -
        </button>
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 400, y: 300 });
          }}
          style={{ padding: '5px 10px' }}
        >
          Reset
        </button>
        <button
          onClick={() => {
            if (!activeLevel?.id) return;
            addRoom(activeLevel.id, {
              x: rooms.length * 1.5,
              z: rooms.length * 1.5,
              width: 5,
              depth: 5,
              name: `Room ${rooms.length + 1}`,
            });
          }}
          style={{ padding: '5px 10px' }}
        >
          + Room
        </button>
      </div>
      
      {/* Info overlay */}
      <div style={{
        position: 'absolute',
        bottom: 10,
        left: 10,
        background: 'rgba(255, 255, 255, 0.9)',
        padding: '10px',
        borderRadius: 4,
        fontSize: '12px',
      }}>
        <strong>2D Plan View</strong>
        <ul style={{ margin: '5px 0', paddingLeft: '20px' }}>
          <li>Drag room to move</li>
          <li>R = Rotate room 90°</li>
          <li>Ctrl+Wheel to zoom</li>
          <li>Drag empty space to pan</li>
        </ul>
      </div>
    </div>
  );
}