import React, { useEffect, useState } from "react";
import api from "../api";
import { THEME } from "../theme";

export default function VerifyEmail() {
  const [msg, setMsg] = useState("Verifying...");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");

    if (!token) {
      setMsg("Missing token.");
      return;
    }

    (async () => {
      try {
        const res = await api.get(`/auth/verify?token=${encodeURIComponent(token)}`);
        setOk(true);
        setMsg(res.data.message || "Verified. You can now login.");
      } catch (e) {
        setOk(false);
        setMsg(e?.response?.data?.error || "Verification failed.");
      }
    })();
  }, []);

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      display: "grid",
      placeItems: "center",
      background: `linear-gradient(135deg, ${THEME.colors.primary} 0%, #1e1b4b 100%)`,
      fontFamily: THEME.typography.fontFamily
    }}>
      <div style={{
        width: 450,
        maxWidth: "92vw",
        ...THEME.glass.modal,
        borderRadius: THEME.radius.xl,
        padding: 40,
        textAlign: 'center'
      }}>
        <div style={{ fontSize: '3rem', marginBottom: 16 }}>
          {ok ? "✅" : "⚠️"}
        </div>
        <h2 style={{ ...THEME.typography.h2, margin: "0 0 16px 0", color: THEME.colors.text.main }}>
          {ok ? "Email Verified" : "Verification Issue"}
        </h2>
        <p style={{ ...THEME.typography.body, color: THEME.colors.text.secondary, marginBottom: 24, fontSize: '1.1rem' }}>
          {msg}
        </p>

        <a href="/" style={{
          display: 'inline-block',
          textDecoration: 'none',
          color: THEME.colors.primary,
          fontWeight: 600,
          fontSize: '1rem',
          padding: '10px 20px',
          border: `1px solid ${THEME.colors.primary}30`,
          borderRadius: THEME.radius.md,
          background: 'rgba(79, 70, 229, 0.05)',
          transition: 'all 0.2s'
        }}>
          Back to Login
        </a>
      </div>
    </div>
  );
}
