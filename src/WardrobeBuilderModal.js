import React, { useMemo, useState } from "react";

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

export default function WardrobeBuilderModal({
  open,
  onClose,
  onCreate,
  roomDimensions,
  designMode,
}) {
  const [doorType, setDoorType] = useState("sliding");
  const [hasDrawers, setHasDrawers] = useState(true);
  const [hasHangers, setHasHangers] = useState(true);
  const [hasShelves, setHasShelves] = useState(true);

  // NEW: shelves count
  const [shelvesPerCabinet, setShelvesPerCabinet] = useState(3);

  const [boardThicknessMm, setBoardThicknessMm] = useState(18);

  const [openingWidthMm, setOpeningWidthMm] = useState(2000);
  const [openingHeightMm, setOpeningHeightMm] = useState(2400);

  // carcass depth WITHOUT doors
  const [carcassDepthMm, setCarcassDepthMm] = useState(600);

  const [baseMm, setBaseMm] = useState(70);
  const [topFillerMm, setTopFillerMm] = useState(50);

  const [leftGapMm, setLeftGapMm] = useState(10);
  const [rightGapMm, setRightGapMm] = useState(10);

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

    const t = toInt(boardThicknessMm);
    const doorAllowance = 20;
    const depthCarcass = toInt(carcassDepthMm);

    const overallDepthMm = depthCarcass + doorAllowance;

    const endPanels =
      installType === "freestanding"
        ? 2
        : installType === "left-open" || installType === "right-open"
        ? 1
        : 0;

    const usableWidthMm = W - lg - rg - endPanels * t;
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
    if (cabinetHeightMm <= 0) errors.push("Cabinet height becomes <= 0.");

    if (usableWidthMm <= 0) errors.push("Usable width becomes <= 0.");

    if (hasHangers && depthCarcass < 600) {
      errors.push("For hangers, carcass depth must be at least 600mm (≈620mm with doors).");
    }

    const minCabinetWidth = 400;
    widths.forEach((w, idx) => {
      if (w < minCabinetWidth) errors.push(`Cabinet ${idx + 1} width is ${w}mm (< 400mm).`);
      if (w - 2 * t <= 0) errors.push(`Cabinet ${idx + 1} internal width becomes <= 0.`);
    });

    if (!equalWidths && custom) {
      const sum = custom.reduce((a, b) => a + b, 0);
      if (sum !== usableWidthMm) {
        errors.push(`Custom widths sum is ${sum}mm but usable width is ${usableWidthMm}mm.`);
      }
    }

    return {
      thickness: t,
      doorAllowance,
      depthCarcass,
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
  ]);

  // ✅ CUT LIST
  const cutList = useMemo(() => {
    const t = computed.thickness;
    const h = computed.cabinetHeightMm;
    const d = computed.depthCarcass;
    const shelvesN = Math.max(0, toInt(shelvesPerCabinet, 0));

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
        const key = `${p.part}|${p.a}|${p.b ?? ""}`;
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

  const copyCutList = async () => {
    const lines = [];
    lines.push(`Wardrobe Cut List (mm)`);
    lines.push(`Thickness: ${computed.thickness}mm`);
    lines.push(`Cabinet height: ${computed.cabinetHeightMm}mm`);
    lines.push(`Carcass depth: ${computed.depthCarcass}mm (overall ≈ ${computed.overallDepthMm}mm)`);
    lines.push("");

    for (const c of cutList.perCabinet) {
      lines.push(`Cabinet #${c.cabinetIndex} — ${c.cabinetWidthMm}mm (internal ${c.internalWidthMm}mm)`);
      for (const p of c.pieces) {
        const size = p.b == null ? `${p.a}mm` : `${p.a} × ${p.b} mm`;
        lines.push(`- ${p.part} ×${p.qty}: ${size}`);
      }
      lines.push("");
    }

    lines.push("TOTALS");
    for (const t of cutList.totals) {
      const size = t.b == null ? `${t.a}mm` : `${t.a} × ${t.b} mm`;
      lines.push(`- ${t.part} ×${t.qty}: ${size}`);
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

    const margin = 0.05;
    const z = -roomD / 2 + depthM / 2 + margin;

    let xCursor = -totalWidthM / 2;

    const items = widthsM.map((wM, i) => {
      xCursor += wM / 2;
      const item = {
        id: Date.now() + i,
        type: "wardrobe",
        dimensions: { width: wM, height: heightM, depth: depthM },
        position: [xCursor, y, z],
        meta: {
          doorType,
          hasDrawers,
          hasHangers,
          hasShelves,
          shelvesPerCabinet: hasShelves ? Math.max(0, toInt(shelvesPerCabinet, 0)) : 0,
          boardThicknessMm: computed.thickness,
          cabinetWidthMm: computed.widths[i],
          cabinetHeightMm: computed.cabinetHeightMm,
          internalWidthMm: computed.widths[i] - 2 * computed.thickness,
          carcassDepthMm: computed.depthCarcass,
        },
      };
      xCursor += wM / 2;
      return item;
    });

    onCreate(items);
    onClose();
  };

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <h2 style={{ margin: 0 }}>Wardrobe Builder (mm)</h2>
          <button onClick={onClose} style={closeBtn}>✕</button>
        </div>

        <p style={{ marginTop: 6, marginBottom: 14, opacity: 0.8 }}>
          Rules enforced: base ≥ 70mm, top filler ≥ 50mm, cabinet width ≥ 400mm, hanger carcass depth ≥ 600mm (≈620mm overall with doors).
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {/* Features */}
          <div style={card}>
            <div style={cardTitle}>Features</div>

            <div style={{ display: "grid", gap: 10 }}>
              <div>
                <label style={label}>Door type</label>
                <select style={input} value={doorType} onChange={(e) => setDoorType(e.target.value)}>
                  <option value="sliding">Sliding doors</option>
                  <option value="hinged">Hinged doors</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <label style={checkLabel}><input type="checkbox" checked={hasDrawers} onChange={(e) => setHasDrawers(e.target.checked)} />Drawers</label>
                <label style={checkLabel}><input type="checkbox" checked={hasHangers} onChange={(e) => setHasHangers(e.target.checked)} />Hangers</label>
                <label style={checkLabel}><input type="checkbox" checked={hasShelves} onChange={(e) => setHasShelves(e.target.checked)} />Shelves</label>
              </div>

              {hasShelves && (
                <div>
                  <label style={label}>Shelves per cabinet</label>
                  <input style={input} value={shelvesPerCabinet} onChange={(e) => setShelvesPerCabinet(toInt(e.target.value, 3))} />
                </div>
              )}

              <div>
                <label style={label}>Board thickness</label>
                <select style={input} value={boardThicknessMm} onChange={(e) => setBoardThicknessMm(toInt(e.target.value, 18))}>
                  <option value={10}>10mm</option>
                  <option value={15}>15mm</option>
                  <option value={18}>18mm (recommended)</option>
                  <option value={25}>25mm</option>
                </select>
              </div>

              <div>
                <label style={label}>Install type</label>
                <select style={input} value={installType} onChange={(e) => setInstallType(e.target.value)}>
                  <option value="between-walls">Between walls (built-in)</option>
                  <option value="left-open">Left side exposed</option>
                  <option value="right-open">Right side exposed</option>
                  <option value="freestanding">Freestanding</option>
                </select>
              </div>
            </div>
          </div>

          {/* Measurements */}
          <div style={card}>
            <div style={cardTitle}>Measurements (mm)</div>

            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={label}>Opening width</label>
                  <input style={input} value={openingWidthMm} onChange={(e) => setOpeningWidthMm(toInt(e.target.value, 2000))} />
                </div>
                <div>
                  <label style={label}>Opening height</label>
                  <input style={input} value={openingHeightMm} onChange={(e) => setOpeningHeightMm(toInt(e.target.value, 2400))} />
                </div>
              </div>

              <div>
                <label style={label}>Carcass depth (WITHOUT doors)</label>
                <input style={input} value={carcassDepthMm} onChange={(e) => setCarcassDepthMm(toInt(e.target.value, 600))} />
                <div style={{ fontSize: 12, opacity: 0.75, marginTop: 6 }}>
                  Overall depth ≈ carcass + 20mm doors = <b>{computed.overallDepthMm}mm</b>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={label}>Base height (≥70)</label>
                  <input style={input} value={baseMm} onChange={(e) => setBaseMm(toInt(e.target.value, 70))} />
                </div>
                <div>
                  <label style={label}>Top filler (≥50)</label>
                  <input style={input} value={topFillerMm} onChange={(e) => setTopFillerMm(toInt(e.target.value, 50))} />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={label}>Left gap</label>
                  <input style={input} value={leftGapMm} onChange={(e) => setLeftGapMm(toInt(e.target.value, 10))} />
                </div>
                <div>
                  <label style={label}>Right gap</label>
                  <input style={input} value={rightGapMm} onChange={(e) => setRightGapMm(toInt(e.target.value, 10))} />
                </div>
              </div>

              <div style={{ fontSize: 12, opacity: 0.85 }}>
                Cabinet height = opening height − base − top filler = <b>{computed.cabinetHeightMm}mm</b>
              </div>
            </div>
          </div>

          {/* Cabinets */}
          <div style={card}>
            <div style={cardTitle}>Cabinets</div>

            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={label}>Cabinet count</label>
                  <input style={input} value={cabinetCount} onChange={(e) => setCabinetCount(toInt(e.target.value, 2))} />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <label style={checkLabel}><input type="checkbox" checked={equalWidths} onChange={(e) => setEqualWidths(e.target.checked)} />Equal widths</label>
                </div>
              </div>

              {!equalWidths && (
                <div>
                  <label style={label}>Custom widths (mm) — must sum exactly</label>
                  <input style={input} value={customWidthsText} onChange={(e) => setCustomWidthsText(e.target.value)} placeholder="e.g. 1000 1000" />
                </div>
              )}

              <div style={{ fontSize: 12, opacity: 0.85 }}>
                Usable width = opening − gaps − end panels = <b>{computed.usableWidthMm}mm</b>
              </div>

              <div style={{ padding: 10, borderRadius: 10, background: "rgba(0,0,0,0.04)" }}>
                <div style={{ fontWeight: 1000, marginBottom: 6 }}>Calculated cabinet widths</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {computed.widths.map((w, i) => (
                    <span key={i} style={{ padding: "6px 10px", borderRadius: 999, background: "white", border: "1px solid rgba(0,0,0,0.1)" }}>
                      #{i + 1}: {w}mm
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Status */}
          <div style={card}>
            <div style={cardTitle}>Status</div>

            {computed.errors.length ? (
              <div style={{ background: "rgba(255,0,0,0.08)", border: "1px solid rgba(255,0,0,0.25)", padding: 10, borderRadius: 10 }}>
                <div style={{ fontWeight: 1000, marginBottom: 6, color: "#b10000" }}>Fix these:</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {computed.errors.map((e, idx) => <li key={idx} style={{ marginBottom: 4 }}>{e}</li>)}
                </ul>
              </div>
            ) : (
              <div style={{ background: "rgba(0,180,0,0.08)", border: "1px solid rgba(0,180,0,0.25)", padding: 10, borderRadius: 10 }}>
                <div style={{ fontWeight: 1000 }}>Looks good ✅</div>
              </div>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button onClick={onClose} style={btnGhost}>Cancel</button>
              <button disabled={!canCreate} onClick={createWardrobes} style={{ ...btnPrimary, opacity: canCreate ? 1 : 0.5 }}>
                Create Wardrobe
              </button>
            </div>
          </div>

          {/* ✅ CUT LIST (this is what you're missing) */}
          <div style={{ ...card, gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div style={cardTitle}>Cut List (mm)</div>
              <button onClick={copyCutList} style={btnGhost}>Copy</button>
            </div>

            <div style={{ padding: 10, borderRadius: 10, background: "rgba(0,0,0,0.04)", marginBottom: 12 }}>
              <div style={{ fontWeight: 1000, marginBottom: 6 }}>TOTALS</div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>Part</th>
                      <th style={th}>Qty</th>
                      <th style={th}>Size (mm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cutList.totals.map((t, idx) => (
                      <tr key={idx}>
                        <td style={td}>{t.part}</td>
                        <td style={td}>{t.qty}</td>
                        <td style={td}>{t.b == null ? `${t.a}mm` : `${t.a} × ${t.b} mm`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: "grid", gap: 10 }}>
              {cutList.perCabinet.map((c) => (
                <div key={c.cabinetIndex} style={{ border: "1px solid rgba(0,0,0,0.10)", borderRadius: 12, padding: 10 }}>
                  <div style={{ fontWeight: 1000, marginBottom: 6 }}>
                    Cabinet #{c.cabinetIndex} — {c.cabinetWidthMm}mm (internal {c.internalWidthMm}mm)
                  </div>

                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr>
                          <th style={th}>Part</th>
                          <th style={th}>Qty</th>
                          <th style={th}>Size (mm)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.pieces.map((p, idx) => (
                          <tr key={idx}>
                            <td style={td}>{p.part}</td>
                            <td style={td}>{p.qty}</td>
                            <td style={td}>{p.b == null ? `${p.a}mm` : `${p.a} × ${p.b} mm`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* styles */
const overlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.55)",
  zIndex: 10000,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
};

const modal = {
  width: "min(980px, 96vw)",
  maxHeight: "92vh",
  overflowY: "auto",
  background: "white",
  borderRadius: 14,
  padding: 16,
  boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
};

const closeBtn = {
  width: 40,
  height: 40,
  borderRadius: 10,
  border: "1px solid rgba(0,0,0,0.15)",
  background: "rgba(0,0,0,0.05)",
  cursor: "pointer",
  fontWeight: 900,
};

const card = { border: "1px solid rgba(0,0,0,0.10)", borderRadius: 12, padding: 12, background: "white" };
const cardTitle = { fontWeight: 1000, marginBottom: 10 };
const label = { display: "block", fontSize: 12, fontWeight: 900, marginBottom: 6, opacity: 0.85 };

const input = { width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(0,0,0,0.15)", outline: "none" };
const checkLabel = { display: "flex", alignItems: "center", gap: 8, fontWeight: 900, fontSize: 13 };

const btnPrimary = { flex: 1, padding: "12px 14px", borderRadius: 12, border: "none", background: "#2c3e50", color: "white", fontWeight: 1000, cursor: "pointer" };
const btnGhost = { padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(0,0,0,0.15)", background: "white", fontWeight: 1000, cursor: "pointer" };

const th = { textAlign: "left", fontSize: 12, padding: "8px 8px", borderBottom: "1px solid rgba(0,0,0,0.12)" };
const td = { fontSize: 12, padding: "8px 8px", borderBottom: "1px solid rgba(0,0,0,0.08)" };
