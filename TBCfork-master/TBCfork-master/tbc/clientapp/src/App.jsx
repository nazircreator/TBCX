import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { listBots, getBot, deleteBot, startBot, stopBot, getContainers, listSchemas, getSchema, postSchema, createBot, rebuildBot } from './api/api';
import NodeEditor from './components/NodeEditor';
import ThemeToggle from './components/ThemeToggle';
import useTheme from './hooks/useTheme';

import './theme.css';
import './App.css';
import './BotList.css';
import './Loading.css';

const STATUS_LABEL = {
    running: 'Работает',
    stopped: 'Остановлен',
    missing: 'Не развёрнут'
};

const FILTERS = [
    ['all', 'Все'],
    ['running', 'Работают'],
    ['stopped', 'Остановлены'],
    ['missing', 'Не развёрнуты'],
];

function Toast({ message, tone, onClose }) {
    useEffect(() => {
        const t = setTimeout(onClose, 4600);
        return () => clearTimeout(t);
    }, [message, onClose]);

    return (
        <div className={`toast ${tone}`} role="status">
            <span className="toast-text">{message}</span>
            <button className="icon-button" onClick={onClose} aria-label="Закрыть">
                <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor"
                    strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M3.4 3.4 12.6 12.6M12.6 3.4 3.4 12.6" />
                </svg>
            </button>
        </div>
    );
}

