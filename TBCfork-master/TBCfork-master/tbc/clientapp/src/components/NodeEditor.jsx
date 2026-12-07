import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import ReactFlow, { ReactFlowProvider, Background, Controls } from 'reactflow';
import 'reactflow/dist/style.css';
import './NodeEditor.css';
import useFlow, { attachCallbacks } from '../hooks/useFlow';
import { listSchemas, getSchema, postSchema, createBot, rebuildBot } from '../api/api';
import NodeIcon from './NodeIcon';

const req = require.context('./nodes', false, /\.jsx$/);
const nodeTypes = req.keys().reduce((acc, path) => {
    const mod = req(path);
    const name = path.replace('./', '').replace('.jsx', '');
    acc[name] = mod.default;
    return acc;
}, {});

const PALETTE_META = {
    StartNode: { label: 'Старт' },
    TextNode: { label: 'Текст' },
    ActionNode: { label: 'Меню' },
    ButtonNode: { label: 'Кнопка' },
    QuestionNode: { label: 'Вопрос' },
    DelayNode: { label: 'Пауза' },
};

function serializeFlow(nodes, edges) {
    return {
        nodes: nodes.map(n => ({
            id: n.id,
            type: n.type,
            position: n.position,
            data: Object.fromEntries(
                Object.entries(n.data || {}).filter(([k]) => !k.startsWith('on'))
            ),
        })),
        edges: edges.map(e => ({
            id: e.id,
            source: e.source,
            target: e.target,
            data: e.data || {},
        })),
    };
}

const flowKey = (nodes, edges) => JSON.stringify(serializeFlow(nodes, edges));

