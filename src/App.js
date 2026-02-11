import React, { useEffect, useState } from 'react';
import ThreeScene from './ThreeScene';
import Plan2D from './plan/Plan2D';
import { getFeatureFlags, updateFeatureFlag } from './featureFlags';
import { useHouseStore } from './store/HouseStore';
import { AuthProvider, useAuth } from './auth/AuthContext';
import AuthScreen from './auth/AuthScreen';
import VerifyEmail from './auth/VerifyEmail';

function RouterLike() {
  const path = window.location.pathname;
  if (path === '/verify') return <VerifyEmail />;
  return <MainGate />;
}

function MainGate() {
  const { user, ready } = useAuth();

  useEffect(() => {
    if (!user) return;
    const flags = getFeatureFlags();
    if (flags.enableHouseStore) {
      useHouseStore.getState().migrateLegacyData();
    }
  }, [user]);

  if (!ready) return null;
  if (!user) return <AuthScreen />;

  return <AppShell />;
}

function FeatureDebugToggle() {
  const flags = getFeatureFlags();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') {
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!open) return null;

  return (
    <div style={{ position: 'fixed', top: 12, left: 12, zIndex: 20000, background: 'rgba(0,0,0,0.85)', color: '#fff', padding: 10, borderRadius: 8, fontSize: 12 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Feature Flags (Ctrl+Shift+F)</div>
      {Object.keys(flags).map((key) => (
        <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <input
            type="checkbox"
            checked={!!flags[key]}
            onChange={(e) => {
              updateFeatureFlag(key, e.target.checked);
              window.location.reload();
            }}
          />
          <span>{key}</span>
        </label>
      ))}
    </div>
  );
}

function AppShell() {
  const flags = getFeatureFlags();
  const [viewMode, setViewMode] = useState('3D');

  // Baseline OFF: old path stays untouched
  if (!flags.enable2DPlan) {
    return (
      <>
        <ThreeScene />
        <FeatureDebugToggle />
      </>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      {/* keep ThreeScene mounted */}
      <ThreeScene />

      {viewMode === '2D' && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 15000, background: '#fff' }}>
          <Plan2D />
        </div>
      )}

      <div style={{ position: 'fixed', top: 12, right: 12, zIndex: 20000, background: 'rgba(255,255,255,0.95)', borderRadius: 8, padding: 6, display: 'flex', gap: 6, boxShadow: '0 2px 12px rgba(0,0,0,0.2)' }}>
        <button onClick={() => setViewMode('3D')} style={{ padding: '8px 12px', borderRadius: 6, border: viewMode === '3D' ? '2px solid #007bff' : '1px solid #ddd', background: viewMode === '3D' ? '#007bff' : '#fff', color: viewMode === '3D' ? '#fff' : '#111' }}>3D View</button>
        <button onClick={() => setViewMode('2D')} style={{ padding: '8px 12px', borderRadius: 6, border: viewMode === '2D' ? '2px solid #007bff' : '1px solid #ddd', background: viewMode === '2D' ? '#007bff' : '#fff', color: viewMode === '2D' ? '#fff' : '#111' }}>2D Plan</button>
      </div>

      <FeatureDebugToggle />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RouterLike />
    </AuthProvider>
  );
}
