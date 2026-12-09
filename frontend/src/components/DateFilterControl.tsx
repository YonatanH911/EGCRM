'use client';

import { useId, useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import type { DateFilter, DateFieldOption } from '@/lib/dateFilters';

type Props = {
    fields: readonly DateFieldOption[];
    value: DateFilter;
    onChange: (value: DateFilter) => void;
};

const inputClass = 'w-full min-w-0 rounded-lg border border-border-subtle bg-background-subtle px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-crm-500';

export default function DateFilterControl({ fields, value, onChange }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const id = useId();
    const [draft, setDraft] = useState(value);
    const fieldLabel = fields.find(field => field.key === value.field)?.label || 'Date';
    const summary = value.date ? `${fieldLabel}: ${value.comparison} ${value.date}` : 'Date filter';

    function apply(next: DateFilter) {
        onChange(next);
        dialog.current?.close();
    }

    return (
        <>
            <button type="button" aria-haspopup="dialog" title={summary}
                onClick={() => {
                    setDraft(value);
                    dialog.current?.showModal();
                }}
                className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border px-3 py-2 text-start text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-crm-500 ${value.date
                    ? 'border-crm-500/40 bg-crm-500/10 text-crm-500'
                    : 'border-border-subtle text-foreground hover:bg-background-subtle'}`}>
                <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">Date filter</span>
                {value.date && <span className="sr-only">: {summary}</span>}
            </button>
            <dialog ref={dialog} aria-labelledby={`${id}-title`}
                className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-lg border border-border-subtle bg-surface p-4 text-foreground shadow-xl backdrop:bg-black/40">
                <form className="space-y-4" onSubmit={event => {
                    event.preventDefault();
                    apply(draft);
                }}>
                    <div className="flex items-center justify-between gap-3">
                        <h2 id={`${id}-title`} className="text-lg font-semibold">Date filter</h2>
                        <button type="button" aria-label="Close date filter" title="Close date filter"
                            className="rounded-md p-1.5 text-muted-text hover:bg-background-subtle focus-visible:outline-2 focus-visible:outline-crm-500"
                            onClick={() => dialog.current?.close()}>
                            <X aria-hidden="true" className="h-5 w-5" />
                        </button>
                    </div>
                    {fields.length > 1 ? (
                        <label className="block space-y-1 text-sm font-semibold">
                            <span>Date field</span>
                            <select value={draft.field} className={inputClass}
                                onChange={event => setDraft(current => ({ ...current, field: event.target.value }))}>
                                {fields.map(field => <option key={field.key} value={field.key}>{field.label}</option>)}
                            </select>
                        </label>
                    ) : (
                        <div className="text-sm font-semibold text-muted-text">{fieldLabel}</div>
                    )}
                    <div role="group" aria-label="Date comparison" className="grid grid-cols-2 rounded-lg border border-border-subtle p-1">
                        {(['before', 'after'] as const).map(comparison => (
                            <button key={comparison} type="button" aria-pressed={draft.comparison === comparison}
                                onClick={() => setDraft(current => ({ ...current, comparison }))}
                                className={`rounded-md px-2 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-crm-500 ${draft.comparison === comparison
                                    ? 'bg-crm-500/15 text-crm-500' : 'text-muted-text hover:bg-background-subtle'}`}>
                                {comparison === 'before' ? 'Before' : 'After'}
                            </button>
                        ))}
                    </div>
                    <label className="block space-y-1 text-sm font-semibold">
                        <span>Date</span>
                        <input type="date" required max="9999-12-31" value={draft.date} className={inputClass}
                            onChange={event => setDraft(current => ({ ...current, date: event.target.value }))} />
                    </label>
                    <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" disabled={!value.date}
                            className="rounded-lg border border-border-subtle px-3 py-2 text-sm font-semibold hover:bg-background-subtle disabled:opacity-50"
                            onClick={() => apply({ ...value, date: '' })}>
                            Clear
                        </button>
                        <button type="submit" className="rounded-lg bg-crm-500 px-3 py-2 text-sm font-semibold text-white hover:bg-crm-600">
                            Apply
                        </button>
                    </div>
                </form>
            </dialog>
        </>
    );
}
