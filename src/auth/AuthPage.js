import React, { useEffect, useMemo, useState } from 'react';
import styles from './AuthUI.module.css';
import CursorParallaxBackground from './CursorParallaxBackground';

// Single brand config as requested
export const BRAND = {
  appName: 'Room Designer',
  logoSrc: '/logo.png',
};

function IconUser(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M12 12.25a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4.75 19.5a7.25 7.25 0 0 1 14.5 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function IconEmail(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="3.75" y="5.75" width="16.5" height="12.5" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="m5 7.75 7 5 7-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconLock(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 10.5V8a4 4 0 1 1 8 0v2.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function IconEye(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M2.8 12S6.2 6.5 12 6.5 21.2 12 21.2 12 17.8 17.5 12 17.5 2.8 12 2.8 12Z" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function IconEyeOff(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M3.2 4.2 20.8 19.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M10.45 6.67A10.7 10.7 0 0 1 12 6.5c5.8 0 9.2 5.5 9.2 5.5a16.8 16.8 0 0 1-2.56 2.98" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.5 13.6a2.7 2.7 0 0 1-3.1-3.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M6.75 9.05A16 16 0 0 0 2.8 12s3.4 5.5 9.2 5.5c1.1 0 2.1-.2 3-.54" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function InputField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  leftIcon,
  rightIcon,
  onRightIconClick,
  rightIconLabel,
  error,
  placeholder,
  autoComplete,
}) {
  return (
    <div className={styles.fieldWrap}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <div className={styles.inputShell}>
        <span className={styles.leftIcon} aria-hidden="true">{leftIcon}</span>
        <input
          id={id}
          className={styles.input}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />

        {rightIcon && !onRightIconClick && (
          <span className={styles.rightIcon} aria-hidden="true">{rightIcon}</span>
        )}

        {rightIcon && onRightIconClick && (
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onRightIconClick}
            aria-label={rightIconLabel}
          >
            {rightIcon}
          </button>
        )}
      </div>

      {error ? (
        <div id={`${id}-error`} className={styles.errorText}>{error}</div>
      ) : null}
    </div>
  );
}

function SocialButtons({ loading, onSocial }) {
  return (
    <div className={styles.socialRow}>
      <button type="button" className={styles.socialBtn} disabled={loading} onClick={() => onSocial('google')}>
        <span className={styles.socialGlyph} aria-hidden="true">G</span>
        <span>Google</span>
      </button>
      <button type="button" className={styles.socialBtn} disabled={loading} onClick={() => onSocial('facebook')}>
        <span className={styles.socialGlyph} aria-hidden="true">f</span>
        <span>Facebook</span>
      </button>
      <button type="button" className={styles.socialBtn} disabled={loading} onClick={() => onSocial('github')}>
        <span className={styles.socialGlyph} aria-hidden="true">⌘</span>
        <span>GitHub</span>
      </button>
    </div>
  );
}

