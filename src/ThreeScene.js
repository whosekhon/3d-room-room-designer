import * as THREE from "three";
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import {
  OrbitControls,
  TransformControls,
  Text,
  Environment,
  ContactShadows
} from "@react-three/drei";
import { EffectComposer, Bloom, SSAO, Vignette, ToneMapping } from "@react-three/postprocessing";
import {
  Table, Chair, Wardrobe, Bed, Window, Door, Sofa, Bookshelf,
  Curtain, Rug, Art, Lamp, CeilingLight, Plant, TV, Mirror, Console, Ottoman, Nightstand,
  Desk, Bench, Stool, Laptop
} from "./Furniture";
import AIAssistant from "./AIAssistant";
import { useAuth } from "./auth/AuthContext";
import { THEME, BUTTON_STYLES } from "./theme";
import { JellyPanel } from "./JellyPanel";
import { updateFeatureFlag, useFeatureFlags } from "./featureFlags";
import Plan2D from "./plan/Plan2D";
import { useHouseStore } from "./store/HouseStore";
import { logExperience } from "./ai/experienceLogger";
import { qualityManager } from "./render/QualityManager";
import { lightingRig } from "./render/LightingRig";
import { materialLibrary } from "./render/MaterialLibrary";
import { cameraTools } from "./render/CameraTools";
import { wallCutaway } from "./render/WallCutaway";

/* ---------------- Error Boundary ---------------- */
const ErrorBoundary = ({ children }) => {
  const [hasError, setHasError] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const handleError = (err) => {
      console.error("3D Scene Error:", err);
      setHasError(true);
      setError(err?.message || "Unknown error");
    };
    window.addEventListener("error", handleError);
    return () => window.removeEventListener("error", handleError);
  }, []);

  if (hasError) {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "white",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 10000,
        }}
      >
        <div style={{ textAlign: "center", padding: 20 }}>
          <h2>Something went wrong</h2>
          <p>{error}</p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 20px",
              background: "#667eea",
              color: "white",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontWeight: 900,
            }}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }

  return children;
};

/* ---------------- Helpers for Wardrobe Builder ---------------- */
function toInt(v, fallback = 0) {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : fallback;
}

function parseWidthsMm(text) {
  if (!text?.trim()) return null;
  const parts = text
    .split(/[,\s]+/)
    .map((p) => toInt(p, NaN))
    .filter((n) => Number.isFinite(n) && n > 0);
  return parts.length ? parts : null;
}

