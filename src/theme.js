export const THEME = {
    colors: {
        primary: '#4f46e5', // Indigo 600
        primaryHover: '#4338ca', // Indigo 700
        secondary: '#10b981', // Emerald 500
        danger: '#ef4444', // Red 500
        text: {
            main: '#111827', // Gray 900
            secondary: '#4b5563', // Gray 600
            light: '#9ca3af', // Gray 400
        },
        background: '#f3f4f6', // Gray 100
        surface: 'white',
    },
    glass: {
        sidebar: {
            background: 'rgba(20, 20, 30, 0.85)',
            backdropFilter: 'blur(20px)',
            borderRight: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
        },
        panel: {
            background: 'rgba(20, 20, 30, 0.85)',
            backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.2)',
        },
        modal: {
            background: 'rgba(255, 255, 255, 0.9)',
            backdropFilter: 'blur(20px)',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)',
            border: '1px solid rgba(255, 255, 255, 0.5)',
        }
    },
    radius: {
        sm: '6px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        full: '9999px',
    },
    shadows: {
        sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        md: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
    },
    typography: {
        fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        h1: { fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.025em' },
        h2: { fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.025em' },
        body: { fontSize: '0.95rem', lineHeight: 1.5 },
        small: { fontSize: '0.85rem', lineHeight: 1.4 },
    }
};

export const BUTTON_STYLES = {
    primary: {
        background: THEME.colors.primary,
        color: 'white',
        padding: '10px 16px',
        borderRadius: THEME.radius.md,
        border: 'none',
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'all 0.2s',
        boxShadow: THEME.shadows.sm,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        justifyContent: 'center',
    },
    secondary: {
        background: 'white',
        color: THEME.colors.text.main,
        border: '1px solid #e5e7eb',
        padding: '10px 16px',
        borderRadius: THEME.radius.md,
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s',
        boxShadow: THEME.shadows.sm,
    },
    danger: {
        background: '#fee2e2',
        color: '#991b1b',
        border: '1px solid #fecaca',
        padding: '8px 12px',
        borderRadius: THEME.radius.md,
        fontWeight: 600,
        cursor: 'pointer',
        fontSize: '0.9rem',
    },
    ghost: {
        background: 'transparent',
        color: THEME.colors.text.secondary,
        border: 'none',
        cursor: 'pointer',
        padding: '8px',
        fontWeight: 500,
    }
};
