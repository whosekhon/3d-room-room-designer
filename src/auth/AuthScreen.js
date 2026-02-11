import React, { useState } from "react";
import api from "../api";
import { useAuth } from "./AuthContext";
import { THEME, BUTTON_STYLES } from "../theme";

function AuthScreen() {
  const { login } = useAuth();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [info, setInfo] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const doSignup = async () => {
    setErr(""); setInfo(""); setLoading(true);
    try {
      const res = await api.post("/auth/signup", { email, password });
      setInfo(res.data.message || "Check your email to verify.");
      setMode("login");
    } catch (e) {
      setErr(e?.response?.data?.error || "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  const doLogin = async () => {
    setErr(""); setInfo(""); setLoading(true);
    try {
      await login(email, password);
    } catch (e) {
      setErr(e?.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setErr(""); setInfo(""); setLoading(true);
    try {
      const res = await api.post("/auth/resend-verification", { email });
      setInfo(res.data.message || "Sent.");
    } catch (e) {
      setErr(e?.response?.data?.error || "Failed to resend");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      display: "grid",
      placeItems: "center",
      background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, #1e1b4b 100%)`, // Deep indigo gradient
      fontFamily: THEME.typography.fontFamily
    }}>
      <div style={{
        width: 420,
        maxWidth: "92vw",
        ...THEME.glass.modal,
        borderRadius: THEME.radius.xl,
        padding: 32,
      }}>

        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <h1 style={{ ...THEME.typography.h1, color: THEME.colors.primary, marginBottom: 8 }}>Welcome</h1>
          <p style={{ ...THEME.typography.body, color: THEME.colors.text.secondary }}>Enter your details to verify your account</p>
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 24, padding: 4, background: 'rgba(0,0,0,0.05)', borderRadius: THEME.radius.md }}>
          <button onClick={() => setMode("login")} style={tabStyle(mode === "login")}>Login</button>
          <button onClick={() => setMode("signup")} style={tabStyle(mode === "signup")}>Sign up</button>
        </div>

        {err && <div style={{ background: "#FEE2E2", color: THEME.colors.danger, padding: 12, borderRadius: THEME.radius.md, marginBottom: 16, fontSize: '0.9rem', fontWeight: 500 }}>{err}</div>}
        {info && <div style={{ background: "#DCFCE7", color: THEME.colors.secondary, padding: 12, borderRadius: THEME.radius.md, marginBottom: 16, fontSize: '0.9rem', fontWeight: 500 }}>{info}</div>}

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} placeholder="you@example.com" />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={labelStyle}>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} placeholder="••••••••" />
        </div>

        {mode === "signup" ? (
          <button disabled={loading} onClick={doSignup} style={btnMainStyle(loading)}>
            {loading ? "Creating..." : "Create Account"}
          </button>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <button disabled={loading} onClick={doLogin} style={btnMainStyle(loading)}>
              {loading ? "Logging in..." : "Login"}
            </button>
            <button disabled={loading || !email} onClick={resend} style={{ ...BUTTON_STYLES.ghost, width: '100%', fontSize: '0.85rem' }}>
              Resend verification email
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle = {
  display: "block",
  fontSize: "0.85rem",
  fontWeight: 600,
  marginBottom: 6,
  color: THEME.colors.text.main
};

function tabStyle(active) {
  return {
    flex: 1,
    padding: "8px 12px",
    fontWeight: 600,
    borderRadius: THEME.radius.sm,
    border: "none",
    background: active ? "white" : "transparent",
    color: active ? THEME.colors.primary : THEME.colors.text.secondary,
    cursor: "pointer",
    boxShadow: active ? THEME.shadows.sm : 'none',
    transition: 'all 0.2s'
  };
}

const inputStyle = {
  width: "100%",
  padding: "12px",
  borderRadius: THEME.radius.md,
  border: "1px solid #E5E7EB",
  outline: "none",
  fontFamily: THEME.typography.fontFamily,
  transition: 'border 0.2s',
  color: THEME.colors.text.main,
  boxSizing: 'border-box'
};

function btnMainStyle(disabled) {
  return {
    ...BUTTON_STYLES.primary,
    width: "100%",
    padding: 14,
    opacity: disabled ? 0.7 : 1,
    cursor: disabled ? "not-allowed" : "pointer",
  };
}

export default AuthScreen;
