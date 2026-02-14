import React, { useState } from "react";
import api from "../api";
import { useAuth } from "./AuthContext";
import AuthPage from "./AuthPage";

function AuthScreen() {
  const { login } = useAuth();
  const [mode, setMode] = useState("login");
  const [info, setInfo] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const doSignup = async (nameInput, emailInput, passwordInput) => {
    setErr(""); setInfo(""); setLoading(true);
    try {
      // nameInput is intentionally accepted for UI compatibility (API currently uses email/password)
      void nameInput;

      const res = await api.post("/auth/signup", { email: emailInput, password: passwordInput });
      setInfo(res.data.message || "Check your email to verify.");
      setMode("login");
    } catch (e) {
      setErr(e?.response?.data?.error || "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  const doLogin = async (emailInput, passwordInput) => {
    setErr(""); setInfo(""); setLoading(true);
    try {
      await login(emailInput, passwordInput);
    } catch (e) {
      setErr(e?.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSocial = async (provider) => {
    setErr("");
    setInfo(`${provider.charAt(0).toUpperCase() + provider.slice(1)} auth is not connected yet.`);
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
    />
  );
}

export default AuthScreen;
