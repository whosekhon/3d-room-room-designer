import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { useHouseStore } from '../store/HouseStore';
import { useFeatureFlags } from '../featureFlags';
import { getRoomAABB, snapRoomToPosition, doRoomsOverlap } from './SnapEngine';

const SCALE = 50;
const HANDLE_SIZE = 8;
const MIN_ROOM_SIZE = 1.6;

function worldToScreen(x, z, { panX, panY, zoom }) {
  return {
    x: x * SCALE * zoom + panX,
    y: z * SCALE * zoom + panY,
  };
}

function screenToWorld(screenX, screenY, { panX, panY, zoom }) {
  return {
    x: (screenX - panX) / (SCALE * zoom),
    z: (screenY - panY) / (SCALE * zoom),
  };
}

function isPointInAABB(world, aabb) {
  return world.x >= aabb.minX && world.x <= aabb.maxX && world.z >= aabb.minZ && world.z <= aabb.maxZ;
}

function getResizeHandles(aabb) {
  return [
    { id: 'nw', x: aabb.minX, z: aabb.minZ },
    { id: 'ne', x: aabb.maxX, z: aabb.minZ },
    { id: 'se', x: aabb.maxX, z: aabb.maxZ },
    { id: 'sw', x: aabb.minX, z: aabb.maxZ },
  ];
}

function roomFromAABB(baseRoom, aabb) {
  const width = Math.max(MIN_ROOM_SIZE, aabb.maxX - aabb.minX);
  const depth = Math.max(MIN_ROOM_SIZE, aabb.maxZ - aabb.minZ);
  return {
    ...baseRoom,
    x: aabb.minX + width / 2,
    z: aabb.minZ + depth / 2,
    width,
    depth,
    length: depth,
  };
}

function getGhostStatus(room, others) {
  const overlapping = others.some((r) => doRoomsOverlap(room, r));
  return overlapping ? 'overlap' : 'valid';
}

function drawGrid(ctx, width, height, viewport) {
  const gridSize = 1;
  const gridScreen = gridSize * SCALE * viewport.zoom;
  if (gridScreen < 12) return;

  const origin = screenToWorld(0, 0, viewport);
  const startX = Math.floor(origin.x / gridSize) * gridSize;
  const endX = startX + (width / (SCALE * viewport.zoom)) + gridSize * 2;
  const startZ = Math.floor(origin.z / gridSize) * gridSize;
  const endZ = startZ + (height / (SCALE * viewport.zoom)) + gridSize * 2;

  ctx.strokeStyle = '#e6e8ee';
  ctx.lineWidth = 1;
  ctx.beginPath();

  for (let x = startX; x < endX; x += gridSize) {
    const sx = worldToScreen(x, 0, viewport).x;
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, height);
  }

  for (let z = startZ; z < endZ; z += gridSize) {
    const sy = worldToScreen(0, z, viewport).y;
    ctx.moveTo(0, sy);
    ctx.lineTo(width, sy);
  }

  ctx.stroke();
}

