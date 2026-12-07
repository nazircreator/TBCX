import React from 'react';


const PATHS = {
    StartNode: (
        <>
            <circle cx="12" cy="12" r="8" />
            <path d="M10.2 8.6 15.6 12l-5.4 3.4V8.6Z" />
        </>
    ),
    TextNode: (
        <>
            <path d="M4.6 6.2h14.8v9.2H11l-4 3.2v-3.2H4.6V6.2Z" />
            <path d="M8 9.6h8M8 12h5.4" />
        </>
    ),
    ActionNode: (
        <>
            <path d="M4.4 7h6.2M4.4 17h6.2" />
            <path d="M10.6 7h3.2a3 3 0 0 1 3 3v4a3 3 0 0 0 3 3h0" />
            <path d="M10.6 17h3.2a3 3 0 0 0 3-3V10" />
            <circle cx="13.6" cy="12" r="1.4" />
        </>
    ),
    ButtonNode: (
        <>
            <rect x="3.6" y="8.4" width="16.8" height="7.2" rx="3.6" />
            <path d="M8 12h8" />
        </>
    ),
    QuestionNode: (
        <>
            <circle cx="12" cy="12" r="8.4" />
            <path d="M9.7 9.6a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1 .9-1 1.6" />
            <path d="M12 16.6h.01" />
        </>
    ),
    DelayNode: (
        <>
            <circle cx="12" cy="12" r="8.4" />
            <path d="M12 7.4V12l3.2 2" />
        </>
    ),
    BanNode: (
        <>
            <circle cx="12" cy="12" r="8.4" />
            <path d="m6.1 6.1 11.8 11.8" />
        </>
    ),
    DeleteMessageNode: (
        <>
            <path d="M5.4 7.2h13.2M9.4 7.2V5.4h5.2v1.8" />
            <path d="M7 7.2 8 19h8l1-11.8" />
            <path d="M10.6 10.6v5M13.4 10.6v5" />
        </>
    ),
    KeywordFilterNode: (
        <>
            <path d="M4.4 6h15.2l-5.6 6.4V19l-4-2.2v-4.4L4.4 6Z" />
        </>
    ),
};

export default function NodeIcon({ type, size = 15 }) {
    return (
        <svg
            className="node-icon"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {PATHS[type] || <circle cx="12" cy="12" r="7" />}
        </svg>
    );
}
