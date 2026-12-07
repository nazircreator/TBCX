import React, { useState, useEffect, useId } from 'react';
import './InlineNodeEditor.css';

export default function InlineNodeEditor({ data, onSave, onCancel, schemaFields }) {
    const [form, setForm] = useState({});
    const fieldId = useId();

    useEffect(() => {
        const initial = {};
        schemaFields.forEach(fld => {
            if (fld.type === 'checkbox') {
                initial[fld.name] = Boolean(data[fld.name]);
            } else {
                initial[fld.name] = data[fld.name] ?? '';
            }
        });
        setForm(initial);
    }, [data, schemaFields]);

    const handleChange = e => {
        const { name, value, type, checked } = e.target;
        setForm(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const handleSubmit = e => {
        e.preventDefault();
        onSave(form);
    };

    return (
        <div className="inline-editor">
            <form onSubmit={handleSubmit}>
                {schemaFields.map(fld => {
                    const id = `${fieldId}-${fld.name}`;
                    const isCheckbox = fld.type === 'checkbox';

                    return (
                        <div key={fld.name} className={`field${isCheckbox ? ' checkbox-row' : ''}`}>
                            <label htmlFor={id}>{fld.label}</label>

                            {fld.type === 'textarea' && (
                                <textarea
                                    id={id}
                                    name={fld.name}
                                    value={form[fld.name]}
                                    onChange={handleChange}
                                    rows={fld.rows || 3}
                                />
                            )}

                            {isCheckbox && (
                                <input
                                    id={id}
                                    type="checkbox"
                                    name={fld.name}
                                    checked={form[fld.name]}
                                    onChange={handleChange}
                                />
                            )}

                            {fld.type === 'select' && (
                                <select
                                    id={id}
                                    name={fld.name}
                                    value={form[fld.name]}
                                    onChange={handleChange}
                                >
                                    {fld.options.map(opt => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {fld.type === 'text' && (
                                <input
                                    id={id}
                                    type="text"
                                    name={fld.name}
                                    value={form[fld.name]}
                                    onChange={handleChange}
                                />
                            )}
                        </div>
                    );
                })}

                <div className="actions">
                    <button
                        type="button"
                        className="app-button outline sm"
                        onClick={onCancel}
                    >
                        Отмена
                    </button>
                    <button type="submit" className="app-button sm">
                        Сохранить
                    </button>
                </div>
            </form>
        </div>
    );
}