/* ---------------- Wardrobe Builder Modal (ALL INSIDE THIS FILE) ---------------- */
function WardrobeBuilderModal({ open, onClose, onCreate, roomDimensions, designMode }) {
  const [doorType, setDoorType] = useState("sliding"); // hinged | sliding
  const [hasDrawers, setHasDrawers] = useState(true);
  const [hasHangers, setHasHangers] = useState(true);
  const [hasShelves, setHasShelves] = useState(true);

  // ✅ NEW: shelves per cabinet (needed for cut list)
  const [shelvesPerCabinet, setShelvesPerCabinet] = useState(3);

  const [boardThicknessMm, setBoardThicknessMm] = useState(18);

  const [openingWidthMm, setOpeningWidthMm] = useState(2000);
  const [openingHeightMm, setOpeningHeightMm] = useState(2400);

  // carcass depth (mm). If hangers => min 600 carcass, ~620 overall with doors.
  const [carcassDepthMm, setCarcassDepthMm] = useState(600);

  const [baseMm, setBaseMm] = useState(70);
  const [topFillerMm, setTopFillerMm] = useState(50);

  const [leftGapMm, setLeftGapMm] = useState(10);
  const [rightGapMm, setRightGapMm] = useState(10);

  // between-walls | left-open | right-open | freestanding
  const [installType, setInstallType] = useState("between-walls");

  const [cabinetCount, setCabinetCount] = useState(2);
  const [equalWidths, setEqualWidths] = useState(true);
  const [customWidthsText, setCustomWidthsText] = useState("");

  const computed = useMemo(() => {
    const W = toInt(openingWidthMm);
    const H = toInt(openingHeightMm);
    const base = toInt(baseMm);
    const top = toInt(topFillerMm);
    const lg = toInt(leftGapMm);
    const rg = toInt(rightGapMm);

    const thickness = toInt(boardThicknessMm);
    const doorAllowance = 20; // mm
    const depthCarcass = toInt(carcassDepthMm);
    const minCarcassForHanger = 600;

    const overallDepthMm = depthCarcass + doorAllowance;

    const endPanels =
      installType === "freestanding"
        ? 2
        : installType === "left-open" || installType === "right-open"
          ? 1
          : 0;

    // usable width for cabinets only (not counting gaps, not counting end panels thickness)
    const usableWidthMm = W - lg - rg - endPanels * thickness;

    const cabinetHeightMm = H - base - top;

    let widths = null;
    const custom = parseWidthsMm(customWidthsText);

    if (!equalWidths && custom) {
      widths = custom;
    } else {
      const n = Math.max(1, toInt(cabinetCount, 1));
      const each = Math.floor(usableWidthMm / n);
      widths = Array.from({ length: n }, () => each);
      let rem = usableWidthMm - each * n;
      for (let i = 0; i < widths.length && rem > 0; i++, rem--) widths[i] += 1;
    }

    const errors = [];

    if (W <= 0 || H <= 0) errors.push("Opening width/height must be > 0.");
    if (base < 70) errors.push("Base height must be at least 70mm.");
    if (top < 50) errors.push("Top filler must be at least 50mm.");
    if (cabinetHeightMm <= 0) errors.push("Cabinet height becomes <= 0. Increase opening height or reduce base/top filler.");
    if (usableWidthMm <= 0) errors.push("Usable width becomes <= 0. Reduce gaps/end panels or increase opening width.");

    if (hasHangers && depthCarcass < minCarcassForHanger) {
      errors.push("For hangers, carcass depth must be at least 600mm (overall depth ≈ 620mm with doors).");
    }

    const minCabinetWidth = 400;
    widths.forEach((w, i) => {
      if (w < minCabinetWidth) errors.push(`Cabinet ${i + 1} width is ${w} mm(< 400mm).`);
      if (w - 2 * thickness <= 0) errors.push(`Cabinet ${i + 1} internal width becomes <= 0.`);
    });

    if (!equalWidths && custom) {
      const sum = custom.reduce((a, b) => a + b, 0);
      if (sum !== usableWidthMm) {
        errors.push(`Custom widths sum is ${sum}mm but usable width is ${usableWidthMm} mm.Make them match exactly.`);
      }
    }

    // Fit into room check (we place cabinets as a single run)
    if (roomDimensions?.width && roomDimensions?.depth) {
      const roomWmm = Math.floor(roomDimensions.width * 1000);
      const roomDmm = Math.floor(roomDimensions.depth * 1000);

      // cabinets run width is sum(widths) (usableWidthMm)
      if (usableWidthMm > roomWmm - 100) {
        errors.push(
          `Wardrobe run width(${usableWidthMm}mm) is too big for room width(~${roomWmm}mm).Reduce opening width or use bigger room.`
        );
      }

      if (overallDepthMm > roomDmm - 100) {
        errors.push(
          `Wardrobe depth(${overallDepthMm}mm) is too deep for room depth(~${roomDmm}mm).Reduce depth or use bigger room.`
        );
      }
    }

    return {
      thickness,
      depthCarcass,
      doorAllowance,
      overallDepthMm,
      endPanels,
      usableWidthMm,
      cabinetHeightMm,
      widths,
      errors,
    };
  }, [
    openingWidthMm,
    openingHeightMm,
    baseMm,
    topFillerMm,
    leftGapMm,
    rightGapMm,
    carcassDepthMm,
    cabinetCount,
    equalWidths,
    customWidthsText,
    boardThicknessMm,
    installType,
    hasHangers,
    roomDimensions,
  ]);

  // ✅ NEW: CUT LIST
  const cutList = useMemo(() => {
    const t = computed.thickness;
    const h = computed.cabinetHeightMm;
    const d = computed.depthCarcass;

    const shelvesN = hasShelves ? Math.max(0, toInt(shelvesPerCabinet, 3)) : 0;

    const perCabinet = computed.widths.map((cabW, i) => {
      const internalW = cabW - 2 * t;
      const backH = h - 2 * t;

      const pieces = [
        { part: "Upright (side panel)", qty: 2, a: h, b: d, note: "Height × Depth" },
        { part: "Top panel", qty: 1, a: internalW, b: d, note: "Between uprights" },
        { part: "Bottom panel", qty: 1, a: internalW, b: d, note: "Between uprights" },
        { part: "Back panel", qty: 1, a: internalW, b: backH, note: "Inside carcass" },
      ];

      if (hasShelves && shelvesN > 0) {
        pieces.push({ part: "Shelf", qty: shelvesN, a: internalW, b: d, note: "Width × Depth" });
      }
      if (hasHangers) {
        pieces.push({ part: "Hanger rail (length)", qty: 1, a: internalW, b: null, note: "Length only" });
      }

      return { cabinetIndex: i + 1, cabinetWidthMm: cabW, internalWidthMm: internalW, pieces };
    });

    const totalsMap = new Map();
    for (const c of perCabinet) {
      for (const p of c.pieces) {
        const key = `${p.part}| ${p.a}| ${p.b ?? ""} `;
        const prev = totalsMap.get(key) || { part: p.part, qty: 0, a: p.a, b: p.b };
        prev.qty += p.qty;
        totalsMap.set(key, prev);
      }
    }
    const totals = Array.from(totalsMap.values()).sort((x, y) => x.part.localeCompare(y.part));

    return { perCabinet, totals };
  }, [computed, hasShelves, hasHangers, shelvesPerCabinet]);

  if (!open) return null;

  const canCreate = computed.errors.length === 0;

  // ✅ NEW: copy cut list
  const copyCutList = async () => {
    const lines = [];
    lines.push(`Wardrobe Cut List(mm)`);
    lines.push(`Thickness: ${computed.thickness} mm`);
    lines.push(`Cabinet height: ${computed.cabinetHeightMm} mm`);
    lines.push(`Carcass depth: ${computed.depthCarcass} mm(overall ≈ ${computed.overallDepthMm}mm)`);
    lines.push("");

    for (const c of cutList.perCabinet) {
      lines.push(`Cabinet #${c.cabinetIndex} — ${c.cabinetWidthMm} mm(internal ${c.internalWidthMm}mm)`);
      for (const p of c.pieces) {
        const size = p.b == null ? `${p.a} mm` : `${p.a} × ${p.b} mm`;
        lines.push(`- ${p.part} ×${p.qty}: ${size} `);
      }
      lines.push("");
    }

    lines.push("TOTALS");
    for (const t of cutList.totals) {
      const size = t.b == null ? `${t.a} mm` : `${t.a} × ${t.b} mm`;
      lines.push(`- ${t.part} ×${t.qty}: ${size} `);
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      alert("Cut list copied ✅");
    } catch {
      alert("Copy failed (browser blocked clipboard).");
    }
  };

  const createWardrobes = () => {
    if (!canCreate) return;

    const y = designMode === "floorplan" ? 0.03 : 0;

    const widthsM = computed.widths.map((w) => w / 1000);
    const heightM = computed.cabinetHeightMm / 1000;
    const depthM = computed.overallDepthMm / 1000;

    const totalWidthM = widthsM.reduce((a, b) => a + b, 0);

    const roomD = roomDimensions?.depth ?? 10;

    // place along back wall
    const margin = 0.05;
    const z = -roomD / 2 + depthM / 2 + margin;

    // center the run
    let xCursor = -totalWidthM / 2;

    const items = widthsM.map((wM, i) => {
      xCursor += wM / 2;

      const item = {
        id: Date.now() + i,
        type: "wardrobe",
        dimensions: { width: wM, height: heightM, depth: depthM },
        position: [xCursor, y, z],
        meta: {
          unit: "mm",
          doorType,
          hasDrawers,
          hasHangers,
          hasShelves,
          shelvesPerCabinet: hasShelves ? Math.max(0, toInt(shelvesPerCabinet, 3)) : 0,
          boardThicknessMm: toInt(boardThicknessMm),
          openingWidthMm: toInt(openingWidthMm),
          openingHeightMm: toInt(openingHeightMm),
          carcassDepthMm: toInt(carcassDepthMm),
          doorAllowanceMm: computed.doorAllowance,
          baseMm: toInt(baseMm),
          topFillerMm: toInt(topFillerMm),
          leftGapMm: toInt(leftGapMm),
          rightGapMm: toInt(rightGapMm),
          installType,
          endPanels: computed.endPanels,
          cabinetIndex: i + 1,
          cabinetWidthMm: computed.widths[i],
          cabinetHeightMm: computed.cabinetHeightMm,
          internalWidthMm: computed.widths[i] - 2 * computed.thickness,
          overallDepthMm: computed.overallDepthMm,
          note: "Cabinets only (fillers/base/end panels are calculated but not modeled as separate geometry yet).",
        },
      };

      xCursor += wM / 2;
      return item;
    });

    onCreate(items);
    onClose();
  };

  return (
    <JellyPanel
      style={{
        width: "min(920px, 96vw)",
        maxHeight: "92vh",
        overflowY: "auto",
        ...THEME.glass.modal,
        borderRadius: THEME.radius.lg,
        padding: 24,
        zIndex: 10000,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginBottom: 24 }}>
        <h2 style={THEME.typography.h2}>Wardrobe Builder (mm)</h2>
        <button
          onClick={onClose}
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            border: "1px solid rgba(0,0,0,0.15)",
            background: "rgba(0,0,0,0.05)",
            cursor: "pointer",
            fontWeight: 900,
          }}
          title="Close"
        >
          ✕
        </button>
      </div>

      <p style={{ marginTop: 6, marginBottom: 14, opacity: 0.8 }}>
        Rules enforced: base ≥ 70mm, top filler ≥ 50mm, cabinet width ≥ 400mm, hanger carcass depth ≥ 600mm (≈620mm overall with doors).
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div style={wbCard}>
          <div style={wbTitle}>Features</div>

          <div style={{ display: "grid", gap: 10 }}>
            <div>
              <label style={wbLabel}>Door type</label>
              <select style={wbInput} value={doorType} onChange={(e) => setDoorType(e.target.value)}>
                <option value="sliding">Sliding doors</option>
                <option value="hinged">Hinged doors</option>
              </select>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <label style={wbCheck}>
                <input type="checkbox" checked={hasDrawers} onChange={(e) => setHasDrawers(e.target.checked)} />
                Drawers
              </label>
              <label style={wbCheck}>
                <input type="checkbox" checked={hasHangers} onChange={(e) => setHasHangers(e.target.checked)} />
                Hangers
              </label>
              <label style={wbCheck}>
                <input type="checkbox" checked={hasShelves} onChange={(e) => setHasShelves(e.target.checked)} />
                Shelves
              </label>
            </div>

            {/* ✅ NEW: shelves per cabinet input */}
            {hasShelves && (
              <div>
                <label style={wbLabel}>Shelves per cabinet</label>
                <input
                  style={wbInput}
                  value={shelvesPerCabinet}
                  onChange={(e) => setShelvesPerCabinet(toInt(e.target.value, 3))}
                />
              </div>
            )}

            <div>
              <label style={wbLabel}>Board thickness (recommended 18mm)</label>
              <select style={wbInput} value={boardThicknessMm} onChange={(e) => setBoardThicknessMm(toInt(e.target.value, 18))}>
                <option value={10}>10mm</option>
                <option value={15}>15mm</option>
                <option value={18}>18mm (recommended)</option>
                <option value={25}>25mm</option>
              </select>
            </div>

            <div>
              <label style={wbLabel}>Install type</label>
              <select style={wbInput} value={installType} onChange={(e) => setInstallType(e.target.value)}>
                <option value="between-walls">Between walls (built-in)</option>
                <option value="left-open">Left side exposed (needs end panel)</option>
                <option value="right-open">Right side exposed (needs end panel)</option>
                <option value="freestanding">Both sides exposed (2 end panels)</option>
              </select>
            </div>
          </div>
        </div>

        <div style={wbCard}>
          <div style={wbTitle}>Measurements (mm)</div>

          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={wbLabel}>Opening width</label>
                <input style={wbInput} value={openingWidthMm} onChange={(e) => setOpeningWidthMm(toInt(e.target.value, 2000))} />
              </div>
              <div>
                <label style={wbLabel}>Opening height</label>
                <input style={wbInput} value={openingHeightMm} onChange={(e) => setOpeningHeightMm(toInt(e.target.value, 2400))} />
              </div>
            </div>

            <div>
              <label style={wbLabel}>Carcass depth (≥600mm if hangers)</label>
              <input style={wbInput} value={carcassDepthMm} onChange={(e) => setCarcassDepthMm(toInt(e.target.value, 600))} />
              <div style={{ fontSize: 12, opacity: 0.75, marginTop: 6 }}>
                Overall depth ≈ carcass + 20mm doors = <b>{computed.overallDepthMm}mm</b>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={wbLabel}>Base height (≥70)</label>
                <input style={wbInput} value={baseMm} onChange={(e) => setBaseMm(toInt(e.target.value, 70))} />
              </div>
              <div>
                <label style={wbLabel}>Top filler (≥50)</label>
                <input style={wbInput} value={topFillerMm} onChange={(e) => setTopFillerMm(toInt(e.target.value, 50))} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={wbLabel}>Left gap</label>
                <input style={wbInput} value={leftGapMm} onChange={(e) => setLeftGapMm(toInt(e.target.value, 10))} />
              </div>
              <div>
                <label style={wbLabel}>Right gap</label>
                <input style={wbInput} value={rightGapMm} onChange={(e) => setRightGapMm(toInt(e.target.value, 10))} />
              </div>
            </div>

            <div style={{ fontSize: 12, opacity: 0.85 }}>
              Cabinet height = opening height − base − top filler = <b>{computed.cabinetHeightMm}mm</b>
            </div>
          </div>
        </div>

        <div style={wbCard}>
          <div style={wbTitle}>Cabinets</div>

          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={wbLabel}>Cabinet count</label>
                <input style={wbInput} value={cabinetCount} onChange={(e) => setCabinetCount(toInt(e.target.value, 2))} />
              </div>

              <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
                <label style={wbCheck}>
                  <input type="checkbox" checked={equalWidths} onChange={(e) => setEqualWidths(e.target.checked)} />
                  Equal widths (auto)
                </label>
              </div>
            </div>

            {!equalWidths && (
              <div>
                <label style={wbLabel}>Custom widths (mm) — must sum exactly to usable width</label>
                <input
                  style={wbInput}
                  value={customWidthsText}
                  onChange={(e) => setCustomWidthsText(e.target.value)}
                  placeholder="e.g. 1000 1000  (or 800, 600, 600)"
                />
              </div>
            )}

            <div style={{ fontSize: 12, opacity: 0.85 }}>
              End panels: <b>{computed.endPanels}</b> (subtracting {computed.endPanels * boardThicknessMm}mm from usable width) <br />
              Usable width = opening − gaps − end panels = <b>{computed.usableWidthMm}mm</b>
            </div>

            <div style={{ padding: 10, borderRadius: 10, background: "rgba(0,0,0,0.04)" }}>
              <div style={{ fontWeight: 900, marginBottom: 6 }}>Calculated cabinet widths</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {computed.widths.map((w, i) => (
                  <span
                    key={i}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 999,
                      background: "white",
                      border: "1px solid rgba(0,0,0,0.1)",
                    }}
                  >
                    #{i + 1}: {w}mm
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={wbCard}>
          <div style={wbTitle}>Status</div>

          {computed.errors.length ? (
            <div style={{ background: "rgba(255,0,0,0.08)", border: "1px solid rgba(255,0,0,0.25)", padding: 10, borderRadius: 10 }}>
              <div style={{ fontWeight: 900, marginBottom: 6, color: "#b10000" }}>Fix these:</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {computed.errors.map((e, idx) => (
                  <li key={idx} style={{ marginBottom: 4 }}>
                    {e}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div style={{ background: "rgba(0,180,0,0.08)", border: "1px solid rgba(0,180,0,0.25)", padding: 10, borderRadius: 10 }}>
              <div style={{ fontWeight: 900 }}>Looks good ✅</div>
              <div style={{ fontSize: 12, opacity: 0.85, marginTop: 6 }}>
                This will add {computed.widths.length} wardrobe cabinet(s) into the room.
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button onClick={onClose} style={wbBtnGhost}>Cancel</button>
            <button disabled={!canCreate} onClick={createWardrobes} style={{ ...wbBtnPrimary, opacity: canCreate ? 1 : 0.5 }}>
              Create Wardrobe
            </button>
          </div>
        </div>

        {/* ✅ NEW: CUT LIST SECTION (inside wardrobe builder) */}
        <div style={{ ...wbCard, gridColumn: "1 / -1" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div style={wbTitle}>Cut List (mm)</div>
            <button onClick={copyCutList} style={{ ...wbBtnGhost, flex: "unset" }}>
              Copy
            </button>
          </div>

          <div style={{ padding: 10, borderRadius: 10, background: "rgba(0,0,0,0.04)", marginBottom: 12 }}>
            <div style={{ fontWeight: 900, marginBottom: 6 }}>TOTALS</div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={wbTh}>Part</th>
                    <th style={wbTh}>Qty</th>
                    <th style={wbTh}>Size (mm)</th>
                  </tr>
                </thead>
                <tbody>
                  {cutList.totals.map((t, idx) => (
                    <tr key={idx}>
                      <td style={wbTd}>{t.part}</td>
                      <td style={wbTd}>{t.qty}</td>
                      <td style={wbTd}>{t.b == null ? `${t.a} mm` : `${t.a} × ${t.b} mm`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            {cutList.perCabinet.map((c) => (
              <div key={c.cabinetIndex} style={{ border: "1px solid rgba(0,0,0,0.10)", borderRadius: 12, padding: 10 }}>
                <div style={{ fontWeight: 900, marginBottom: 6 }}>
                  Cabinet #{c.cabinetIndex} — {c.cabinetWidthMm}mm (internal {c.internalWidthMm}mm)
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr>
                        <th style={wbTh}>Part</th>
                        <th style={wbTh}>Qty</th>
                        <th style={wbTh}>Size (mm)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.pieces.map((p, idx) => (
                        <tr key={idx}>
                          <td style={wbTd}>{p.part}</td>
                          <td style={wbTd}>{p.qty}</td>
                          <td style={wbTd}>{p.b == null ? `${p.a} mm` : `${p.a} × ${p.b} mm`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
        {/* ✅ END CUT LIST */}
      </div>
    </JellyPanel>
  );
}

// Styles using THEME
const wbCard = {
  border: THEME.glass.panel.border,
  borderRadius: THEME.radius.lg,
  padding: 20,
  background: 'white',
  boxShadow: THEME.shadows.sm
};
const wbTitle = {
  ...THEME.typography.h2,
  fontSize: '1rem',
  marginBottom: 16,
  color: THEME.colors.primary
};
const wbLabel = {
  display: "block",
  fontSize: "0.80rem",
  fontWeight: 600,
  marginBottom: 6,
  color: THEME.colors.text.secondary,
  textTransform: 'uppercase',
  letterSpacing: '0.025em'
};
const wbInput = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: THEME.radius.md,
  border: "1px solid #E5E7EB",
  outline: "none",
  fontFamily: THEME.typography.fontFamily,
  transition: 'border 0.2s',
};
const wbCheck = { display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 14 };
const wbBtnPrimary = { ...BUTTON_STYLES.primary, flex: 1 };
const wbBtnGhost = { ...BUTTON_STYLES.ghost, flex: 1, border: '1px solid #E5E7EB' };

const wbTh = { textAlign: "left", fontSize: 13, padding: "12px 12px", borderBottom: "2px solid #F3F4F6", color: THEME.colors.text.secondary, fontWeight: 600 };
const wbTd = { fontSize: 13, padding: "12px 12px", borderBottom: "1px solid #F3F4F6", color: THEME.colors.text.main };

/* ---------------- 3D / Floorplan Components ---------------- */
const FloorPlanFurnitureItem = React.memo(({ item, isSelected, onSelect, onPositionUpdate, mode }) => {
  const transformRef = useRef();
  const meshRef = useRef();
  const dragDraftRef = useRef(null);

  const { width: fWidth = 1, depth: fDepth = 1 } = item.dimensions || {};

  let color = "#3498db";
  switch (item.type) {
    case "table":
      color = "#e74c3c";
      break;
    case "chair":
      color = "#2ecc71";
      break;
    case "wardrobe":
      color = "#9b59b6";
      break;
    case "bed":
      color = "#f39c12";
      break;
    case "sofa":
      color = "#8B4513";
      break;
    case "bookshelf":
      color = "#8B7355";
      break;
    case "window":
      color = "#3498db";
      break;
    case "door":
      color = "#34495e";
      break;
    case "rug": color = "#5F9EA0"; break;
    case "art": color = "#F0E68C"; break;
    case "lamp": color = "#FFD700"; break;
    case "ceilingLight": color = "#eee"; break;
    case "plant": color = "#228B22"; break;
    case "tv": color = "#111"; break;
    case "mirror": color = "#C0C0C0"; break;
    case "curtain": color = "#800000"; break;
    case "desk": color = "#6b4f2a"; break;
    case "bench": color = "#a16207"; break;
    case "stool": color = "#b45309"; break;
    case "laptop": color = "#1f2937"; break;
    default:
      if (item.type) color = "#888"; // distinct color for others
      break;
  }

  const handleClick = useCallback(
    (e) => {
      e.stopPropagation();
      onSelect(item.id);
    },
    [item.id, onSelect]
  );

  return (
    <group>
      {isSelected && (
        <TransformControls
          ref={transformRef}
          object={meshRef.current}
          mode={mode}
          onObjectChange={() => {
            if (meshRef.current) {
              dragDraftRef.current = [meshRef.current.position.x, 0.03, meshRef.current.position.z];
            }
          }}
          onDraggingChanged={(e) => {
            if (!e.value && dragDraftRef.current) {
              onPositionUpdate(item.id, dragDraftRef.current);
              dragDraftRef.current = null;
            }
          }}
        />
      )}

      <group ref={meshRef} position={[item.position[0], 0.03, item.position[2]]} onClick={handleClick}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[fWidth, fDepth]} />
          <meshBasicMaterial color={isSelected ? "#ffff00" : color} transparent opacity={isSelected ? 0.6 : 0.3} />
        </mesh>

        <line>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={5}
              array={
                new Float32Array([
                  -fWidth / 2, 0, -fDepth / 2,
                  fWidth / 2, 0, -fDepth / 2,
                  fWidth / 2, 0, fDepth / 2,
                  -fWidth / 2, 0, fDepth / 2,
                  -fWidth / 2, 0, -fDepth / 2,
                ])
              }
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial color={isSelected ? "#000000" : color} />
        </line>

        <Text position={[0, 0.05, 0]} fontSize={0.2} color="#000" anchorX="center" anchorY="middle" rotation={[-Math.PI / 2, 0, 0]}>
          {item.type.toUpperCase()}
        </Text>
      </group>
    </group>
  );
});

const FloorPlanView = React.memo(({ showMeasurements, roomDimensions }) => {
  // const { width, depth } = dimensions; // Unused

  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} castShadow />

      {/* Realistic Environment Lighting */}
      <Environment preset="apartment" background={false} blur={0.6} />

      {/* Grounding Shadows */}
      <ContactShadows position={[0, 0.01, 0]} opacity={0.6} scale={10} blur={2.5} far={4} color="#000000" />

      {/* ROOM SHELL */}
      <group>
        {/* Floor - Better Material */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[roomDimensions.width, roomDimensions.depth]} />
          <meshStandardMaterial color="#f0f0f0" roughness={0.5} metalness={0.1} />
        </mesh>

        {/* Grid Helper separate to avoid z-fighting */}
        <gridHelper args={[Math.max(roomDimensions.width, roomDimensions.depth), Math.max(roomDimensions.width, roomDimensions.depth)]} position={[0, 0.02, 0]} />

        {/* Walls - Better Material */}
        <mesh position={[0, roomDimensions.height / 2, -roomDimensions.depth / 2]} receiveShadow>
          <planeGeometry args={[roomDimensions.width, roomDimensions.height]} />
          <meshStandardMaterial color="#fff" side={2} roughness={0.8} />
        </mesh>
        <mesh
          position={[-roomDimensions.width / 2, roomDimensions.height / 2, 0]}
          rotation={[0, Math.PI / 2, 0]}
          receiveShadow
        >
          <planeGeometry args={[roomDimensions.depth, roomDimensions.height]} />
          <meshStandardMaterial color="#fff" side={2} roughness={0.8} />
        </mesh>
        <mesh
          position={[roomDimensions.width / 2, roomDimensions.height / 2, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          receiveShadow
        >
          <planeGeometry args={[roomDimensions.depth, roomDimensions.height]} />
          <meshStandardMaterial color="#fff" side={2} roughness={0.8} />
        </mesh>
      </group>

      {showMeasurements && <RoomMeasurements dimensions={roomDimensions} />}
    </group>
  );
});

const RoomMeasurements = React.memo(({ dimensions }) => {
  const { width, depth } = dimensions;
  const hw = width / 2;
  const hd = depth / 2;

  return (
    <group>
      <Text position={[0, 0.05, -hd - 0.6]} fontSize={0.18} color="#000" anchorX="center" anchorY="middle" rotation={[-Math.PI / 2, 0, 0]}>
        {width.toFixed(2)} M
      </Text>
      <Text position={[hw + 0.6, 0.05, 0]} fontSize={0.18} color="#000" anchorX="center" anchorY="middle" rotation={[-Math.PI / 2, 0, 0]}>
        {depth.toFixed(2)} M
      </Text>
    </group>
  );
});

function VisualSystemBridge({ cameraRef, controlsRef, glRef, isTransformDraggingRef, qualityLevel, enableVisualUpgrade, onReadyChange, wallCacheKey, lightingPreset, lightingRigRef, onWallCacheCountChange }) {
  const { camera, gl, scene } = useThree();
  const didInitRef = useRef(false);

  useEffect(() => {
    cameraRef.current = camera;
    glRef.current = gl;

    if (!didInitRef.current) {
      cameraTools.init({ cameraRef, controlsRef, glRef, isTransformDraggingRef });
      wallCutaway.init(scene, camera);
      wallCutaway.setFadeDistances(1.2, 2.0);
      didInitRef.current = true;
    }

    if (enableVisualUpgrade && !lightingRigRef.current) {
      lightingRigRef.current = lightingRig;
      lightingRigRef.current.init(scene, { enableShadows: qualityLevel !== 'low', shadowMapSize: qualityManager.shadowMapSize });
    }

    if (onReadyChange) {
      onReadyChange({ cameraReady: !!cameraRef.current, controlsReady: !!controlsRef.current });
    }
  }, [camera, gl, scene, cameraRef, controlsRef, glRef, isTransformDraggingRef, onReadyChange, enableVisualUpgrade, qualityLevel, lightingRigRef]);

  useEffect(() => {
    if (!enableVisualUpgrade) {
      wallCutaway.disable();
      return;
    }
    const rig = lightingRigRef.current;
    if (!rig) return;
    rig.setPreset(lightingPreset);
  }, [enableVisualUpgrade, lightingPreset, lightingRigRef]);

  useEffect(() => {
    wallCutaway.refreshWallCache();
    if (onWallCacheCountChange) onWallCacheCountChange(wallCutaway.getCachedWallCount());
  }, [wallCacheKey, scene, onWallCacheCountChange]);

  useEffect(() => {
    const config = qualityManager.setQualityLevel(qualityLevel);
    const dprMap = { low: 1, medium: 1.25, high: 1.75, ultra: 2 };
    const dpr = dprMap[qualityLevel] || 1;
    const shadowsEnabled = enableVisualUpgrade && qualityLevel !== 'low';

    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, dpr));
    gl.shadowMap.enabled = shadowsEnabled;
    gl.localClippingEnabled = true;

    if (config?.shadowMapSize) {
      // shadow map sizes are consumed by light props in ThreeScene; keep manager in sync here
    }
  }, [gl, qualityLevel, enableVisualUpgrade]);

  useFrame(() => {
    wallCutaway.updateFadeFromCamera(camera);
  });

  return null;
}

function HouseWalkthroughController({
  active,
  speed = 2.2,
  rooms = [],
  controlsRef,
  onExit,
}) {
  const { camera, gl } = useThree();
  const keysRef = useRef({});
  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const eyeHeightRef = useRef(1.62);

  const roomAabbs = useMemo(() => rooms.map((room) => ({
    minX: Number(room.x || 0) - Number(room.width || 4) / 2 + 0.05,
    maxX: Number(room.x || 0) + Number(room.width || 4) / 2 - 0.05,
    minZ: Number(room.z || 0) - Number(room.depth || 4) / 2 + 0.05,
    maxZ: Number(room.z || 0) + Number(room.depth || 4) / 2 - 0.05,
    floorY: Number(room.__elevationY || 0),
    ceilY: Number(room.__elevationY || 0) + Number(room.__height || 2.8),
  })), [rooms]);

  const insideHouse = useCallback((x, z, y) => roomAabbs.some((aabb) => (
    x >= aabb.minX && x <= aabb.maxX
    && z >= aabb.minZ && z <= aabb.maxZ
    && y >= aabb.floorY + 0.2 && y <= aabb.ceilY - 0.1
  )), [roomAabbs]);

  useEffect(() => {
    if (!active) return undefined;

    eyeHeightRef.current = Math.max(1.45, camera.position.y);
    const dom = gl.domElement;
    const controls = controlsRef?.current || null;
    const lock = () => {
      if (document.pointerLockElement !== dom) {
        dom.requestPointerLock?.();
      }
    };
    lock();

    if (controls) controls.enabled = false;

    yawRef.current = Math.atan2(camera.getWorldDirection(new THREE.Vector3()).x, camera.getWorldDirection(new THREE.Vector3()).z);
    pitchRef.current = 0;

    const onMouseMove = (e) => {
      if (document.pointerLockElement !== dom) return;
      yawRef.current -= e.movementX * 0.0022;
      pitchRef.current -= e.movementY * 0.0016;
      pitchRef.current = THREE.MathUtils.clamp(pitchRef.current, -1.25, 1.25);
    };
    const onKeyDown = (e) => {
      keysRef.current[e.code] = true;
      if (e.code === 'Escape') onExit?.();
    };
    const onKeyUp = (e) => { keysRef.current[e.code] = false; };
    const onPointerChange = () => {
      if (document.pointerLockElement !== dom) onExit?.();
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('pointerlockchange', onPointerChange);

    return () => {
      keysRef.current = {};
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('pointerlockchange', onPointerChange);
      if (controls) controls.enabled = true;
      if (document.pointerLockElement === dom) {
        document.exitPointerLock?.();
      }
    };
  }, [active, camera, gl, onExit, controlsRef]);

  useFrame((_, delta) => {
    if (!active) return;

    const sprint = keysRef.current.ShiftLeft || keysRef.current.ShiftRight;
    const baseSpeed = (sprint ? speed * 1.8 : speed) * Math.min(0.05, delta);

    let forward = 0;
    let strafe = 0;
    if (keysRef.current.KeyW) forward += 1;
    if (keysRef.current.KeyS) forward -= 1;
    if (keysRef.current.KeyA) strafe -= 1;
    if (keysRef.current.KeyD) strafe += 1;

    const yaw = yawRef.current;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

    const vx = (forward * sin + strafe * cos) * baseSpeed;
    const vz = (forward * cos - strafe * sin) * baseSpeed;

    const y = eyeHeightRef.current;
    const cx = camera.position.x;
    const cz = camera.position.z;

    const nx = cx + vx;
    const nz = cz + vz;

    if (insideHouse(nx, nz, y)) {
      camera.position.set(nx, y, nz);
    } else if (insideHouse(nx, cz, y)) {
      camera.position.set(nx, y, cz);
    } else if (insideHouse(cx, nz, y)) {
      camera.position.set(cx, y, nz);
    }

    const dir = new THREE.Vector3(
      Math.sin(yawRef.current) * Math.cos(pitchRef.current),
      Math.sin(pitchRef.current),
      Math.cos(yawRef.current) * Math.cos(pitchRef.current),
    ).normalize();
    const lookAt = new THREE.Vector3().copy(camera.position).add(dir);
    camera.lookAt(lookAt);
  });

  return null;
}

function RoomSetup({ onRoomCreated }) {
  const [dimensions, setDimensions] = useState({ width: 10, height: 5, depth: 10 });

  const handleSubmit = (e) => {
    e.preventDefault();
    onRoomCreated(dimensions);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setDimensions((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  return (
    <JellyPanel
      style={{
        width: "90%",
        maxWidth: 500,
        ...THEME.glass.modal,
        borderRadius: THEME.radius.xl,
        padding: 40,
        textAlign: "center",
        zIndex: 1000,
      }}
    >
      <h1 style={{ ...THEME.typography.h1, marginBottom: 12, color: THEME.colors.primary }}>Interior Design 3D</h1>
      <p style={{ ...THEME.typography.body, marginBottom: 32, color: THEME.colors.text.secondary }}>
        Create professional room designs with AI assistance
      </p>

      <form onSubmit={handleSubmit}>
        {["width", "depth", "height"].map((k) => (
          <div key={k} style={{ marginBottom: k === "height" ? 32 : 20, textAlign: 'left' }}>
            <label style={{ display: "block", marginBottom: 8, fontWeight: 600, color: THEME.colors.text.main, fontSize: '0.9rem' }}>
              Room {k.charAt(0).toUpperCase() + k.slice(1)} (m)
            </label>
            <input
              type="number"
              name={k}
              value={dimensions[k]}
              onChange={handleChange}
              min={k === "height" ? 2 : 3}
              max={k === "height" ? 10 : 20}
              step="0.1"
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: THEME.radius.md,
                border: `1px solid ${THEME.colors.text.secondary} 40`,
                background: "white",
                color: THEME.colors.text.main,
                fontSize: 16,
                outline: "none",
              }}
              required
            />
          </div>
        ))}

        <button
          type="submit"
          style={{
            ...BUTTON_STYLES.primary,
            width: "100%",
            padding: 16,
            fontSize: 16,
            marginTop: 10,
          }}
        >
          Create Room Design
        </button>
      </form>
    </JellyPanel>
  );
}

const Room = React.memo(({ dimensions, materials }) => {
  const { width, height, depth } = dimensions;
  const floorPreset = materialLibrary.getFloorPreset(materials?.floor || 'oak');
  const wallPreset = materialLibrary.getWallPresetV2(materials?.wall || 'white');

  const matFloor = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: floorPreset.color,
    roughness: floorPreset.roughness,
    metalness: floorPreset.metalness,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  }), [floorPreset.color, floorPreset.roughness, floorPreset.metalness]);

  const matWall = useMemo(() => new THREE.MeshStandardMaterial({
    color: wallPreset.color,
    roughness: wallPreset.roughness,
    metalness: wallPreset.metalness,
  }), [wallPreset.color, wallPreset.roughness, wallPreset.metalness]);

  const matTrim = useMemo(() => new THREE.MeshStandardMaterial({
    color: wallPreset.color,
    roughness: 0.4,
    metalness: 0.1,
  }), [wallPreset.color]);

  return (
    <group>
      {/* Floor */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <primitive object={matFloor} />
      </mesh>

      {/* Baseboards (Skirting) */}
      <group position={[0, 0.075, 0]}>
        {/* Back Wall Baseboard */}
        <mesh position={[0, 0, -depth / 2 + 0.01]} receiveShadow castShadow>
          <boxGeometry args={[width, 0.15, 0.02]} />
          <primitive object={matTrim} />
        </mesh>
        {/* Left Wall Baseboard */}
        <mesh position={[-width / 2 + 0.01, 0, 0]} receiveShadow castShadow>
          <boxGeometry args={[0.02, 0.15, depth]} />
          <primitive object={matTrim} />
        </mesh>
        {/* Right Wall Baseboard */}
        <mesh position={[width / 2 - 0.01, 0, 0]} receiveShadow castShadow>
          <boxGeometry args={[0.02, 0.15, depth]} />
          <primitive object={matTrim} />
        </mesh>
      </group>

      {/* Molding (Cornice) */}
      <group position={[0, height - 0.05, 0]}>
        {/* Back Wall Molding */}
        <mesh position={[0, 0, -depth / 2 + 0.02]} castShadow>
          <boxGeometry args={[width, 0.1, 0.04]} />
          <primitive object={matTrim} />
        </mesh>
        {/* Left Wall Molding */}
        <mesh position={[-width / 2 + 0.02, 0, 0]} castShadow>
          <boxGeometry args={[0.04, 0.1, depth]} />
          <primitive object={matTrim} />
        </mesh>
        {/* Right Wall Molding */}
        <mesh position={[width / 2 - 0.02, 0, 0]} castShadow>
          <boxGeometry args={[0.04, 0.1, depth]} />
          <primitive object={matTrim} />
        </mesh>
      </group>

      {/* Walls */}
      {/* Back Wall */}
      <mesh position={[0, height / 2, -depth / 2]} receiveShadow userData={{ type: 'wall' }}>
        <boxGeometry args={[width, height, 0.02]} />
        <primitive object={matWall} />
      </mesh>

      {/* Left Wall */}
      <mesh position={[-width / 2, height / 2, 0]} receiveShadow userData={{ type: 'wall' }}>
        <boxGeometry args={[0.02, height, depth]} />
        <primitive object={matWall} />
      </mesh>

      {/* Right Wall */}
      <mesh position={[width / 2, height / 2, 0]} receiveShadow userData={{ type: 'wall' }}>
        <boxGeometry args={[0.02, height, depth]} />
        <primitive object={matWall} />
      </mesh>

      {/* Front Wall (Invisible/Transparent for Reference, or just omitted to see inside) */}
      {/* Usually omitted in dollhouse view, but we keep the logical bounds defined elsewhere */}

      {/* Ceiling (Optional - keeping it open for top-down view or just rim?) */}
      {/* Small rim to show ceiling height */}
      <mesh position={[0, height, 0]} receiveShadow>
        <boxGeometry args={[width + 0.2, 0.05, depth + 0.2]} />
        <primitive object={matWall} />
      </mesh>
    </group>
  );
});

const GhostRoomOutline = React.memo(({ room }) => {
  const width = room?.width || 4;
  const depth = room?.depth || 4;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, depth]} />
      <meshBasicMaterial color="#7dd3fc" transparent opacity={0.15} />
    </mesh>
  );
});

const FurnitureItem = React.memo(({ item, isSelected, onSelect, onPositionUpdate, mode, onFocus, controlsRef, setTransformDragging }) => {
  const transformRef = useRef();
  const meshRef = useRef();
  const dragDraftRef = useRef(null);

  const getComponent = useCallback(() => {
    switch (item.type) {
      case "table":
        return () => <Table dimensions={item.dimensions} />;
      case "chair":
        return () => <Chair dimensions={item.dimensions} />;
      case "wardrobe":
        return () => <Wardrobe dimensions={item.dimensions} config={item.meta} />;
      case "bed":
        return () => <Bed dimensions={item.dimensions} />;
      case "sofa":
        return () => <Sofa dimensions={item.dimensions} />;
      case "bookshelf":
        return () => <Bookshelf dimensions={item.dimensions} />;
      case "window":
        return () => <Window dimensions={item.dimensions} />;
      case "door":
        return () => <Door dimensions={item.dimensions} />;
      // New Items
      case "curtain": return () => <Curtain dimensions={item.dimensions} />;
      case "rug": return () => <Rug dimensions={item.dimensions} />;
      case "art": return () => <Art dimensions={item.dimensions} />;
      case "lamp": return () => <Lamp dimensions={item.dimensions} />;
      case "ceilingLight": return () => <CeilingLight dimensions={item.dimensions} />;
      case "plant": return () => <Plant dimensions={item.dimensions} />;
      case "tv": return () => <TV dimensions={item.dimensions} />;
      case "mirror": return () => <Mirror dimensions={item.dimensions} />;
      case "console": return () => <Console dimensions={item.dimensions} />;
      case "ottoman": return () => <Ottoman dimensions={item.dimensions} />;
      case "nightstand": return () => <Nightstand dimensions={item.dimensions} />;
      case "desk": return () => <Desk dimensions={item.dimensions} />;
      case "bench": return () => <Bench dimensions={item.dimensions} />;
      case "stool": return () => <Stool dimensions={item.dimensions} />;
      case "laptop": return () => <Laptop dimensions={item.dimensions} />;

      default:
        return () => <Table dimensions={item.dimensions} />;
    }
  }, [item.type, item.dimensions, item.meta]);

  const Component = getComponent();

  const handleClick = useCallback(
    (e) => {
      e.stopPropagation();
      onSelect(item.id);
    },
    [item.id, onSelect]
  );

  return (
    <group>
      {isSelected && (
        <TransformControls
          ref={transformRef}
          object={meshRef.current}
          mode={mode}
          onObjectChange={() => {
            if (meshRef.current) {
              dragDraftRef.current = [meshRef.current.position.x, meshRef.current.position.y, meshRef.current.position.z];
            }
          }}
          onDraggingChanged={(e) => {
            // Disable orbit controls while dragging to prevent camera conflict
            if (controlsRef && controlsRef.current) {
              controlsRef.current.enabled = !e.value;
            }
            if (!e.value && dragDraftRef.current) {
              onPositionUpdate(item.id, dragDraftRef.current);
              dragDraftRef.current = null;
            }
            if (setTransformDragging) setTransformDragging(!!e.value);
          }}
        />
      )}

      <group
        ref={meshRef}
        position={item.position}
        onClick={handleClick}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (onFocus) onFocus(item.position);
        }}
      >
        <Component />
      </group>
    </group>
  );
});

/* ---------------- Main ---------------- */
export default function ThreeScene() {
  const flags = useFeatureFlags();
  const isHouseDesigner = flags.enableHouseDesigner === true;
  const isHouseProActive = isHouseDesigner && flags.enableHousePro;
  const visualUpgradeEnabled = isHouseProActive ? true : flags.enableVisualUpgrade;

  const [roomDimensions, setRoomDimensions] = useState(null);
  const [furniture, setFurniture] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [transformMode, setTransformMode] = useState("translate");
  const [designMode, setDesignMode] = useState("floorplan");
  const [showMeasurements, setShowMeasurements] = useState(true);
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [error, setError] = useState(null);
  const { logout } = useAuth();

  // Camera Controls
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const glRef = useRef(null);
  const isTransformDraggingRef = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [controlsReady, setControlsReady] = useState(false);
  const [qualityLevel, setQualityLevel] = useState(qualityManager.qualityLevel || 'medium');
  const [lightingPreset, setLightingPreset] = useState('reset');
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const [walkthroughSpeed, setWalkthroughSpeed] = useState(2.2);
  const [autoCutawayEnabled, setAutoCutawayEnabled] = useState(true);
  const lightingRigRef = useRef(null);
  const [wallsCached, setWallsCached] = useState(0);
  const dprDebug = useMemo(() => {
    const map = { low: 1, medium: 1.25, high: 1.75, ultra: 2 };
    return map[qualityLevel] || 1;
  }, [qualityLevel]);

  const handleFocus = useCallback((targetPos) => {
    if (controlsRef.current) {
      // Focus on the item center
      controlsRef.current.target.set(targetPos[0], targetPos[1] || 0.5, targetPos[2]);
      controlsRef.current.update();
    }
  }, []);

  useEffect(() => {
    qualityManager.load();
    setQualityLevel(qualityManager.qualityLevel || 'medium');
  }, []);

  const showToast = useCallback((message) => {
    setError(message);
    setTimeout(() => setError(null), 1800);
  }, []);

  const ensureVisualActionReady = useCallback(() => {
    if (!visualUpgradeEnabled) return false;
    const ready = !!cameraRef.current && !!controlsRef.current;
    if (!ready) showToast('3D not ready yet');
    return ready;
  }, [visualUpgradeEnabled, showToast]);

  const handleQualityChange = useCallback((lvl) => {
    if (!visualUpgradeEnabled) return;
    setQualityLevel(lvl);
    const config = qualityManager.setQualityLevel(lvl);
    const shadows = lvl !== 'low';
    const postfx = config.postProcessing;
    const dprMap = { low: 1, medium: 1.25, high: 1.75, ultra: 2 };
    console.log(`[VisualQuality] preset=${lvl} dpr=${dprMap[lvl] || 1} shadows=${shadows} postfx=${postfx} shadowMapSize=${config.shadowMapSize}`);
  }, [visualUpgradeEnabled]);

  const handleSnapView = useCallback((viewKey) => {
    if (!ensureVisualActionReady()) return;
    cameraTools.snapToView(viewKey);
  }, [ensureVisualActionReady]);

  const handleCutawayToggle = useCallback(() => {
    if (!ensureVisualActionReady()) return;
    wallCutaway.toggle();
  }, [ensureVisualActionReady]);

  const handleCutawayAxis = useCallback((axis) => {
    if (!ensureVisualActionReady()) return;
    wallCutaway.enable(axis, 0);
  }, [ensureVisualActionReady]);

  // Wardrobe builder
  const [showWardrobeBuilder, setShowWardrobeBuilder] = useState(false);

  // ✅ NEW (requested): right panel collapse toggle
  const [showFurniturePanel, setShowFurniturePanel] = useState(true);
  const [showHouseDebug, setShowHouseDebug] = useState(false);
  const [showHouseBuilder, setShowHouseBuilder] = useState(true);
  const [showHomeProTools, setShowHomeProTools] = useState(true);
  const [selectedHouseRoomId, setSelectedHouseRoomId] = useState(null);
  const [houseSnapshot, setHouseSnapshot] = useState(() => (isHouseDesigner ? useHouseStore.getState() : null));

  const sidebarWidth = 340;

  useEffect(() => {
    if (!isHouseDesigner) return undefined;
    const push = () => {
      const s = useHouseStore.getState();
      setHouseSnapshot({
        levels: s.levels,
        activeLevelId: s.activeLevelId,
        ui: s.ui,
      });
    };
    push();
    const unsub = useHouseStore.subscribe(push);
    return () => unsub();
  }, [isHouseDesigner]);

  useEffect(() => {
    if (!isHouseProActive || !flags.enableWalkthrough || designMode !== '3d') {
      setWalkthroughActive(false);
    }
  }, [isHouseProActive, flags.enableWalkthrough, designMode]);

  useEffect(() => {
    if (!isHouseProActive || !flags.enableSmartWalls || !autoCutawayEnabled || designMode !== '3d') {
      wallCutaway.disable();
      return;
    }
    wallCutaway.enable('x', 0);
  }, [isHouseProActive, flags.enableSmartWalls, autoCutawayEnabled, designMode]);

  const houseLevels = useMemo(() => (houseSnapshot?.levels || []), [houseSnapshot]);
  const activeLevelId = houseSnapshot?.activeLevelId;
  const houseUI = houseSnapshot?.ui || { showOtherLevels: false, hideUpperLevels: false, floorVisibility: {} };
  const activeLevel = houseLevels.find((l) => l.id === activeLevelId) || houseLevels[0] || null;
  const activeRooms = useMemo(() => (activeLevel?.rooms || []), [activeLevel]);
  const activeHouseRoom = activeRooms.find((r) => r.id === selectedHouseRoomId) || activeRooms[0] || null;

  const effectiveRoomDimensions = useMemo(() => (
    isHouseDesigner
      ? {
          width: activeHouseRoom?.width || 8,
          depth: activeHouseRoom?.depth || 8,
          height: activeHouseRoom?.height || activeLevel?.height || 2.5,
        }
      : roomDimensions
  ), [isHouseDesigner, activeHouseRoom, activeLevel, roomDimensions]);

  const activeLevelIndex = houseLevels.findIndex((l) => l.id === activeLevelId);
  const renderedHouseRooms = useMemo(() => {
    if (!isHouseDesigner) return [];
    const visMap = houseUI.floorVisibility || {};
    return houseLevels.flatMap((level, idx) => {
      const isActive = level.id === activeLevelId;
      if (visMap[level.id] === false) return [];
      if (houseUI.hideUpperLevels && activeLevelIndex >= 0 && idx > activeLevelIndex) return [];
      if (!isActive && !houseUI.showOtherLevels) return [];
      return (level.rooms || []).map((room) => ({
        ...room,
        __levelId: level.id,
        __elevationY: Number(level.elevationY || level.floor * 2.8 || 0),
        __ghost: !isActive,
        __height: Number(room.height || level.height || 2.5),
      }));
    });
  }, [isHouseDesigner, houseLevels, activeLevelId, houseUI.hideUpperLevels, houseUI.showOtherLevels, houseUI.floorVisibility, activeLevelIndex]);

  useEffect(() => {
    if (!isHouseDesigner) return;
    if (activeRooms.length === 0) return;
    if (!selectedHouseRoomId || !activeRooms.some((r) => r.id === selectedHouseRoomId)) {
      setSelectedHouseRoomId(activeRooms[0].id);
    }
  }, [isHouseDesigner, activeRooms, selectedHouseRoomId]);

  useEffect(() => {
    if (!isHouseDesigner || !controlsRef.current || renderedHouseRooms.length === 0) return;
    const xs = renderedHouseRooms.map((r) => Number(r.x || 0));
    const zs = renderedHouseRooms.map((r) => Number(r.z || 0));
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const radius = Math.max(8, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    controlsRef.current.target.set(cx, 0.6, cz);
    if (controlsRef.current.object) {
      controlsRef.current.object.position.set(cx + radius, radius * 0.8, cz + radius);
    }
    controlsRef.current.update();
  }, [isHouseDesigner, activeLevelId, renderedHouseRooms]);

  const fitToHouse = useCallback(() => {
    if (!controlsRef.current || renderedHouseRooms.length === 0) return;
    const xs = renderedHouseRooms.map((r) => Number(r.x || 0));
    const zs = renderedHouseRooms.map((r) => Number(r.z || 0));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(8, maxX - minX, maxZ - minZ);
    controlsRef.current.target.set(cx, 0.9, cz);
    if (controlsRef.current.object) {
      controlsRef.current.object.position.set(cx + span, span * 0.9, cz + span);
    }
    controlsRef.current.update();
  }, [renderedHouseRooms]);

  const focusHouseRoom = useCallback((room) => {
    if (!room || !controlsRef.current) return;
    const cx = Number(room.x || 0);
    const cz = Number(room.z || 0);
    const span = Math.max(4, Number(room.width || 4), Number(room.depth || 4));
    controlsRef.current.target.set(cx, Number(room.__elevationY || 0) + 0.9, cz);
    if (controlsRef.current.object) {
      controlsRef.current.object.position.set(cx + span * 1.1, Number(room.__elevationY || 0) + span * 0.7, cz + span * 1.1);
    }
    controlsRef.current.update();
  }, []);

  // ✅ NEW (requested): format dims for right panel list
  const formatDims = useCallback((item) => {
    const d = item.dimensions || {};
    const w = d.width ?? 0;
    const h = d.height ?? 0;
    const dep = d.depth ?? 0;

    if (item.type === "window") {
      const fd = d.floorDistance ?? 1;
      return `${w} m × ${h} m(sill ${fd}m)`;
    }
    if (item.type === "door") return `${w} m × ${h} m`;

    return `${w} m × ${h} m × ${dep} m`;
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("roomDesign");
    if (saved) {
      try {
        const { dimensions, furniture: savedFurniture } = JSON.parse(saved);
        setRoomDimensions(dimensions);
        setFurniture(savedFurniture || []);
      } catch (e) {
        console.error("Failed to load saved design:", e);
      }
    }
  }, []);

  useEffect(() => {
    if (roomDimensions) {
      localStorage.setItem("roomDesign", JSON.stringify({ dimensions: roomDimensions, furniture }));
    }
  }, [roomDimensions, furniture]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

      switch (e.key) {
        case "Delete":
        case "Backspace":
          if (selectedItem) {
            setFurniture((prev) => prev.filter((it) => it.id !== selectedItem));
            setSelectedItem(null);
          }
          break;
        case "Escape":
          setSelectedItem(null);
          break;
        case "m":
        case "M":
          setTransformMode("translate");
          break;
        case "r":
        case "R":
          setTransformMode("rotate");
          break;
        case "s":
        case "S":
          if (designMode === "3d") setTransformMode("scale");
          break;
        case "f":
        case "F":
          setDesignMode((prev) => (prev === "floorplan" ? "3d" : "floorplan"));
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [designMode, selectedItem]);

  const getDefaultDimensions = useCallback((type) => {
    const defaults = {
      table: { width: 1.5, height: 0.8, depth: 0.8 },
      chair: { width: 0.6, height: 0.9, depth: 0.6 },
      wardrobe: { width: 1.2, height: 2.4, depth: 0.6 },
      bed: { width: 2, height: 0.4, depth: 1.5 },
      sofa: { width: 2, height: 0.8, depth: 0.9 },
      bookshelf: { width: 1, height: 2, depth: 0.3 },
      window: { width: 1.2, height: 1.5, floorDistance: 1 },
      door: { width: 0.9, height: 2.1 },
      curtain: { width: 1.5, height: 2.0, depth: 0.1 },
      rug: { width: 2, height: 0.02, depth: 1.5 },
      art: { width: 0.8, height: 1.0, depth: 0.05 },
      lamp: { width: 0.3, height: 0.5, depth: 0.3 },
      ceilingLight: { width: 0.4, height: 0.2, depth: 0.4 },
      plant: { width: 0.4, height: 0.8, depth: 0.4 },
      tv: { width: 1.2, height: 0.7, depth: 0.1 },
      mirror: { width: 0.6, height: 1.0, depth: 0.05 },
      console: { width: 1.2, height: 0.8, depth: 0.4 },
      ottoman: { width: 0.6, height: 0.4, depth: 0.6 },
      nightstand: { width: 0.5, height: 0.6, depth: 0.4 },
      desk: { width: 1.4, height: 0.78, depth: 0.7 },
      bench: { width: 1.2, height: 0.5, depth: 0.5 },
      stool: { width: 0.45, height: 0.75, depth: 0.45 },
      laptop: { width: 0.35, height: 0.04, depth: 0.25 },
    };
    return defaults[type] || defaults.table;
  }, []);

  const isPositionValid = useCallback(
    (position, dimensions, itemId = null) => {
      const bounds = isHouseDesigner ? effectiveRoomDimensions : roomDimensions;
      if (!bounds) return false;

      const [x, , z] = position;
      const fWidth = dimensions.width ?? 1;
      const fDepth = dimensions.depth ?? 1;

      const halfWidth = bounds.width / 2;
      const halfDepth = bounds.depth / 2;

      if (Math.abs(x) + fWidth / 2 > halfWidth || Math.abs(z) + fDepth / 2 > halfDepth) return false;

      return !furniture.some((it) => {
        if (it.id === itemId) return false;
        const [ix, , iz] = it.position;
        const iw = it.dimensions.width ?? 1;
        const id = it.dimensions.depth ?? 1;

        return Math.abs(x - ix) < fWidth / 2 + iw / 2 && Math.abs(z - iz) < fDepth / 2 + id / 2;
      });
    },
    [roomDimensions, furniture, isHouseDesigner, effectiveRoomDimensions]
  );

  const addFurniture = useCallback(
    (type) => {
      const dims = getDefaultDimensions(type);
      const pos = designMode === "floorplan" ? [0, 0.03, 0] : [0, 0, 0];

      if (!isPositionValid(pos, dims)) {
        setError("Cannot place furniture here - out of bounds or colliding with existing furniture");
        setTimeout(() => setError(null), 2500);
        return;
      }

      const newItem = { id: Date.now(), type, position: pos, dimensions: dims };
      setFurniture((prev) => {
        const next = [...prev, newItem];
        logExperience(effectiveRoomDimensions, next, `Added ${type} manually`);
        return next;
      });
      setSelectedItem(newItem.id);
    },
    [designMode, getDefaultDimensions, isPositionValid, effectiveRoomDimensions]
  );

  const updateFurniturePosition = useCallback(
    (id, newPosition) => {
      const item = furniture.find((f) => f.id === id);
      if (!item) return;
      if (!isPositionValid(newPosition, item.dimensions, id)) return;

      setFurniture((prev) => {
        const next = prev.map((it) => (it.id === id ? { ...it, position: newPosition } : it));
        // We log updates too, but maybe debounced or only on drag end? 
        // For now, simple log is fine as experienceLogger should handle it.
        logExperience(effectiveRoomDimensions, next, `Moved ${item.type}`);
        return next;
      });
    },
    [furniture, isPositionValid, effectiveRoomDimensions]
  );

  const exportDesign = useCallback(() => {
    if (!roomDimensions) return;
    const designData = { dimensions: roomDimensions, furniture, timestamp: new Date().toISOString(), version: "1.0" };
    const dataStr = JSON.stringify(designData, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `room - design - ${Date.now()}.json`;
    link.click();
  }, [roomDimensions, furniture]);

  const importDesign = useCallback((event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const designData = JSON.parse(e.target.result);
        if (designData.dimensions && designData.furniture) {
          setRoomDimensions(designData.dimensions);
          setFurniture(designData.furniture);
          setSelectedItem(null);
          setError(null);
        } else {
          throw new Error("Invalid design file");
        }
      } catch (err) {
        setError("Invalid design file: " + (err?.message || "Unknown error"));
        setTimeout(() => setError(null), 2500);
      }
    };
    reader.readAsText(file);
  }, []);

  const applyAIDesign = useCallback(
    (furnitureDesign) => {
      // keep your existing AI flow (we’ll improve placement later)
      const newFurniture = (furnitureDesign || []).map((item, index) => ({
        id: Date.now() + index,
        type: item.type,
        position: item.position || [0, 0, 0],
        dimensions: item.dimensions || getDefaultDimensions(item.type),
      }));

      setFurniture(prev => {
        // Simple merge: append new items.
        // If we wanted to be smarter, we could check for collisions here too, 
        // but let's just avoid deleting the user's hard work.
        return [...prev, ...newFurniture];
      });
      setSelectedItem(null);
    },
    [getDefaultDimensions]
  );

  const resetRoom = useCallback(() => {
    setRoomDimensions(null);
    setFurniture([]);
    setSelectedItem(null);
    setDesignMode("floorplan");
    localStorage.removeItem("roomDesign");
  }, []);

  if (!isHouseDesigner && !roomDimensions) {
    return (
      <RoomSetup
        onRoomCreated={(dims) => {
          setRoomDimensions(dims);
          setShowWardrobeBuilder(true); // ✅ auto-open after room size
        }}
      />
    );
  }

  return (
    <ErrorBoundary>
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: designMode === "floorplan" ? "#ffffff" : "#000000",
        }}
        onClick={() => setSelectedItem(null)}
      >
        {/* Wardrobe Builder Modal */}
        <WardrobeBuilderModal
          open={showWardrobeBuilder}
          onClose={() => setShowWardrobeBuilder(false)}
          onCreate={(items) => {
            setFurniture((prev) => [...prev, ...items]);
            setSelectedItem(items[0]?.id ?? null);
          }}
          roomDimensions={roomDimensions}
          designMode={designMode}
        />

        {showAIAssistant && (
          <AIAssistant
            onAIDesign={applyAIDesign}
            onNewRoom={(dims) => {
              if (dims && dims.width && dims.depth) {
                setRoomDimensions(prev => ({ ...prev, width: dims.width, depth: dims.depth }));
                setFurniture([]); // innovative: clear furniture for a new room
              }
            }}
            onClose={() => setShowAIAssistant(false)}
            roomDimensions={roomDimensions}
          />
        )}

        {error && (
          <div
            style={{
              position: "absolute",
              top: "20px",
              left: `calc(${sidebarWidth}px + 20px)`,
              background: "rgba(255, 0, 0, 0.9)",
              color: "white",
              padding: "10px 20px",
              borderRadius: 5,
              zIndex: 2000,
              fontWeight: 900,
            }}
          >
            {error}
          </div>
        )}

        {/* LEFT SIDEBAR */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: sidebarWidth,
            height: "100%",
            padding: "24px",
            ...THEME.glass.sidebar,
            color: "white",
            zIndex: 1000,
            overflowY: "auto",
            boxSizing: "border-box",
            fontFamily: THEME.typography.fontFamily,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
            <div style={{ width: 32, height: 32, background: THEME.colors.primary, borderRadius: 8 }}></div>
            <h1 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>Room Designer</h1>
          </div>
          <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 14 }}>
            HouseDesigner: <b>{isHouseDesigner ? 'ON' : 'OFF'}</b>
          </div>

          <div style={{ marginBottom: 16 }}>
            <button
              style={{
                ...BUTTON_STYLES.secondary,
                width: '100%',
                background: isHouseDesigner ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.08)',
                border: isHouseDesigner ? '1px solid rgba(16,185,129,0.6)' : '1px solid rgba(255,255,255,0.2)',
              }}
              onClick={() => {
                const next = !isHouseDesigner;
                updateFeatureFlag('enableHouseDesigner', next);
                updateFeatureFlag('enableHouseStore', next);
                updateFeatureFlag('enable2DPlan', next);
                updateFeatureFlag('enableLevels', next);
                updateFeatureFlag('enableStairs', next);
              }}
            >
              {isHouseDesigner ? '✅ Whole House Mode (Beta): ON' : '⬜ Whole House Mode (Beta): OFF'}
            </button>
          </div>

          {isHouseDesigner && (
            <div style={{ marginBottom: 24 }}>
              <button
                style={{
                  ...BUTTON_STYLES.secondary,
                  width: '100%',
                  marginBottom: 10,
                  justifyContent: 'space-between',
                  display: 'flex',
                }}
                onClick={() => setShowHouseBuilder((v) => !v)}
              >
                <span>🏠 House Builder</span>
                <span>{showHouseBuilder ? '▾' : '▸'}</span>
              </button>

              {showHouseBuilder && <div style={{ display: 'grid', gap: 8 }}>
                <h3 style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, marginBottom: 4 }}>Rooms</h3>
                <button
                  style={{ ...BUTTON_STYLES.secondary }}
                  onClick={() => {
                    const count = activeRooms.length + 1;
                    useHouseStore.getState().addRoom(activeLevelId, {
                      name: `Room ${count}`,
                      x: (count - 1) * 1.5,
                      z: 0,
                      width: 5,
                      depth: 5,
                    });
                  }}
                >
                  + Add Room
                </button>
                <select
                  value={selectedHouseRoomId || activeHouseRoom?.id || ''}
                  onChange={(e) => setSelectedHouseRoomId(e.target.value)}
                  style={{ padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: 'white' }}
                >
                  {(activeRooms || []).map((r) => (
                    <option key={r.id} value={r.id} style={{ color: '#111' }}>{r.name || r.id}</option>
                  ))}
                </select>
                <button
                  style={{ ...BUTTON_STYLES.secondary }}
                  disabled={!activeHouseRoom}
                  onClick={() => {
                    if (!activeHouseRoom) return;
                    useHouseStore.getState().updateRoom(activeLevelId, {
                      id: activeHouseRoom.id,
                      rotation: Number(activeHouseRoom.rotation || 0) + Math.PI / 2,
                    });
                  }}
                >
                  Rotate Room
                </button>
                <button
                  style={{ ...BUTTON_STYLES.secondary }}
                  disabled={!activeHouseRoom || activeRooms.length <= 1}
                  onClick={() => {
                    if (!activeHouseRoom) return;
                    useHouseStore.getState().removeRoom(activeLevelId, activeHouseRoom.id);
                  }}
                >
                  Delete Selected Room
                </button>

                <h3 style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, margin: '6px 0 4px' }}>Floors / Levels</h3>
                <select
                  value={activeLevelId || ''}
                  onChange={(e) => {
                    useHouseStore.getState().setActiveLevel(e.target.value);
                    setSelectedHouseRoomId(null);
                  }}
                  style={{ padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: 'white' }}
                >
                  {houseLevels.map((l) => (
                    <option key={l.id} value={l.id} style={{ color: '#111' }}>{l.name}</option>
                  ))}
                </select>
                <button style={{ ...BUTTON_STYLES.secondary }} onClick={() => useHouseStore.getState().addLevel({ name: `Level ${houseLevels.length + 1}` })}>
                  + Add Level
                </button>
                <button
                  style={{ ...BUTTON_STYLES.secondary }}
                  disabled={!activeLevelId || houseLevels.length <= 1}
                  onClick={() => {
                    if (!activeLevelId || houseLevels.length <= 1) return;
                    useHouseStore.getState().removeLevel(activeLevelId);
                  }}
                >
                  Delete Active Level
                </button>
                <button
                  style={{ ...BUTTON_STYLES.secondary }}
                  disabled={!activeLevel}
                  onClick={() => {
                    if (!activeLevel) return;
                    const nextName = window.prompt('Rename level', activeLevel.name || 'Level');
                    if (!nextName?.trim()) return;
                    useHouseStore.getState().renameLevel(activeLevel.id, nextName.trim());
                  }}
                >
                  Rename Active Level
                </button>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={!!houseUI.showOtherLevels}
                    onChange={(e) => useHouseStore.getState().setHouseUI({ showOtherLevels: e.target.checked })}
                  />
                  Show other floors (ghost)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={!!houseUI.hideUpperLevels}
                    onChange={(e) => useHouseStore.getState().setHouseUI({ hideUpperLevels: e.target.checked })}
                  />
                  Hide upper floors
                </label>

                <h3 style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, margin: '6px 0 4px' }}>Stairs</h3>
                <button
                  style={{ ...BUTTON_STYLES.secondary, opacity: houseLevels.length >= 2 ? 1 : 0.5 }}
                  disabled={houseLevels.length < 2}
                  onClick={() => useHouseStore.getState().addStair(activeLevelId, { position: { x: 0, z: 0 } })}
                >
                  + Add Stairs
                </button>

                <button style={{ ...BUTTON_STYLES.secondary }} onClick={() => setShowHouseDebug((v) => !v)}>
                  {showHouseDebug ? 'Hide' : 'Show'} House Debug
                </button>
              </div>}
            </div>
          )}

          {isHouseProActive && (
            <div style={{ marginBottom: 24 }}>
              <button
                style={{
                  ...BUTTON_STYLES.secondary,
                  width: '100%',
                  marginBottom: 10,
                  justifyContent: 'space-between',
                  display: 'flex',
                  background: 'rgba(59,130,246,0.2)',
                  border: '1px solid rgba(59,130,246,0.6)',
                }}
                onClick={() => setShowHomeProTools((v) => !v)}
              >
                <span>🏡 Home Pro Tools</span>
                <span>{showHomeProTools ? '▾' : '▸'}</span>
              </button>

              {showHomeProTools && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6 }}>Camera</div>
                  <button style={{ ...BUTTON_STYLES.secondary }} onClick={fitToHouse}>Fit to House</button>
                  {flags.enableWalkthrough && (
                    <>
                      <button
                        style={{ ...BUTTON_STYLES.secondary, background: walkthroughActive ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.08)' }}
                        onClick={() => setWalkthroughActive((v) => !v)}
                        disabled={designMode !== '3d'}
                      >
                        {walkthroughActive ? 'Exit Walkthrough' : 'Enter Walkthrough'}
                      </button>
                      <label style={{ fontSize: 12, display: 'grid', gap: 4 }}>
                        Walk Speed: {walkthroughSpeed.toFixed(1)}
                        <input type="range" min="1" max="4" step="0.2" value={walkthroughSpeed} onChange={(e) => setWalkthroughSpeed(Number(e.target.value))} />
                      </label>
                    </>
                  )}

                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6, marginTop: 6 }}>Floors</div>
                  {houseLevels.map((level) => (
                    <label key={`vis_${level.id}`} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={houseUI.floorVisibility?.[level.id] !== false}
                        onChange={(e) => useHouseStore.getState().setHouseUI({
                          floorVisibility: {
                            ...(houseUI.floorVisibility || {}),
                            [level.id]: e.target.checked,
                          },
                        })}
                      />
                      {level.name}
                    </label>
                  ))}

                  {flags.enableMaterialPresetsV2 && activeHouseRoom && (
                    <>
                      <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6, marginTop: 6 }}>Materials</div>
                      <select
                        value={activeHouseRoom.materials?.floor || 'oak'}
                        onChange={(e) => useHouseStore.getState().setRoomMaterials(activeLevelId, activeHouseRoom.id, { floor: e.target.value })}
                        style={{ padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: 'white' }}
                      >
                        {materialLibrary.listFloorPresetsV2().map((name) => (
                          <option key={name} value={name} style={{ color: '#111' }}>Floor: {name}</option>
                        ))}
                      </select>
                      <select
                        value={activeHouseRoom.materials?.wall || 'white'}
                        onChange={(e) => useHouseStore.getState().setRoomMaterials(activeLevelId, activeHouseRoom.id, { wall: e.target.value })}
                        style={{ padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: 'white' }}
                      >
                        {materialLibrary.listWallPresetsV2().map((name) => (
                          <option key={name} value={name} style={{ color: '#111' }}>Wall: {name}</option>
                        ))}
                      </select>
                    </>
                  )}

                  {flags.enableSmartWalls && (
                    <>
                      <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6, marginTop: 6 }}>Smart Walls</div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                        <input type="checkbox" checked={autoCutawayEnabled} onChange={(e) => setAutoCutawayEnabled(e.target.checked)} />
                        Auto-hide near camera
                      </label>
                    </>
                  )}

                  {flags.enableMaterialPresetsV2 && (
                    <>
                      <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6, marginTop: 6 }}>Lighting Presets</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {['indoor', 'studio', 'natural'].map((name) => (
                          <button
                            key={name}
                            onClick={() => setLightingPreset(name)}
                            style={{
                              flex: 1,
                              padding: '6px',
                              fontSize: '0.65rem',
                              background: lightingPreset === name ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                              border: '1px solid rgba(255,255,255,0.2)',
                              borderRadius: 4,
                              color: '#fff',
                              textTransform: 'capitalize',
                            }}
                          >
                            {name}
                          </button>
                        ))}
                      </div>

                      <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.6, marginTop: 6 }}>Quality</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {['low', 'medium', 'high'].map((lvl) => (
                          <button
                            key={lvl}
                            onClick={() => handleQualityChange(lvl)}
                            style={{
                              flex: 1,
                              padding: '6px 4px',
                              fontSize: '0.65rem',
                              background: qualityLevel === lvl ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                              border: '1px solid rgba(255,255,255,0.2)',
                              borderRadius: 4,
                              color: '#fff',
                              textTransform: 'capitalize',
                            }}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div style={{ display: "flex", background: "rgba(0,0,0,0.2)", borderRadius: THEME.radius.md, padding: 4, marginBottom: 24 }}>
            <button
              onClick={() => setDesignMode("floorplan")}
              style={{
                flex: 1,
                padding: "8px",
                background: designMode === "floorplan" ? "rgba(255,255,255,0.1)" : "transparent",
                color: "white",
                border: "none",
                borderRadius: THEME.radius.sm,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: "0.85rem"
              }}
            >
              🏢 Floor Plan
            </button>
            <button
              onClick={() => setDesignMode("3d")}
              style={{
                flex: 1,
                padding: "8px",
                background: designMode === "3d" ? "rgba(255,255,255,0.1)" : "transparent",
                color: "white",
                border: "none",
                borderRadius: THEME.radius.sm,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: "0.85rem"
              }}
            >
              🎮 3D View
            </button>
          </div>

          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, marginBottom: 12 }}>Controls</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                style={{ ...BUTTON_STYLES.secondary, flex: 1, fontSize: '0.8rem', background: transformMode === 'translate' ? THEME.colors.primary : 'rgba(255,255,255,0.05)' }}
                onClick={() => setTransformMode("translate")}
              >
                Move
              </button>
              <button
                style={{ ...BUTTON_STYLES.secondary, flex: 1, fontSize: '0.8rem', background: transformMode === 'rotate' ? THEME.colors.primary : 'rgba(255,255,255,0.05)' }}
                onClick={() => setTransformMode("rotate")}
              >
                Rotate
              </button>
              {designMode === "3d" && (
                <button
                  style={{ ...BUTTON_STYLES.secondary, flex: 1, fontSize: '0.8rem', background: transformMode === 'scale' ? THEME.colors.primary : 'rgba(255,255,255,0.05)' }}
                  onClick={() => setTransformMode("scale")}
                >
                  Scale
                </button>
              )}
            </div>

            <button
              onClick={() => setShowMeasurements(!showMeasurements)}
              style={{
                ...BUTTON_STYLES.secondary,
                width: "100%",
                marginTop: 10,
                display: 'flex', justifyContent: 'center'
              }}
            >
              {showMeasurements ? "📏 Hide Measurements" : "📏 Show Measurements"}
            </button>
          </div>


          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, marginBottom: 12 }}>Visual</h3>

            <button
              onClick={() => {
                updateFeatureFlag('enableVisualUpgrade', !flags.enableVisualUpgrade);
              }}
              style={{
                ...BUTTON_STYLES.secondary,
                width: '100%',
                marginBottom: 10,
                background: flags.enableVisualUpgrade ? 'rgba(16,185,129,0.25)' : 'rgba(255,255,255,0.08)',
                border: flags.enableVisualUpgrade ? '1px solid rgba(16,185,129,0.6)' : '1px solid rgba(255,255,255,0.2)',
              }}
            >
              {flags.enableVisualUpgrade ? '✅ Visual Upgrades: ON' : '⬜ Visual Upgrades (Beta): OFF'}
            </button>

            {/* Quality Settings */}
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.7, marginBottom: 4 }}>Rendering Quality</div>
              <div style={{ display: 'flex', gap: 4 }}>
                {['low', 'medium', 'high', 'ultra'].map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => handleQualityChange(lvl)}
                    style={{
                      flex: 1,
                      padding: '6px 4px',
                      fontSize: '0.65rem',
                      background: qualityLevel === lvl ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: 4,
                      color: qualityLevel === lvl ? '#fff' : 'white',
                      fontWeight: qualityLevel === lvl ? 700 : 500,
                      textTransform: 'uppercase',
                    }}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Lighting Presets */}
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.7, marginBottom: 4 }}>Lighting Presets</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  onClick={() => setLightingPreset('indoor')}
                  style={{
                    flex: 1,
                    padding: '6px',
                    fontSize: '0.65rem',
                    background: lightingPreset === 'indoor' ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    color: lightingPreset === 'indoor' ? '#fff' : 'white',
                  }}
                >
                  🏠 Indoor
                </button>
                <button
                  onClick={() => setLightingPreset('studio')}
                  style={{
                    flex: 1,
                    padding: '6px',
                    fontSize: '0.65rem',
                    background: lightingPreset === 'studio' ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    color: lightingPreset === 'studio' ? '#fff' : 'white',
                  }}
                >
                  🎥 Studio
                </button>
                <button
                  onClick={() => setLightingPreset('natural')}
                  style={{
                    flex: 1,
                    padding: '6px',
                    fontSize: '0.65rem',
                    background: lightingPreset === 'natural' ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    color: lightingPreset === 'natural' ? '#fff' : 'white',
                  }}
                >
                  ☀️ Natural
                </button>
                <button
                  onClick={() => setLightingPreset('reset')}
                  style={{
                    flex: 1,
                    padding: '6px',
                    fontSize: '0.65rem',
                    background: lightingPreset === 'reset' ? THEME.colors.primary : 'rgba(255,255,255,0.1)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    color: lightingPreset === 'reset' ? '#fff' : 'white',
                  }}
                >
                  🔄 Reset
                </button>
              </div>
            </div>

            {/* Camera Views */}
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.7, marginBottom: 4 }}>Camera Views</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {[
                  { k: 'iso', l: 'Isometric' },
                  { k: 'top', l: 'Top' },
                  { k: 'front', l: 'Front' },
                  { k: 'left', l: 'Left' },
                  { k: 'right', l: 'Right' }
                ].map((v) => (
                  <button
                    key={v.k}
                    onClick={() => handleSnapView(v.k)}
                    style={{
                      flex: 1,
                      padding: '6px',
                      fontSize: '0.65rem',
                      background: 'rgba(255,255,255,0.1)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: 4,
                      color: 'white',
                    }}
                  >
                    {v.l}
                  </button>
                ))}
              </div>
            </div>

            {/* Wall Cutaway */}
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.7, marginBottom: 4 }}>Wall Cutaway</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  onClick={handleCutawayToggle}
                  style={{
                    flex: 1,
                    padding: '6px',
                    fontSize: '0.65rem',
                    background: wallCutaway.enabled ? 'rgba(255,69,58,0.4)' : 'rgba(255,255,255,0.1)',
                    border: wallCutaway.enabled ? '1px solid rgba(255,69,58,0.8)' : '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    color: wallCutaway.enabled ? '#fff' : 'white',
                    fontWeight: wallCutaway.enabled ? 700 : 500,
                  }}
                >
                  {wallCutaway.enabled ? '✂️ Cutaway: ON' : '✂️ Cutaway: OFF'}
                </button>
                {wallCutaway.enabled && (
                  <>
                    <button
                      onClick={() => handleCutawayAxis('x')}
                      style={{
                        flex: 1,
                        padding: '6px',
                        fontSize: '0.65rem',
                        background: wallCutaway.cutDirection === 'x' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 4,
                        color: wallCutaway.cutDirection === 'x' ? '#fff' : 'white',
                      }}
                    >
                      X-axis
                    </button>
                    <button
                      onClick={() => handleCutawayAxis('y')}
                      style={{
                        flex: 1,
                        padding: '6px',
                        fontSize: '0.65rem',
                        background: wallCutaway.cutDirection === 'y' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 4,
                        color: wallCutaway.cutDirection === 'y' ? '#fff' : 'white',
                      }}
                    >
                      Y-axis
                    </button>
                    <button
                      onClick={() => handleCutawayAxis('z')}
                      style={{
                        flex: 1,
                        padding: '6px',
                        fontSize: '0.65rem',
                        background: wallCutaway.cutDirection === 'z' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 4,
                        color: wallCutaway.cutDirection === 'z' ? '#fff' : 'white',
                      }}
                    >
                      Z-axis
                    </button>
                  </>
                )}
              </div>
            </div>

            {visualUpgradeEnabled && (
              <div style={{ marginTop: 8, fontSize: '0.68rem', opacity: 0.8 }}>
                cameraReady: <b>{String(cameraReady)}</b> • controlsReady: <b>{String(controlsReady)}</b>
                <div>
                  Walls cached: <b>{wallsCached}</b> | Cutaway: <b>{wallCutaway.enabled ? 'ON' : 'OFF'}</b> | Preset: <b>{lightingPreset.charAt(0).toUpperCase() + lightingPreset.slice(1)}</b>
                </div>
              </div>
            )}

            <h3 style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px", opacity: 0.6, marginBottom: 12, marginTop: 16 }}>Furniture</h3>

            <button
              style={{
                ...BUTTON_STYLES.primary,
                width: "100%",
                marginBottom: 12,
                background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                boxShadow: THEME.shadows.md
              }}
              onClick={() => setShowAIAssistant(true)}
            >
              ✨ AI Assistant
            </button>

            <button
              style={{
                ...BUTTON_STYLES.primary,
                width: "100%",
                marginBottom: 20,
                background: '#3B82F6'
              }}
              onClick={() => setShowWardrobeBuilder(true)}
            >
              🚪 Wardrobe Builder
            </button>


            <div style={{ display: "grid", gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {["table", "chair", "bed", "sofa", "wardrobe", "bookshelf", "window", "door", "curtain", "rug", "art", "plant", "tv", "lamp", "mirror", "console", "desk", "bench", "stool", "laptop"].map((t) => (
                <button
                  key={t}
                  style={{
                    padding: "10px",
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.05)",
                    borderRadius: THEME.radius.md,
                    color: "white",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    textAlign: 'left',
                    transition: 'all 0.2s',
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                  onClick={() => addFurniture(t)}
                >
                  + {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 20 }}>
            {/* ✅ NEW: New Room Button */}
            <button
              style={{
                ...BUTTON_STYLES.secondary,
                width: "100%",
                marginBottom: 10,
                background: "rgba(255,255,255,0.1)",
                color: "white",
                border: "1px solid rgba(255,255,255,0.2)",
              }}
              onClick={() => {
                if (window.confirm("Start a new room? Current design will be lost if not exported.")) {
                  resetRoom();
                }
              }}
            >
              ➕ New Room
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <button
                style={BUTTON_STYLES.secondary}
                onClick={() => document.getElementById("import-design")?.click()}
              >
                Import
              </button>
              <button
                style={BUTTON_STYLES.secondary}
                onClick={exportDesign}
              >
                Export
              </button>
            </div>
            <button
              style={{
                ...BUTTON_STYLES.danger,
                width: "100%",
                marginTop: 10
              }}
              onClick={logout}
            >
              Log Out
            </button>
          </div>


        </div>

        {/* ✅ NEW (requested): RIGHT FURNITURE LIST PANEL */}
        <div
          style={{
            // Floating Panel (Right) styling - Sleek Glass
            position: "absolute",
            top: 20,
            right: 20,
            width: showFurniturePanel ? 300 : 50,
            // Premium Glassmorphism
            background: "rgba(20, 20, 30, 0.65)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)", // Safari support
            border: "1px solid rgba(255, 255, 255, 0.12)",
            boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.3)",
            borderRadius: 24, // Pill shape corners
            color: "white",
            zIndex: 1000,
            transition: "width 0.4s cubic-bezier(0.16, 1, 0.3, 1)", // Apple-style spring
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "16px",
              borderBottom: showFurniturePanel ? "1px solid rgba(255,255,255,0.08)" : "none",
              display: "flex",
            }}
          >
            {showFurniturePanel ? (
              <span style={{ fontWeight: 600 }}>{designMode === "3d" ? "3D Furniture" : "Furniture"} ({furniture.length})</span>
            ) : (
              <span style={{ fontWeight: 900 }}>📦</span>
            )}

            <button
              onClick={() => setShowFurniturePanel((p) => !p)}
              style={{
                border: "none",
                background: "rgba(0,0,0,0.06)",
                borderRadius: 8,
                width: 30,
                height: 30,
                cursor: "pointer",
                fontWeight: 900,
              }}
              title={showFurniturePanel ? "Collapse" : "Expand"}
            >
              {showFurniturePanel ? "◀" : "▶"}
            </button>
          </div>

          {showFurniturePanel && (
            <div style={{ padding: 10, maxHeight: 320, overflowY: "auto" }}>
              {furniture.length === 0 ? (
                <div style={{ opacity: 0.7, fontSize: 13 }}>No items yet.</div>
              ) : (
                furniture.map((it) => {
                  const isSel = selectedItem === it.id;
                  return (
                    <div
                      key={it.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItem(it.id);
                        setTransformMode("translate"); // Reset mode to ensure gizmo appears
                      }}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 8px",
                        borderRadius: 8,
                        border: isSel ? "2px solid #4c8bf5" : "1px solid rgba(0,0,0,0.10)",
                        background: isSel ? "rgba(76,139,245,0.12)" : "rgba(0,0,0,0.03)",
                        marginBottom: 8,
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 900, textTransform: "capitalize" }}>{it.type}</div>
                        <div style={{ fontSize: 12, opacity: 0.8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {formatDims(it)}
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFurniture((prev) => prev.filter((x) => x.id !== it.id));
                          if (selectedItem === it.id) setSelectedItem(null);
                        }}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 6,
                          border: "none",
                          background: "rgba(255,0,0,0.75)",
                          color: "white",
                          cursor: "pointer",
                          fontWeight: 900,
                        }}
                        title="Remove"
                      >
                        ×
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Hidden File Input for Import */}
        <input
          type="file"
          id="import-design"
          style={{ display: "none" }}
          accept=".json"
          onChange={importDesign}
        />

        {/* CANVAS AREA */}
        <div style={{ width: "100%", height: "100%", paddingLeft: sidebarWidth }}>
          {isHouseDesigner && designMode === 'floorplan' && (
            <div style={{ position: 'absolute', inset: 0, left: sidebarWidth, zIndex: 1500 }}>
              <Plan2D />
            </div>
          )}

          {isHouseDesigner && showHouseDebug && (
            <div style={{ position: 'absolute', top: 10, left: sidebarWidth + 10, zIndex: 1800, background: 'rgba(0,0,0,0.75)', color: '#fff', padding: 10, borderRadius: 8, fontSize: 12 }}>
              <div>activeLevelId: {activeLevelId}</div>
              <div>levels: {houseLevels.length}</div>
              <div>rooms(active): {activeRooms.length}</div>
              <div>renderedRooms(3D): {renderedHouseRooms.length}</div>
            </div>
          )}

          <Canvas
            style={{ width: "100%", height: "100%", display: "block" }}
            dpr={qualityLevel === 'low' ? 1 : qualityLevel === 'medium' ? [1, 1.25] : qualityLevel === 'high' ? [1, 1.75] : [1, 2]}
            shadows={visualUpgradeEnabled && qualityLevel !== 'low'}
            camera={
              designMode === "floorplan"
                ? { position: [0, 10, 0], fov: 60, rotation: [-Math.PI / 2, 0, 0] }
                : { position: [effectiveRoomDimensions.width + 2, effectiveRoomDimensions.height + 2, effectiveRoomDimensions.depth + 2], fov: 60 }
            }
          >
            <VisualSystemBridge
              cameraRef={cameraRef}
              controlsRef={controlsRef}
              glRef={glRef}
              isTransformDraggingRef={isTransformDraggingRef}
              qualityLevel={qualityLevel}
              enableVisualUpgrade={visualUpgradeEnabled}
              lightingPreset={lightingPreset}
              lightingRigRef={lightingRigRef}
              onWallCacheCountChange={setWallsCached}
              wallCacheKey={`${designMode}:${isHouseDesigner}:${renderedHouseRooms.length}:${effectiveRoomDimensions?.width || 0}:${effectiveRoomDimensions?.depth || 0}:${effectiveRoomDimensions?.height || 0}`}
              onReadyChange={({ cameraReady: cReady, controlsReady: oReady }) => {
                if (cameraReady !== cReady) setCameraReady(cReady);
                if (controlsReady !== oReady) setControlsReady(oReady);
              }}
            />
            {designMode === "floorplan" && !isHouseDesigner ? (
              <>
                <ambientLight intensity={1} />
                <FloorPlanView dimensions={effectiveRoomDimensions} showMeasurements={showMeasurements} roomDimensions={effectiveRoomDimensions} />

                {furniture.map((item) => (
                  <FloorPlanFurnitureItem
                    key={item.id}
                    item={item}
                    isSelected={selectedItem === item.id}
                    onSelect={setSelectedItem}
                    onPositionUpdate={updateFurniturePosition}
                    mode={transformMode}
                  />
                ))}

                <OrbitControls makeDefault enableRotate={false} enablePan enableZoom />
              </>
            ) : (
              <>
                <ambientLight intensity={visualUpgradeEnabled ? 0 : 0.9} />
                <directionalLight
                  position={[10, 10, 5]}
                  intensity={visualUpgradeEnabled ? 0 : 1.5}
                  castShadow={visualUpgradeEnabled && qualityLevel !== 'low'}
                  shadow-mapSize-width={qualityManager.shadowMapSize}
                  shadow-mapSize-height={qualityManager.shadowMapSize}
                />
                <pointLight position={[-10, 10, -10]} intensity={visualUpgradeEnabled ? 0 : 0.8} />

                {isHouseDesigner ? (
                  renderedHouseRooms.map((room) => (
                    <group
                      key={`${room.__levelId}_${room.id}`}
                      position={[Number(room.x || 0), room.__elevationY, Number(room.z || 0)]}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        focusHouseRoom(room);
                      }}
                    >
                      {room.__ghost
                        ? <GhostRoomOutline room={room} />
                        : <Room dimensions={{ width: room.width, depth: room.depth, height: room.__height }} materials={room.materials} />}
                    </group>
                  ))
                ) : (
                  <Room dimensions={effectiveRoomDimensions} />
                )}

                {furniture.map((item) => (
                  <FurnitureItem
                    key={item.id}
                    item={item}
                    isSelected={selectedItem === item.id}
                    onSelect={setSelectedItem}
                    onPositionUpdate={updateFurniturePosition}
                    mode={transformMode}
                    onFocus={handleFocus}
                    controlsRef={controlsRef}
                    setTransformDragging={(v) => { isTransformDraggingRef.current = v; }}
                  />
                ))}

                <OrbitControls ref={controlsRef} makeDefault enabled={!walkthroughActive} />

                {isHouseProActive && flags.enableWalkthrough && (
                  <HouseWalkthroughController
                    active={walkthroughActive && designMode === '3d'}
                    speed={walkthroughSpeed}
                    rooms={renderedHouseRooms.filter((r) => !r.__ghost)}
                    controlsRef={controlsRef}
                    onExit={() => setWalkthroughActive(false)}
                  />
                )}

                {visualUpgradeEnabled && qualityManager.needsPostProcessing() && (
                  <EffectComposer disableNormalPass={false} multisampling={Math.min(qualityManager.maxAntiAliasingSamples, 8)}>
                    <SSAO
                      radius={0.07}
                      intensity={25}
                      luminanceInfluence={0.4}
                      color="black"
                    />
                    <Bloom
                      luminanceThreshold={1.1}
                      mipmapBlur
                      intensity={1.2}
                      radius={0.6}
                    />
                    <Vignette eskil={false} offset={0.1} darkness={0.4} />
                    <ToneMapping adaptive={true} resolution={256} middleGrey={0.7} maxLuminance={16.0} averageLuminance={1.0} adaptationRate={1.0} />
                  </EffectComposer>
                )}
              </>
            )}
          </Canvas>
        </div>

        {/* Bottom Floating Control Island */}
        <div
          style={{
            position: "absolute",
            bottom: 30,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(10, 10, 10, 0.75)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            border: "1px solid rgba(255, 255, 255, 0.15)",
            borderRadius: 999, // Full pill shape
            color: "white",
            padding: "12px 32px",
            zIndex: 1000,
            textAlign: "center",
            fontSize: 14,
            boxShadow: "0 10px 40px rgba(0,0,0,0.4)",
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            pointerEvents: 'none' // Let clicks pass through if needed, though usually controls are interactive
          }}
        >
          <div style={{ fontWeight: 600, letterSpacing: '0.02em' }}>
            {designMode === "floorplan" ? "📐 Floor Plan" : "🏠 3D Studio"}
            {selectedItem && <span style={{ color: '#60a5fa' }}> • {furniture.find((f) => f.id === selectedItem)?.type}</span>}
            {showMeasurements && <span style={{ opacity: 0.6 }}> • Dims On</span>}
          </div>
          <div style={{ fontSize: 11, opacity: 0.5, fontWeight: 500 }}>
            Left Click: Select • Double Click: Focus • Right Click: Pan • Scroll: Zoom
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