function drawRoom(ctx, room, viewport, options = {}) {
  const aabb = getRoomAABB(room);
  const topLeft = worldToScreen(aabb.minX, aabb.minZ, viewport);
  const bottomRight = worldToScreen(aabb.maxX, aabb.maxZ, viewport);
  const width = bottomRight.x - topLeft.x;
  const height = bottomRight.y - topLeft.y;

  const isGhost = !!options.isGhost;
  const isSelected = !!options.isSelected;
  const ghostStatus = options.ghostStatus || 'valid';

  const fill = isGhost
    ? (ghostStatus === 'valid' ? 'rgba(16,185,129,0.28)' : 'rgba(239,68,68,0.28)')
    : (room.color || '#dbeafe');

  ctx.fillStyle = fill;
  ctx.fillRect(topLeft.x, topLeft.y, width, height);

  ctx.strokeStyle = isSelected ? '#2563eb' : (isGhost ? '#334155' : '#64748b');
  ctx.lineWidth = isSelected ? 2.5 : 1.5;
  ctx.strokeRect(topLeft.x, topLeft.y, width, height);

  const center = worldToScreen(room.x, room.z, viewport);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const label = room.name || 'Room';
  ctx.font = '600 12px Arial';
  const textW = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.fillRect(center.x - textW / 2, center.y - 22, textW, 18);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(label, center.x, center.y - 13);

  ctx.font = '11px Arial';
  ctx.fillStyle = '#334155';
  const dims = `${room.width.toFixed(1)}m × ${room.depth.toFixed(1)}m`;
  ctx.fillText(dims, center.x, center.y + 8);

  if (isSelected && !isGhost) {
    const handles = getResizeHandles(aabb);
    handles.forEach((h) => {
      const p = worldToScreen(h.x, h.z, viewport);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(p.x - HANDLE_SIZE / 2, p.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
      ctx.strokeRect(p.x - HANDLE_SIZE / 2, p.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
    });
  }
}

export default function Plan2D({ style }) {
  const flags = useFeatureFlags();

  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const rafRef = useRef(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 460, y: 320 });

  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [dragState, setDragState] = useState(null);
  const [resizeState, setResizeState] = useState(null);
  const [isPanning, setIsPanning] = useState(false);

  const [ghostRoom, setGhostRoom] = useState(null);
  const [ghostStatus, setGhostStatus] = useState('valid');

  const { levels, activeLevelId, addRoom, updateRoom } = useHouseStore();
  const activeLevel = useMemo(() => levels.find((l) => l.id === activeLevelId) || levels[0], [levels, activeLevelId]);
  const rooms = useMemo(() => (activeLevel?.rooms || []), [activeLevel]);

  const selectedRoom = useMemo(() => rooms.find((r) => r.id === selectedRoomId) || null, [rooms, selectedRoomId]);

  const viewport = useMemo(() => ({ panX: pan.x, panY: pan.y, zoom }), [pan, zoom]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawGrid(ctx, canvas.width, canvas.height, viewport);

    rooms.forEach((room) => {
      if (ghostRoom && ghostRoom.id === room.id) return;
      drawRoom(ctx, room, viewport, { isSelected: room.id === selectedRoomId });
    });

    if (ghostRoom) {
      drawRoom(ctx, ghostRoom, viewport, { isGhost: true, ghostStatus, isSelected: true });
    }
  }, [ghostRoom, ghostStatus, rooms, selectedRoomId, viewport]);

  useEffect(() => {
    const tick = () => {
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [draw]);

  useEffect(() => {
    const onResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    };

    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!selectedRoom) return;
      if (e.key.toLowerCase() === 'r') {
        updateRoom(activeLevel.id, {
          id: selectedRoom.id,
          rotation: Number(selectedRoom.rotation || 0) + Math.PI / 2,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRoom, activeLevel, updateRoom]);

  const pickResizeHandle = useCallback((room, world) => {
    const aabb = getRoomAABB(room);
    const handles = getResizeHandles(aabb);
    for (const handle of handles) {
      const p = worldToScreen(handle.x, handle.z, viewport);
      const pWorld = screenToWorld(p.x + HANDLE_SIZE / 2, p.y + HANDLE_SIZE / 2, viewport);
      const dx = Math.abs(world.x - pWorld.x);
      const dz = Math.abs(world.z - pWorld.z);
      if (dx < 0.25 && dz < 0.25) return { handle, aabb };
    }
    return null;
  }, [viewport]);

  const onMouseDown = useCallback((e) => {
    if (e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const world = screenToWorld(mouse.x, mouse.y, viewport);

    const hit = [...rooms].reverse().find((room) => isPointInAABB(world, getRoomAABB(room)));

    if (hit) {
      const resizePick = pickResizeHandle(hit, world);
      setSelectedRoomId(hit.id);

      if (resizePick) {
        setResizeState({
          roomId: hit.id,
          handleId: resizePick.handle.id,
          startAABB: resizePick.aabb,
          startMouse: mouse,
        });
        return;
      }

      setDragState({
        roomId: hit.id,
        startMouse: mouse,
        startRoom: { ...hit },
      });
      return;
    }

    setSelectedRoomId(null);
    setIsPanning(true);
    setDragState({ roomId: null, startMouse: mouse, panStart: { ...pan } });
  }, [viewport, rooms, pickResizeHandle, pan]);

  const onMouseMove = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouse = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    if (isPanning && dragState?.panStart) {
      const dx = mouse.x - dragState.startMouse.x;
      const dy = mouse.y - dragState.startMouse.y;
      setPan({ x: dragState.panStart.x + dx, y: dragState.panStart.y + dy });
      return;
    }

    if (dragState?.roomId && dragState.startRoom) {
      const currentWorld = screenToWorld(mouse.x, mouse.y, viewport);
      const startWorld = screenToWorld(dragState.startMouse.x, dragState.startMouse.y, viewport);
      const delta = { x: currentWorld.x - startWorld.x, z: currentWorld.z - startWorld.z };

      const draft = {
        ...dragState.startRoom,
        x: dragState.startRoom.x + delta.x,
        z: dragState.startRoom.z + delta.z,
      };

      const others = rooms.filter((r) => r.id !== draft.id);
      const snap = snapRoomToPosition(draft, others, {
        snapToEdges: true,
        snapToCorners: true,
        tolerance: 0.2,
      });

      const snapped = snap.snapped ? { ...draft, x: snap.position.x, z: snap.position.z } : draft;
      setGhostRoom(snapped);
      setGhostStatus(getGhostStatus(snapped, others));
      return;
    }

    if (resizeState?.roomId) {
      const room = rooms.find((r) => r.id === resizeState.roomId);
      if (!room) return;

      const world = screenToWorld(mouse.x, mouse.y, viewport);
      const aabb = { ...resizeState.startAABB };

      if (resizeState.handleId.includes('n')) aabb.minZ = world.z;
      if (resizeState.handleId.includes('s')) aabb.maxZ = world.z;
      if (resizeState.handleId.includes('w')) aabb.minX = world.x;
      if (resizeState.handleId.includes('e')) aabb.maxX = world.x;

      if (aabb.maxX < aabb.minX) {
        const t = aabb.maxX;
        aabb.maxX = aabb.minX;
        aabb.minX = t;
      }
      if (aabb.maxZ < aabb.minZ) {
        const t = aabb.maxZ;
        aabb.maxZ = aabb.minZ;
        aabb.minZ = t;
      }

      const draft = roomFromAABB(room, aabb);
      const others = rooms.filter((r) => r.id !== room.id);
      setGhostRoom(draft);
      setGhostStatus(getGhostStatus(draft, others));
    }
  }, [viewport, isPanning, dragState, rooms, resizeState]);

  const onMouseUp = useCallback(() => {
    if (dragState?.roomId && ghostRoom && ghostStatus === 'valid') {
      updateRoom(activeLevel.id, {
        id: ghostRoom.id,
        x: ghostRoom.x,
        z: ghostRoom.z,
      });
    }

    if (resizeState?.roomId && ghostRoom && ghostStatus === 'valid') {
      updateRoom(activeLevel.id, {
        id: ghostRoom.id,
        x: ghostRoom.x,
        z: ghostRoom.z,
        width: ghostRoom.width,
        depth: ghostRoom.depth,
        length: ghostRoom.depth,
      });
    }

    setIsPanning(false);
    setDragState(null);
    setResizeState(null);
    setGhostRoom(null);
    setGhostStatus('valid');
  }, [dragState, resizeState, ghostRoom, ghostStatus, updateRoom, activeLevel]);

  const onWheel = useCallback((e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const next = Math.min(4, Math.max(0.3, zoom - e.deltaY * 0.001));
    setZoom(next);
  }, [zoom]);

  if (!flags.enable2DPlan || !flags.enableHousePro) return null;

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: '#fff',
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: resizeState ? 'nwse-resize' : (dragState?.roomId ? 'grabbing' : (isPanning ? 'grab' : 'crosshair')),
        }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        onWheel={onWheel}
      />

      <div style={{ position: 'absolute', top: 10, right: 10, display: 'grid', gap: 6 }}>
        <button style={{ padding: '6px 10px' }} onClick={() => setZoom((z) => Math.min(4, z * 1.2))}>+</button>
        <button style={{ padding: '6px 10px' }} onClick={() => setZoom((z) => Math.max(0.3, z / 1.2))}>-</button>
        <button style={{ padding: '6px 10px' }} onClick={() => { setZoom(1); setPan({ x: 460, y: 320 }); }}>Reset</button>
        <button
          style={{ padding: '6px 10px' }}
          onClick={() => {
            if (!activeLevel?.id) return;
            const n = rooms.length + 1;
            addRoom(activeLevel.id, {
              name: `Room ${n}`,
              x: (n - 1) * 1.8,
              z: 0,
              width: 4,
              depth: 4,
            });
          }}
        >
          + Room
        </button>
      </div>

      <div style={{ position: 'absolute', bottom: 10, left: 10, background: 'rgba(255,255,255,0.92)', borderRadius: 6, padding: '8px 10px', fontSize: 12, lineHeight: 1.4 }}>
        <div><b>House Plan Editor</b></div>
        <div>Drag: Move room · Corner handle: Resize</div>
        <div>R: Rotate 90° · Ctrl+Wheel: Zoom</div>
        <div style={{ color: ghostStatus === 'overlap' ? '#dc2626' : '#334155' }}>
          {ghostStatus === 'overlap' ? 'Overlap blocked' : 'Snap + attach enabled'}
        </div>
      </div>
    </div>
  );
}

