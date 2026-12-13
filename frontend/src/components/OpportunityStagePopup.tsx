'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
    OPPORTUNITY_STAGE_FIELDS, STAGE_COMPLETION_OPTIONS,
    type OpportunityPopupStage, type OpportunityStageDetails,
} from '@/lib/opportunities';

const fieldClass = 'w-full min-w-0 rounded-md border border-border-subtle bg-background-subtle px-2.5 py-1.5 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-crm-500 [color-scheme:light] dark:[color-scheme:dark]';
const popupId = 'opportunity-stage-popup';

export default function OpportunityStagePopup({ stage, anchor, values, readOnly = false, onApply, onDismiss }: {
    stage: OpportunityPopupStage;
    anchor: HTMLButtonElement;
    values: OpportunityStageDetails;
    readOnly?: boolean;
    onApply: (changes: OpportunityStageDetails) => void;
    onDismiss: () => void;
}) {
    const fields = OPPORTUNITY_STAGE_FIELDS[stage];
    const panel = useRef<HTMLFormElement>(null);
    const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });
    const [draft, setDraft] = useState<OpportunityStageDetails>(() => Object.fromEntries(fields.map(field => [
        field.key, values[field.key] ?? (field.type === 'completion' ? 'mark complete' : ''),
    ])));

    useLayoutEffect(() => {
        const updatePosition = () => {
            const rect = anchor.getBoundingClientRect();
            const padding = 12;
            const gap = 8;
            const width = Math.min(360, window.innerWidth - 2 * padding);
            const below = window.innerHeight - rect.bottom - gap - padding;
            const above = rect.top - gap - padding;
            if (rect.bottom < 0 || rect.top > window.innerHeight) {
                onDismiss();
                return;
            }
            const opensAbove = below < 280 && above > below;
            setPosition({
                width,
                left: Math.max(padding, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - padding)),
                maxHeight: Math.max(0, Math.min(400, opensAbove ? above : below)),
                ...(opensAbove ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
            });
        };
        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [anchor, onDismiss]);

    useEffect(() => {
        const focusFrame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
        const dismissOutside = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!anchor.contains(target) && !panel.current?.contains(target)) onDismiss();
        };
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.preventDefault();
            anchor.focus({ preventScroll: true });
            onDismiss();
        };
        document.addEventListener('pointerdown', dismissOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            cancelAnimationFrame(focusFrame);
            document.removeEventListener('pointerdown', dismissOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [anchor, onDismiss]);

    function cancel() {
        anchor.focus({ preventScroll: true });
        onDismiss();
    }

    return createPortal(
        <form ref={panel} id={popupId} role="dialog" aria-labelledby={`${popupId}-heading`} tabIndex={-1}
            style={position} className="fixed z-[9999] overflow-y-auto overscroll-contain rounded-lg border border-border-subtle bg-surface text-foreground shadow-xl outline-none"
            onSubmit={event => {
                event.preventDefault();
                if (readOnly) return;
                anchor.focus({ preventScroll: true });
                onApply(Object.fromEntries(fields.map(({ key }) => [key, draft[key] || null])));
            }}>
            <header className="flex items-center justify-between gap-2 border-b border-border-subtle px-3 py-2">
                <h2 id={`${popupId}-heading`} className="text-lg font-semibold">{stage}</h2>
                <button type="button" aria-label={`Dismiss ${stage}`} title={`Dismiss ${stage}`} onClick={cancel}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-text hover:bg-background-subtle focus-visible:outline-2 focus-visible:outline-crm-500">
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </header>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-2.5 px-3 py-3">
                {fields.map(field => {
                    const id = `${popupId}-${field.key}`;
                    const value = draft[field.key] ?? '';
                    const change = (next: string) => setDraft(current => ({ ...current, [field.key]: next }));
                    return (
                        <div key={field.key} className="grid min-w-0 gap-1">
                            <label htmlFor={id} className="text-base font-medium text-foreground">{field.label}</label>
                            {field.type === 'text' ? (
                                <textarea id={id} rows={2} maxLength={10000} value={value} onChange={event => change(event.target.value)} className={`${fieldClass} resize-y`} />
                            ) : field.type === 'date' ? (
                                <input id={id} type="date" max="9999-12-31" value={value} onChange={event => change(event.target.value)} className={fieldClass} />
                            ) : (
                                <select id={id} value={value} onChange={event => change(event.target.value)} className={fieldClass}>
                                    {STAGE_COMPLETION_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
                                </select>
                            )}
                        </div>
                    );
                })}
            </fieldset>
            <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border-subtle bg-surface px-3 py-2">
                <button type="button" onClick={cancel} className="rounded-md border border-border-subtle px-3 py-1.5 text-base font-medium hover:bg-background-subtle">{readOnly ? 'Done' : 'Cancel'}</button>
                {!readOnly && <button type="submit" className="rounded-md bg-crm-600 px-3 py-1.5 text-base font-semibold text-white hover:bg-crm-700">Apply</button>}
            </footer>
        </form>, document.body,
    );
}
