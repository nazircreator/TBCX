import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'tbc.theme';
const THEMES = ['light', 'dark'];

function readStoredTheme() {
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (THEMES.includes(saved)) return saved;
    } catch {
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function useTheme() {
    const [theme, setTheme] = useState(readStoredTheme);

    useEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-theme', theme);
        root.style.colorScheme = theme;
        try {
            window.localStorage.setItem(STORAGE_KEY, theme);
        } catch {
        }
    }, [theme]);

    const toggleTheme = useCallback(() => {
        setTheme(current => (current === 'dark' ? 'light' : 'dark'));
    }, []);

    return { theme, setTheme, toggleTheme };
}
