import React, { useState } from 'react';
import { Handle, Position } from 'reactflow';
import InlineNodeEditor from '../InlineNodeEditor';
import NodeIcon from '../NodeIcon';
import './NodeStyles.css';

export default function ButtonNode({ id, data }) {
    const [editing, setEditing] = useState(false);

    const schemaFields = [
        { name: 'label', type: 'text', label: 'Текст на кнопке' },
        {
            name: 'placement', type: 'select', label: 'Расположение', options: [
                { value: 'inline', label: 'В строке под текстом' },
                { value: 'block', label: 'Отдельным сообщением' }
            ]
        },
        { name: 'saveToDb', type: 'checkbox', label: 'Сохранять в БД' },
    ];

    const handleSave = upd => {
        data.onSave(id, upd);
        setEditing(false);
    };

    return (
        <div className="custom-node button-node" style={{ position: 'relative' }}>
            <div className="node-header">
                <div className="node-title">
                    <NodeIcon type="ButtonNode" />
                    <span className="node-text">Кнопка</span>
                </div>
                <div className="node-actions">
                    <button title="Редактировать" onClick={() => setEditing(true)}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11.2 2.6 13.4 4.8 5.6 12.6l-2.8.6.6-2.8Z" /><path d="m10 3.8 2.2 2.2" /></svg></button>
                    <button className="node-delete" title="Удалить" onClick={() => data.onDelete(id)}><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M3.4 3.4 12.6 12.6M12.6 3.4 3.4 12.6" /></svg></button>
                </div>
            </div>

            <div className={
                data.placement === 'block'
                    ? 'button-preview block'
                    : 'button-preview inline'
            }>
                {data.label || 'Кнопка'}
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
                type="target"
                id="top"
                position={Position.Top}
                className="rect-handle"
            />
            <Handle
                type="source"
                id="bottom"
                position={Position.Bottom}
                className="rect-handle"
            />
            <Handle
                type="source"
                id="right"
                position={Position.Right}
            />
        </div>
    );
}
