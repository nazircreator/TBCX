import React, { useState } from 'react';
import { Handle, Position } from 'reactflow';
import InlineNodeEditor from '../InlineNodeEditor';
import NodeIcon from '../NodeIcon';
import './NodeStyles.css';

export default function StartNode({ id, data }) {
    const [editing, setEditing] = useState(false);

    const schemaFields = [
        { name: 'command', label: 'Команда запуска', type: 'text' },
    ];

    const handleSave = upd => {
        data.onSave(id, upd);
        setEditing(false);
    };

    return (
        <div className="custom-node start-node" style={{ position: 'relative' }}>
            <div className="node-header">
                <div className="node-title">
                    <NodeIcon type="StartNode" />
                    <span className="node-text">{data.command || 'Старт'}</span>
                </div>
                <div className="node-actions">
                    <button title="Редактировать" onClick={() => setEditing(true)}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.2 2.6 13.4 4.8 5.6 12.6l-2.8.6.6-2.8Z" /><path d="m10 3.8 2.2 2.2" /></svg></button>
                    <button className="node-delete" title="Удалить" onClick={() => data.onDelete(id)}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M3.4 3.4 12.6 12.6M12.6 3.4 3.4 12.6" /></svg></button>
                </div>
            </div>

            {editing && (
                <InlineNodeEditor
                    data={data}
                    schemaFields={schemaFields}
                    onSave={handleSave}
                    onCancel={() => setEditing(false)}
                />
            )}

            <Handle
                type="source"
                position={Position.Right}
                id="out"
            />
        </div>
    );
}