export default function App() {
    const { theme, toggleTheme } = useTheme();

    const [mode, setMode] = useState('list');
    const [bots, setBots] = useState([]);
    const [containers, setContainers] = useState([]);
    const [selected, setSelected] = useState(null);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [toast, setToast] = useState(null);

    const notify = useCallback((message, tone = 'success') => {
        setToast({ message, tone, id: Date.now() });
    }, []);

    useEffect(() => {
        fetchData();
    }, []);

    async function fetchData() {
        setLoading(true);
        try {
            const [botList, contList] = await Promise.all([
                listBots(),
                getContainers()
            ]);
            setBots(botList);
            setContainers(contList);
        } catch (e) {
            notify('Не удалось загрузить данные: ' + e.message, 'error');
        } finally {
            setLoading(false);
        }
    }

    function startNew() {
        setSelected(null);
        setMode('new');
    }

    function openEdit(bot) {
        getBot(bot.id)
            .then(full => {
                setSelected(full);
                setMode('edit');
            })
            .catch(e => notify('Не удалось загрузить конфигурацию: ' + e.message, 'error'));
    }

    async function remove(bot) {
        if (!window.confirm(`Удалить бота «${bot.name}»?`)) return;
        try {
            await deleteBot(bot.id);
            await fetchData();
            notify(`Бот «${bot.name}» удалён`);
        } catch (e) {
            notify('Не удалось удалить: ' + e.message, 'error');
        }
    }

    const handleStart = async bot => {
        try {
            await startBot(bot.id);
            await fetchData();
            notify(`Бот «${bot.name}» развёрнут`);
        } catch (e) {
            notify('Развёртывание не удалось: ' + e.message, 'error');
        }
    };

    const handleStop = async bot => {
        try {
            await stopBot(bot.id);
            await fetchData();
            notify(`Бот «${bot.name}» остановлен`);
        } catch (e) {
            notify('Не удалось остановить: ' + e.message, 'error');
        }
    };

    const onDone = async () => {
        await fetchData();
        setMode('list');
        notify('Схема сохранена');
    };

    const decorated = useMemo(() => bots.map(b => {
        const ctr = containers.find(c => c.id === b.containerId);
        let state = 'missing';
        if (ctr) state = ctr.status === 'running' ? 'running' : 'stopped';
        return { ...b, ctr, state };
    }), [bots, containers]);

    const visibleBots = useMemo(() => {
        const q = query.trim().toLowerCase();
        return decorated.filter(b => {
            if (filter !== 'all' && b.state !== filter) return false;
            if (!q) return true;
            return b.name.toLowerCase().includes(q)
                || (b.status || '').toLowerCase().includes(q)
                || (b.adminId || '').toLowerCase().includes(q);
        });
    }, [decorated, query, filter]);

    return (
        <div className="app-shell">
            <header className="topbar">
                <span className="brand-title">TBC</span>
                <ThemeToggle theme={theme} onToggle={toggleTheme} />
            </header>

            <main className="app-main">
                {mode === 'list' && (
                    loading
                        ? <div className="view-wrap">
                            <div className="loading-panel">
                                <span className="spinner" />
                                Загрузка
                            </div>
                        </div>
                        : <div className="view-wrap">
                            <div className="panel">
                                <div className="panel-head">
                                    <h2>Боты</h2>
                                    <button className="app-button" onClick={startNew}>
                                        Создать
                                    </button>
                                </div>

                                <div className="toolbar">
                                    <div className="search-box">
                                        <span className="search-icon" aria-hidden="true">
                                            <svg viewBox="0 0 16 16" width="14" height="14"
                                                fill="none" stroke="currentColor" strokeWidth="1.6"
                                                strokeLinecap="round">
                                                <circle cx="7" cy="7" r="4.6" />
                                                <path d="m10.6 10.6 3 3" />
                                            </svg>
                                        </span>
                                        <input
                                            value={query}
                                            onChange={e => setQuery(e.target.value)}
                                            placeholder="Поиск"
                                            aria-label="Поиск"
                                        />
                                    </div>
                                    <div className="filter-tabs">
                                        {FILTERS.map(([key, label]) => (
                                            <button
                                                key={key}
                                                className={filter === key ? 'active' : ''}
                                                onClick={() => setFilter(key)}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {visibleBots.length === 0 ? (
                                    <div className="empty-note">
                                        {decorated.length === 0 ? 'Ботов нет' : 'Нет совпадений'}
                                    </div>
                                ) : (
                                    <ul className="bot-list">
                                        {visibleBots.map(b => (
                                            <li key={b.id} className={`bot-row ${b.state}`}>
                                                <div className="bot-info">
                                                    <div className="bot-text">
                                                        <span className="bot-name">{b.name}</span>
                                                        <div className="bot-meta">
                                                            <span className={`chip ${b.state}`}>
                                                                <span className="dot" />
                                                                {STATUS_LABEL[b.state]}
                                                            </span>
                                                            {b.adminId && <code>{b.adminId}</code>}
                                                            {b.ctr && (
                                                                <a
                                                                    className="bot-link"
                                                                    href={`/bots/${b.ctr.name}/`}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                >
                                                                    Панель
                                                                </a>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="button-group">
                                                    {b.state !== 'running' && (
                                                        <button className="app-button sm" onClick={() => handleStart(b)}>
                                                            {b.ctr ? 'Запустить' : 'Развернуть'}
                                                        </button>
                                                    )}
                                                    {b.state === 'running' && (
                                                        <button className="app-button outline sm" onClick={() => handleStop(b)}>
                                                            Остановить
                                                        </button>
                                                    )}
                                                    <button className="app-button outline sm" onClick={() => openEdit(b)}>
                                                        Изменить
                                                    </button>
                                                    <button className="app-button danger outline sm" onClick={() => remove(b)}>
                                                        Удалить
                                                    </button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                )}

                {(mode === 'new' || (mode === 'edit' && selected)) && (
                    <div className="view-wrap">
                        <NodeEditor
                            botId={mode === 'edit' ? selected.id : null}
                            initialName={mode === 'edit' ? selected.name : ''}
                            initialToken={mode === 'edit' ? selected.telegramToken : ''}
                            initialAdminId={mode === 'edit' ? selected.adminId : ''}
                            onBack={() => setMode('list')}
                            onCreated={onDone}
                            onRebuilt={onDone}
                        />
                    </div>
                )}
            </main>

            {toast && (
                <Toast
                    key={toast.id}
                    message={toast.message}
                    tone={toast.tone}
                    onClose={() => setToast(null)}
                />
            )}
        </div>
    );
}
