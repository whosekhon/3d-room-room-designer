import React, { useState } from "react";
import api from "../api";
import { useAuth } from "./AuthContext";
import AuthPage from "./AuthPage";
import { sanitizeInternalPath } from "./returnTo";

function AuthScreen() {
  const { login } = useAuth();
  const returnTo = sanitizeInternalPath(
    `${window.location.pathname}${window.location.search}${window.location.hash}` || "/room-designer/",
    "/room-designer/"
  );
  const [mode, setMode] = useState("login");
  const [info, setInfo] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);

  const doSignup = async (nameInput, emailInput, passwordInput) => {
    setErr(""); setInfo(""); setLoading(true); setShowResend(false);
    try {
      // nameInput is intentionally accepted for UI compatibility (API currently uses email/password)
      void nameInput;

      const res = await api.post("/auth/register", { name: nameInput || emailInput.split('@')[0], email: emailInput, password: passwordInput });
      setInfo(res.data.message || "Check your email to verify.");
      setMode("login");
    } catch (e) {
      setErr(e?.response?.data?.error || "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  const doLogin = async (emailInput, passwordInput) => {
    setErr(""); setInfo(""); setLoading(true); setShowResend(false);
    try {
      await login(emailInput, passwordInput);
      window.location.replace(returnTo);
    } catch (e) {
      const apiErr = e?.response?.data;
      setErr(apiErr?.error || "Login failed");
      if (apiErr?.code === 'EMAIL_NOT_VERIFIED' || /not verified/i.test(apiErr?.error || '')) {
        setShowResend(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    if (!mode || mode !== 'login') return;
    const emailInput = document.getElementById('email')?.value?.trim?.() || '';
    if (!emailInput) {
      setErr('Please enter your email to resend verification.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/resend-verification', { email: emailInput });
      setInfo(res?.data?.message || 'Verification email resent.');
      setErr('');
    } catch (e) {
      setErr(e?.response?.data?.error || 'Failed to resend verification email');
    } finally {
      setLoading(false);
    }
  };

  const handleSocial = async (provider) => {
    setErr('');
    if (provider !== 'google') {
      setInfo(`${provider.charAt(0).toUpperCase() + provider.slice(1)} auth is not connected yet.`);
      return;
    }
    window.location.href = `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  };

  return (
    <AuthPage
      initialMode={mode}
      loading={loading}
      info={info}
      error={err}
      onLogin={async (emailInput, passwordInput) => {
        await doLogin(emailInput, passwordInput);
      }}
      onSignup={async (nameInput, emailInput, passwordInput) => {
        await doSignup(nameInput, emailInput, passwordInput);
      }}
      onSocial={handleSocial}
      onResendVerification={showResend ? resendVerification : undefined}
    />
  );
}

export default AuthScreen;
