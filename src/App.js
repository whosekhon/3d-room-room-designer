import React, { useEffect, useState } from 'react';
import ThreeScene from './ThreeScene';
import { isSafeMode, updateFeatureFlag, useFeatureFlags } from './featureFlags';
import { useHouseStore } from './store/HouseStore';
import { AuthProvider, useAuth } from './auth/AuthContext';
import AuthScreen from './auth/AuthScreen';
import VerifyEmail from './auth/VerifyEmail';
import { getHouseTemplateV2ById, isHouseTemplateV2 } from './templates/houseTemplatesV2';

const DEV_BUILD_STAMP = 'phase-a-2026-02-27T22:20Z';

function RouterLike() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[room-designer] build stamp=${DEV_BUILD_STAMP}`);
    }
  }, []);

  const path = window.location.pathname;
  if (path === '/verify' || path === '/verify-email') return <VerifyEmail />;
  return <MainGate />;
}

function MainGate() {
  const { user, ready } = useAuth();
  const flags = useFeatureFlags();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search || '');
    const mode = (params.get('mode') || 'room').toLowerCase();
    const isHouse = mode === 'house';

    updateFeatureFlag('enableHouseDesigner', isHouse);
    updateFeatureFlag('enableHouseStore', isHouse);
    updateFeatureFlag('enable2DPlan', isHouse);
    updateFeatureFlag('enableLevels', isHouse);
    updateFeatureFlag('enableStairs', isHouse);
    updateFeatureFlag('enableHousePro', isHouse);
    updateFeatureFlag('enableWalkthrough', isHouse);
    updateFeatureFlag('enableSmartWalls', isHouse);
    updateFeatureFlag('enableHouseTemplatesV2', isHouse);
    updateFeatureFlag('enableMaterialPresetsV2', isHouse);

    const templateId = params.get('template');
    if (templateId && isHouse) {
      const templateV2 = getHouseTemplateV2ById(templateId);
      if (isHouseTemplateV2(templateV2)) {
        useHouseStore.getState().loadTemplateV2(templateV2);
        localStorage.setItem('roomDesign', JSON.stringify(templateV2.data || {}));
        return;
      }
    }

    if (templateId) {
      try {
        const raw = localStorage.getItem('roomDesigner.selectedTemplate');
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.id === templateId && parsed.data) {
          localStorage.setItem('roomDesign', JSON.stringify(parsed.data));
          if (isHouse && String(parsed.data?.version || parsed?.version || '') === '2') {
            useHouseStore.getState().loadTemplateV2(parsed);
          }
        }
      } catch {
        // no-op
      }
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    if (flags.enableHouseDesigner || flags.enableHouseStore) {
      useHouseStore.getState().migrateLegacyData();
    }
  }, [user, flags.enableHouseDesigner, flags.enableHouseStore]);

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#dbeafe', background: '#0b1022' }}>
        <div style={{ fontSize: 14, opacity: 0.9 }}>Checking your session...</div>
      </div>
    );
  }
  if (!user) return <AuthScreen />;

  return <AppShell />;
}

function FeatureDebugToggle() {
  const flags = useFeatureFlags();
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
            }}
          />
          <span>{key}</span>
        </label>
      ))}
    </div>
  );
}

function AppShell() {
  const flags = useFeatureFlags();
  const [showRecoveryBanner, setShowRecoveryBanner] = useState(false);

  useEffect(() => {
    try {
      const recovered = sessionStorage.getItem('roomDesigner.recovered') === '1';
      if (recovered) {
        setShowRecoveryBanner(true);
        sessionStorage.removeItem('roomDesigner.recovered');
        sessionStorage.removeItem('roomDesigner.recovery.attempted');
        window.setTimeout(() => setShowRecoveryBanner(false), 5000);
      }
    } catch {
      // no-op
    }
  }, []);

  const forceLegacy = isSafeMode();
  
  // Baseline lock: when house designer is OFF, keep original behavior.
  if (forceLegacy || !flags.enableHouseDesigner) {
    return (
      <>
        {showRecoveryBanner && (
          <div style={{ position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 30000, background: '#065f46', color: 'white', padding: '8px 12px', borderRadius: 8, fontSize: 12 }}>
            Recovered from corrupted state
          </div>
        )}
        <ThreeScene />
        <FeatureDebugToggle />
      </>
    );
  }

  // House Designer ON: keep ThreeScene mounted and let it handle 2D/3D and HOUSE panel controls.
  return (
    <>
      {showRecoveryBanner && (
        <div style={{ position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 30000, background: '#065f46', color: 'white', padding: '8px 12px', borderRadius: 8, fontSize: 12 }}>
          Recovered from corrupted state
        </div>
      )}
      <ThreeScene />
      <FeatureDebugToggle />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RouterLike />
    </AuthProvider>
  );
}