function AuthCard({
  mode,
  loading,
  info,
  error,
  fields,
  onFields,
  onSwitchMode,
  onSubmit,
  onSocial,
  onResendVerification,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const isSignup = mode === 'signup';

  const validation = useMemo(() => {
    const out = {};

    if (isSignup && !fields.name.trim()) {
      out.name = 'Full name is required';
    }
    if (!isValidEmail(fields.email)) {
      out.email = 'Please enter a valid email address';
    }
    if (fields.password.length < 8) {
      out.password = 'Password must be at least 8 characters long';
    }
    if (isSignup && fields.confirmPassword !== fields.password) {
      out.confirmPassword = 'Passwords do not match';
    }

    return out;
  }, [fields, isSignup]);

  const isValid = Object.keys(validation).length === 0;

  const title = isSignup ? 'Create Account' : 'Welcome Back';
  const subtitle = isSignup
    ? 'Join us and start designing your dream space'
    : 'Sign in to continue your room design journey';

  return (
    <section
      className={`${styles.cardShell} ${!isSignup ? styles.cardShellCompact : ''}`}
      aria-label={isSignup ? 'Sign up form' : 'Login form'}
    >
      <div className={styles.cardGlow} aria-hidden="true" />
      <div className={styles.card}>
        <header className={styles.logoWrap}>
          <div className={styles.logoBox}>
            <img
              src={BRAND.logoSrc}
              alt={`${BRAND.appName} logo`}
              className={styles.logoImg}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/logo192.png';
              }}
            />
          </div>
          <div className={styles.brandName}>{BRAND.appName}</div>
        </header>

        <div className={`${styles.formPanel} ${!isSignup ? styles.formPanelCompact : ''}`}>
          <div className={styles.modeSwitch} role="tablist" aria-label="Authentication mode switch">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              className={`${styles.modeBtn} ${!isSignup ? styles.modeBtnActive : ''}`}
              onClick={() => onSwitchMode('login')}
              disabled={loading}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              className={`${styles.modeBtn} ${isSignup ? styles.modeBtnActive : ''}`}
              onClick={() => onSwitchMode('signup')}
              disabled={loading}
            >
              Sign up
            </button>
          </div>

          <h1 className={`${styles.title} ${!isSignup ? styles.titleCompact : ''}`}>{title}</h1>
          <p className={`${styles.subtitle} ${!isSignup ? styles.subtitleCompact : ''}`}>{subtitle}</p>

          {error ? <div className={styles.bannerError}>{error}</div> : null}
          {onResendVerification ? (
            <div style={{ marginBottom: 10 }}>
              <button type="button" className={styles.bottomLink} onClick={onResendVerification} disabled={loading}>
                Resend verification email
              </button>
            </div>
          ) : null}
          {info ? <div className={styles.bannerInfo}>{info}</div> : null}

          <SocialButtons loading={loading} onSocial={onSocial} />

          <div className={styles.divider}>{isSignup ? 'or sign up with email' : 'or login with email'}</div>

          <form
            className={`${styles.form} ${!isSignup ? styles.formCompact : ''}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (isValid && !loading) onSubmit();
            }}
          >
            {isSignup && (
              <InputField
                id="name"
                label="Full Name *"
                value={fields.name}
                onChange={(v) => onFields({ ...fields, name: v })}
                leftIcon={<IconUser className={styles.inputIconSvg} />}
                error={validation.name}
                autoComplete="name"
              />
            )}

            <InputField
              id="email"
              label="Email Address *"
              type="email"
              value={fields.email}
              onChange={(v) => onFields({ ...fields, email: v })}
              leftIcon={<IconEmail className={styles.inputIconSvg} />}
              error={validation.email}
              autoComplete="email"
            />

            <InputField
              id="password"
              label="Password *"
              type={showPassword ? 'text' : 'password'}
              value={fields.password}
              onChange={(v) => onFields({ ...fields, password: v })}
              leftIcon={<IconLock className={styles.inputIconSvg} />}
              rightIcon={showPassword ? <IconEyeOff className={styles.inputIconSvg} /> : <IconEye className={styles.inputIconSvg} />}
              onRightIconClick={() => setShowPassword((s) => !s)}
              rightIconLabel={showPassword ? 'Hide password' : 'Show password'}
              error={validation.password}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
            />

            {isSignup && (
              <InputField
                id="confirmPassword"
                label="Confirm Password *"
                type={showConfirm ? 'text' : 'password'}
                value={fields.confirmPassword}
                onChange={(v) => onFields({ ...fields, confirmPassword: v })}
                leftIcon={<IconLock className={styles.inputIconSvg} />}
                rightIcon={showConfirm ? <IconEyeOff className={styles.inputIconSvg} /> : <IconEye className={styles.inputIconSvg} />}
                onRightIconClick={() => setShowConfirm((s) => !s)}
                rightIconLabel={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                error={validation.confirmPassword}
                autoComplete="new-password"
              />
            )}

            {isSignup ? <div className={styles.helper}>Password must be at least 8 characters long</div> : null}

            <button type="submit" className={styles.submitBtn} disabled={loading || !isValid}>
              {loading ? (isSignup ? 'Creating...' : 'Logging in...') : (isSignup ? 'Create Account' : 'Login')}
            </button>
          </form>

          <div className={styles.bottomRow}>
            {isSignup ? 'Already have an account?' : "Don't have an account?"}
            <button
              type="button"
              className={styles.bottomLink}
              onClick={() => onSwitchMode(isSignup ? 'login' : 'signup')}
              disabled={loading}
            >
              {isSignup ? 'Log in' : 'Sign up'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function AuthPage({
  onLogin,
  onSignup,
  onSocial,
  initialMode = 'login',
  loading = false,
  info = '',
  error = '',
  onResendVerification,
}) {
  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'login');
  const [fields, setFields] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const handleSubmit = async () => {
    if (mode === 'signup') {
      await onSignup(fields.name.trim(), fields.email.trim(), fields.password);
      return;
    }
    await onLogin(fields.email.trim(), fields.password);
  };

  useEffect(() => {
    setMode(initialMode === 'signup' ? 'signup' : 'login');
  }, [initialMode]);

  useEffect(() => {
    // Allow normal mouse-wheel scrolling while auth screen is mounted.
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevRootOverflow = root ? root.style.overflow : '';

    html.style.overflow = 'auto';
    body.style.overflow = 'auto';
    if (root) root.style.overflow = 'auto';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      if (root) root.style.overflow = prevRootOverflow;
    };
  }, []);

  const scrollDown = () => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  return (
    <div className={styles.page}>
      <CursorParallaxBackground />

      <main className={styles.pageContent}>
        <AuthCard
          mode={mode}
          loading={loading}
          info={info}
          error={error}
          fields={fields}
          onFields={setFields}
          onSwitchMode={setMode}
          onSubmit={handleSubmit}
          onSocial={onSocial}
          onResendVerification={onResendVerification}
        />
      </main>

      <button
        type="button"
        className={styles.scrollDownBtn}
        onClick={scrollDown}
        aria-label="Scroll down"
      >
        Scroll down ↓
      </button>

      <div className={styles.pageBottomSpacer} aria-hidden="true" />
    </div>
  );
}
