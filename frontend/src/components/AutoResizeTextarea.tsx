'use client';

import { useLayoutEffect, useRef } from 'react';

interface AutoResizeTextareaProps {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    className?: string;
    placeholder?: string;
    minRows?: number;
    maxLength?: number;
}

export default function AutoResizeTextarea({
    id,
    value,
    onChange,
    className,
    placeholder,
    minRows = 7,
    maxLength,
}: AutoResizeTextareaProps) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.style.height = 'auto';
        textarea.style.height = `${textarea.scrollHeight}px`;
    }, [value]);

    return (
        <textarea
            id={id}
            ref={textareaRef}
            rows={minRows}
            maxLength={maxLength}
            value={value}
            onChange={event => onChange(event.target.value)}
            placeholder={placeholder}
            className={`${className || ''} resize-none overflow-hidden`}
        />
    );
}
