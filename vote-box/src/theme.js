export const getTheme = (darkMode) =>
  darkMode
    ? {
        pageBg: '#020817',
        panel: '#0f172a',
        panelAlt: '#111827',
        softPanel: '#1e293b',
        border: '#334155',
        text: '#e2e8f0',
        muted: '#cbd5e1',
        accent: '#7dd3fc',
        accentSoft: '#082f49',
        success: '#4ade80',
        successSoft: '#14532d',
        warning: '#fbbf24',
        warningSoft: '#78350f',
        shadow: '0 20px 40px rgba(2, 6, 23, 0.5)',
      }
    : {
        pageBg: '#f8fafc',
        panel: '#ffffff',
        panelAlt: '#eff6ff',
        softPanel: '#f1f5f9',
        border: '#cbd5e1',
        text: '#0f172a',
        muted: '#475569',
        accent: '#2563eb',
        accentSoft: '#dbeafe',
        success: '#16a34a',
        successSoft: '#dcfce7',
        warning: '#f59e0b',
        warningSoft: '#fef3c7',
        shadow: '0 14px 28px rgba(15, 23, 42, 0.08)',
      };
