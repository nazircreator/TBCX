import React from 'react';


export default function ThemeToggle({ theme, onToggle }) {
    const isDark = theme === 'dark';

    return (
        <button
            type="button"
            className="theme-toggle"
            onClick={onToggle}
            aria-label={isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
            title={isDark ? 'Светлая тема' : 'Тёмная тема'}
        >
            <span className="theme-toggle-icon" aria-hidden="true">
                {isDark ? (
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none"
                        stroke="currentColor" strokeWidth="1.7"
                        strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="4.2" />
                        <path d="M12 2.6v2.2M12 19.2v2.2M4.4 12H2.2M21.8 12h-2.2M6.3 6.3 4.8 4.8M19.2 19.2l-1.5-1.5M17.7 6.3l1.5-1.5M4.8 19.2l1.5-1.5" />
                    </svg>
                ) : (
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none"
                        stroke="currentColor" strokeWidth="1.7"
                        strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.6 8.6 0 1 0 10.6 10.6Z" />
                    </svg>
                )}
            </span>
        </button>
    );
}
