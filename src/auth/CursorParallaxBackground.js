import React, { useEffect, useRef, useState } from 'react';
import styles from './AuthUI.module.css';

const BLOB_DEPTHS = [18, 28, 22, 14];

function clamp01(value) {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export default function CursorParallaxBackground() {
  const rootRef = useRef(null);
  const blobRefs = useRef([]);
  const frameRef = useRef(null);
  const startedAtRef = useRef(0);
  const targetRef = useRef({ x: 0.5, y: 0.5 });
  const currentRef = useRef({ x: 0.5, y: 0.5 });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReducedMotion(media.matches);
    handleChange();

    if (media.addEventListener) {
      media.addEventListener('change', handleChange);
      return () => media.removeEventListener('change', handleChange);
    }

    media.addListener(handleChange);
    return () => media.removeListener(handleChange);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    if (reducedMotion) {
      root.style.setProperty('--mx', '50%');
      root.style.setProperty('--my', '50%');
      blobRefs.current.forEach((blob) => {
        if (blob) blob.style.transform = 'translate3d(0, 0, 0)';
      });
      return undefined;
    }

    const onPointerMove = (event) => {
      const nextX = clamp01(event.clientX / window.innerWidth);
      const nextY = clamp01(event.clientY / window.innerHeight);
      targetRef.current = { x: nextX, y: nextY };
    };

    const onPointerLeave = () => {
      targetRef.current = { x: 0.5, y: 0.5 };
    };

    startedAtRef.current = performance.now();

    const tick = (now) => {
      const elapsed = now - startedAtRef.current;
      const target = targetRef.current;
      const current = currentRef.current;

      current.x += (target.x - current.x) * 0.08;
      current.y += (target.y - current.y) * 0.08;

      root.style.setProperty('--mx', `${(current.x * 100).toFixed(2)}%`);
      root.style.setProperty('--my', `${(current.y * 100).toFixed(2)}%`);

      const offsetX = current.x - 0.5;
      const offsetY = current.y - 0.5;

      blobRefs.current.forEach((blob, index) => {
        if (!blob) return;
        const depth = BLOB_DEPTHS[index] ?? 16;
        const idleX = Math.sin(elapsed / (4200 + index * 700) + index) * (8 + index * 1.5);
        const idleY = Math.cos(elapsed / (5000 + index * 850) + index * 0.6) * (7 + index * 1.5);
        const x = offsetX * depth * 2 + idleX;
        const y = offsetY * depth * 2 + idleY;
        blob.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      });

      frameRef.current = window.requestAnimationFrame(tick);
    };

    frameRef.current = window.requestAnimationFrame(tick);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      if (frameRef.current) {
        window.cancelAnimationFrame(frameRef.current);
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [reducedMotion]);

  return (
    <div className={styles.liveBackground} aria-hidden="true" ref={rootRef}>
      <div className={styles.cursorGlow} />
      <div className={`${styles.liveBlob} ${styles.liveBlob1}`} ref={(node) => { blobRefs.current[0] = node; }} />
      <div className={`${styles.liveBlob} ${styles.liveBlob2}`} ref={(node) => { blobRefs.current[1] = node; }} />
      <div className={`${styles.liveBlob} ${styles.liveBlob3}`} ref={(node) => { blobRefs.current[2] = node; }} />
      <div className={`${styles.liveBlob} ${styles.liveBlob4}`} ref={(node) => { blobRefs.current[3] = node; }} />
      <div className={styles.bgNoise} />
    </div>
  );
}