export default function NodeEditor({
    botId,
    initialName,
    initialToken,
    initialAdminId,
    onBack,
    onCreated,
    onRebuilt
}) {
    const [name, setName] = useState(initialName || '');
    const [token, setToken] = useState(initialToken || '');
    const [adminId, setadminId] = useState(
        initialAdminId === undefined || initialAdminId === null || initialAdminId === ''
            ? '0'
            : String(initialAdminId)
    );
    const [versions, setVersions] = useState([]);
    const [selectedVersion, setSelectedVersion] = useState(null);
    const [saving, setSaving] = useState(false);
    const [loadingSchema, setLoadingSchema] = useState(Boolean(botId));
    const [error, setError] = useState(null);
    const snapshotRef = useRef({ flow: flowKey([], []), name: initialName || '', token: initialToken || '', adminId: '' });
    const [dirty, setDirty] = useState(false);

    const {
        nodes,
        edges,
        onNodesChange,
        onEdgesChange,
        onConnect,
        onEdgeDoubleClick,
        onNodeDragStop,
        addNode,
        setNodes,
        setEdges
    } = useFlow();

    const applySchema = useCallback((schema) => {
        setNodes(attachCallbacks(schema.nodes || [], setNodes, setEdges));
        setEdges((schema.edges || []).map(e => ({
            ...e,
            markerEnd: e.markerEnd || { type: 'arrowclosed' },
            data: e.data || {}
        })));
    }, [setNodes, setEdges]);

    useEffect(() => {
        if (!botId) {
            snapshotRef.current = {
                flow: flowKey([], []),
                name: initialName || '',
                token: initialToken || '',
                adminId: '0'
            };
            return;
        }
        let cancelled = false;
        (async () => {
            setLoadingSchema(true);
            try {
                const vs = await listSchemas(botId);
                if (cancelled) return;
                setVersions(vs);
                if (!vs.length) return;

                const latest = vs[0];
                setSelectedVersion(latest.id);
                const schema = await getSchema(botId, latest.id);
                if (cancelled) return;
                applySchema(schema);
            } catch (e) {
                if (!cancelled) setError('Не удалось загрузить схему: ' + e.message);
            } finally {
                if (!cancelled) setLoadingSchema(false);
            }
        })();
        return () => { cancelled = true; };
    }, [botId, applySchema, initialName, initialToken]);

    useEffect(() => {
        if (loadingSchema) return;
        snapshotRef.current = {
            flow: flowKey(nodes, edges),
            name: initialName || '',
            token: initialToken || '',
            adminId: initialAdminId === undefined || initialAdminId === null || initialAdminId === ''
                ? '0'
                : String(initialAdminId)
        };
        setDirty(false);
    }, [loadingSchema, botId]);

    useEffect(() => {
        if (loadingSchema) return;
        const snap = snapshotRef.current;
        setDirty(
            flowKey(nodes, edges) !== snap.flow ||
            name !== snap.name ||
            token !== snap.token ||
            adminId !== snap.adminId
        );
    }, [nodes, edges, name, token, adminId, loadingSchema]);

    const handleSave = async () => {
        if (saving) return;
        setError(null);

        if (!name.trim()) {
            setError('Укажите имя бота.');
            return;
        }
        if (!token.trim()) {
            setError('Укажите Telegram-токен.');
            return;
        }
        if (!/^-?\d+$/.test(String(adminId).trim())) {
            setError('Admin Chat ID должен быть числом (например, 1202503239).');
            return;
        }
        if (!nodes.length) {
            setError('Добавьте хотя бы одну ноду на канвас.');
            return;
        }

        setSaving(true);
        try {
            const schema = serializeFlow(nodes, edges);
            if (!botId) {
                const dto = await createBot({
                    name: name.trim(),
                    telegramToken: token.trim(),
                    adminId: String(adminId).trim(),
                    schema
                });
                onCreated(dto);
            } else {
                await postSchema(botId, schema);
                const vs = await listSchemas(botId);
                setVersions(vs);
                setSelectedVersion(vs[0]?.id ?? null);
                await rebuildBot(botId, {
                    name: name.trim(),
                    telegramToken: token.trim(),
                    adminId: String(adminId).trim()
                });
                onRebuilt();
            }
            snapshotRef.current = {
                flow: flowKey(nodes, edges),
                name: name.trim(),
                token: token.trim(),
                adminId: String(adminId).trim()
            };
            setDirty(false);
        } catch (e) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    };

    const loadVersion = async (vid) => {
        if (!vid) return;
        setSelectedVersion(vid);
        try {
            const schema = await getSchema(botId, vid);
            applySchema(schema);
            snapshotRef.current = { ...snapshotRef.current, flow: flowKey(schema.nodes || [], schema.edges || []) };
            setDirty(false);
        } catch (e) {
            setError('Не удалось загрузить версию: ' + e.message);
        }
    };

    const palette = useMemo(() => Object.keys(nodeTypes).map(t => ({
        type: t,
        label: PALETTE_META[t]?.label ?? t
    })), []);

    return (
        <div className="node-editor-container">
            <aside className="sidebar">
                <div className="sidebar-head">
                    <button className="app-button ghost sm" onClick={onBack}>Назад</button>
                </div>
                <h3>{botId ? 'Бот' : 'Новый бот'}</h3>

                <label className="sidebar-field">
                    Имя бота
                    <input
                        className="form-input"
                        value={name}
                        placeholder="Например, GSTU2_bot"
                        onChange={e => setName(e.target.value)}
                    />
                </label>
                <label className="sidebar-field">
                    Telegram-токен
                    <input
                        className="form-input"
                        value={token}
                        placeholder="123456:ABC-DEF…"
                        onChange={e => setToken(e.target.value)}
                    />
                </label>
                <label className="sidebar-field">
                    Chat ID админа
                    <input
                        className="form-input"
                        value={adminId}
                        inputMode="numeric"
                        placeholder="1202503239"
                        onChange={e => setadminId(e.target.value)}
                    />
                </label>

                <div className="sidebar-actions">
                    <button
                        className="app-button"
                        disabled={!dirty || saving || loadingSchema}
                        onClick={handleSave}
                    >
                        {saving ? 'Сохранение и сборка…' : (botId ? 'Сохранить и пересобрать' : 'Создать и запустить')}
                    </button>
                </div>

                {error && (
                    <div className="form-error">{error}</div>
                )}

                {botId && versions.length > 0 && (
                    <div className="section">
                        <div className="stack-8">
                            <select
                                    className="form-select"
                                    value={selectedVersion || ''}
                                    onChange={async e => {
                                        const vid = Number(e.target.value);
                                        await loadVersion(vid);
                                    }}
                                >
                                    <option value="" disabled>Версия</option>
                                    {versions.map(v =>
                                        <option key={v.id} value={v.id}>
                                            {new Date(v.createdAt).toLocaleString()}
                                        </option>
                                    )}
                                </select>
                                <button
                                    className="app-button outline sm"
                                    onClick={() => loadVersion(selectedVersion)}
                                >
                                    Загрузить
                                </button>
                            </div>
                    </div>
                )}

                <div className="section">
                    <div className="node-palette">
                        {palette.map(p => (
                            <button key={p.type} onClick={() => addNode(p.type)} title={p.type}>
                                <NodeIcon type={p.type} size={14} />
                                <span className="palette-label">{p.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </aside>

            <div className="canvas-area">
                <ReactFlowProvider>
                    <ReactFlow
                        nodes={nodes}
                        edges={edges}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onConnect={onConnect}
                        onEdgeDoubleClick={onEdgeDoubleClick}
                        onNodeDragStop={onNodeDragStop}
                        nodeTypes={nodeTypes}
                        fitView
                        proOptions={{ hideAttribution: false }}
                    >
                        <Background gap={20} size={1} color="var(--bg-grid)" />
                        <Controls showInteractive={false} />
                    </ReactFlow>
                </ReactFlowProvider>

                {dirty && (
                    <div className="canvas-badge">
                        <span className="chip neutral">Есть изменения</span>
                    </div>
                )}

                {nodes.length === 0 && !loadingSchema && (
                    <div className="canvas-empty">
                        <span className="empty-title">Пустая схема</span>
                    </div>
                )}

                {loadingSchema && (
                    <div className="canvas-empty">
                        <span className="spinner" />
                        <span className="empty-title">Загрузка</span>
                    </div>
                )}
            </div>
        </div>
    );
}
