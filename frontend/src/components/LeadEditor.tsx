'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Briefcase, Check, Loader2, Save } from 'lucide-react';
import AutoResizeTextarea from '@/components/AutoResizeTextarea';
import SearchableDropdown, { type DropdownOption } from '@/components/SearchableDropdown';
import api from '@/lib/api';
import {
    LEAD_CURRENCIES, LEAD_STAGES, PURCHASE_PROCESSES, PURCHASE_TIMEFRAMES,
    contactName, leadName, leadStage, leadStatusReason,
    type LeadContact, type LeadCurrency, type LeadRecord, type LeadStage,
} from '@/lib/leads';

const listHref = '/dashboard/leads';
const fieldClass = 'block min-h-10 w-full min-w-0 rounded-md border border-border-subtle bg-black/5 px-3 py-2 text-xl text-foreground shadow-sm focus:border-crm-500 focus:ring-crm-500 dark:bg-white/5';
const labelClass = 'mb-1 block text-xl font-medium text-foreground';
const timeframeOptions = PURCHASE_TIMEFRAMES.map(value => ({ value, label: value }));
const currencyOptions = Object.entries(LEAD_CURRENCIES).map(([value, { label }]) => ({ value, label }));
const processOptions = PURCHASE_PROCESSES.map(value => ({ value, label: value }));

function LeadChoice({ id, label, options, value, onChange, disabled }: {
    id: string;
    label: string;
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
    disabled: boolean;
}) {
    return (
        <div className="min-w-0">
            <span id={id} className={labelClass}>{label}</span>
            <SearchableDropdown labelledBy={id} value={value} onChange={onChange} className={fieldClass}
                placeholder={`Select ${label.toLowerCase()}`} wrapLabels disabled={disabled}
                options={[{ value: '', label: 'Not set' }, ...options]} />
        </div>
    );
}

const blankForm = {
    topic: '', contact: '', stage: 'Qualify' as LeadStage, timeframe: '',
    currency: '' as LeadCurrency | '', budget: '', process: '', description: '',
};

export default function LeadEditor({ leadId }: { leadId?: string }) {
    const router = useRouter();
    const [lead, setLead] = useState<LeadRecord | null>(null);
    const [contacts, setContacts] = useState<LeadContact[]>([]);
    const [form, setForm] = useState(blankForm);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [saveError, setSaveError] = useState('');

    useEffect(() => {
        let cancelled = false;
        async function load() {
            try {
                const [contactResult, leadResult] = await Promise.all([
                    api.get<LeadContact[]>('/contacts'),
                    leadId ? api.get<LeadRecord>(`/leads/${leadId}`) : Promise.resolve(null),
                ]);
                if (cancelled) return;
                const record = leadResult?.data;
                const options = contactResult.data;
                setContacts(record?.contact && !options.some(contact => contact.id === record.contact_id)
                    ? [record.contact, ...options] : options);
                if (record) {
                    setLead(record);
                    setForm({
                        topic: record.title, contact: record.contact_id?.toString() || '',
                        stage: leadStage(record), timeframe: record.purchase_timeframe ?? '',
                        currency: record.currency ?? '', budget: record.value?.toString() ?? '',
                        process: record.purchase_process ?? '', description: record.description ?? '',
                    });
                }
            } catch {
                if (!cancelled) setLoadError('Could not load the lead form.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [leadId]);

    function update<K extends keyof typeof blankForm>(key: K, value: (typeof blankForm)[K]) {
        setForm(current => ({ ...current, [key]: value }));
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.topic.trim()) {
            setSaveError('Enter a topic.');
            return;
        }
        setSaving(true);
        setSaveError('');
        const payload = {
            title: form.topic.trim(), contact_id: form.contact ? Number(form.contact) : null,
            stage: form.stage, purchase_timeframe: form.timeframe || null,
            currency: form.currency || null, value: form.budget === '' ? null : Number(form.budget),
            purchase_process: form.process || null, description: form.description || null,
        };
        try {
            if (leadId) await api.put(`/leads/${leadId}`, payload);
            else await api.post('/leads', payload);
            router.push(listHref);
        } catch (error) {
            const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail;
            setSaveError(typeof detail === 'string' ? detail : 'Could not save the lead.');
            setSaving(false);
        }
    }

    const activeStage = LEAD_STAGES.indexOf(form.stage);

    return (
        <div className={`mx-auto w-full min-w-0 space-y-6 ${leadId ? 'max-w-4xl' : 'max-w-3xl'}`}>
            <header className="flex items-center gap-4">
                <Link href={listHref} aria-label="Back to Leads" title="Back to Leads"
                    className="shrink-0 rounded-full bg-black/5 p-2 text-muted-text transition-colors hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10">
                    <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
                </Link>
                <div className="min-w-0 flex-1">
                    <h1 className="flex items-center gap-2 text-5xl font-bold text-foreground">
                        <Briefcase className="h-6 w-6 shrink-0 text-crm-600" />
                        {leadId ? 'Edit Lead' : 'New Lead'}
                    </h1>
                    {lead && <p className="mt-1 break-words text-xl text-muted-text">{[lead.title, leadName(lead), leadStatusReason(lead)].filter(Boolean).join(' / ')}</p>}
                </div>
            </header>

            {loading ? (
                <p role="status" className="flex items-center gap-2 py-8 text-lg text-muted-text"><Loader2 className="h-5 w-5 animate-spin" /> Loading lead...</p>
            ) : loadError ? (
                <p role="alert" className="border-y border-border-subtle py-5 text-lg text-red-500">{loadError}</p>
            ) : (
                <form onSubmit={save} className="glass-card overflow-hidden rounded-xl border border-border-subtle shadow-sm">
                    <fieldset disabled={saving} className="min-w-0">
                        <ol aria-label="Lead progress" className="grid grid-cols-4 border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            {LEAD_STAGES.map((stage, index) => (
                                <li key={stage} className="min-w-0 border-e border-border-subtle last:border-e-0">
                                    <button type="button" aria-current={index === activeStage ? 'step' : undefined}
                                        onClick={() => update('stage', stage)}
                                        className={`flex h-full min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 border-b-2 px-0.5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-crm-500 sm:flex-row sm:gap-2 sm:px-1.5 sm:text-lg ${index === activeStage ? 'border-crm-500 bg-crm-500/10 text-crm-600 dark:text-crm-300' : 'border-transparent text-muted-text hover:bg-black/5 dark:hover:bg-white/5'}`}>
                                        <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-xs ${index <= activeStage ? 'border-crm-500 bg-crm-500 text-white' : 'border-border-subtle'}`}>
                                            {index < activeStage ? <Check className="h-3 w-3" /> : index + 1}
                                        </span>
                                        <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">{stage}</span>
                                    </button>
                                </li>
                            ))}
                        </ol>

                        <div className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-6 p-6 sm:grid-cols-2 sm:p-8">
                            <h2 className="border-b border-border-subtle pb-2 text-3xl font-medium text-foreground sm:col-span-2">General Information</h2>
                            <div className="min-w-0">
                                <label htmlFor="lead-topic" className={labelClass}>Topic</label>
                                <input id="lead-topic" required maxLength={255} value={form.topic} onChange={event => update('topic', event.target.value)} className={fieldClass} />
                            </div>
                            <div className="min-w-0">
                                <span id="lead-contact-label" className={labelClass}>Contact</span>
                                <SearchableDropdown labelledBy="lead-contact-label" value={form.contact} onChange={value => update('contact', value)}
                                    placeholder="Select contact" searchPlaceholder="Search contacts" wrapLabels disabled={saving} className={fieldClass}
                                    options={[
                                        { value: '', label: 'No contact' },
                                        ...contacts.map(contact => ({
                                            value: String(contact.id), label: contactName(contact), email: contact.email,
                                            searchText: `${contactName(contact)} ${contact.email || ''}`,
                                        })),
                                    ]} />
                            </div>
                            <LeadChoice id="lead-timeframe-label" label="Purchase Timeframe" options={timeframeOptions}
                                value={form.timeframe} onChange={value => update('timeframe', value)} disabled={saving} />
                            <LeadChoice id="lead-currency-label" label="Currency" options={currencyOptions}
                                value={form.currency} onChange={value => update('currency', value as LeadCurrency | '')} disabled={saving} />
                            <div>
                                <label htmlFor="lead-budget" className={labelClass}>Budget Amount</label>
                                <div dir="ltr" className="flex min-w-0 items-center rounded-md border border-border-subtle bg-black/5 shadow-sm focus-within:border-crm-500 focus-within:ring-1 focus-within:ring-crm-500 dark:bg-white/5">
                                    <input id="lead-budget" type="number" inputMode="decimal" min="0" step="0.01" value={form.budget}
                                        onChange={event => update('budget', event.target.value)} className="min-h-10 min-w-0 flex-1 bg-transparent px-3 py-2 text-xl text-foreground outline-none" />
                                    {form.currency && <span className="border-s border-border-subtle px-3 text-xl text-muted-text">{LEAD_CURRENCIES[form.currency].symbol}</span>}
                                </div>
                            </div>
                            <LeadChoice id="lead-process-label" label="Purchase Process" options={processOptions}
                                value={form.process} onChange={value => update('process', value)} disabled={saving} />
                            <div className="min-w-0 sm:col-span-2">
                                <label htmlFor="lead-description" className="mb-4 block border-b border-border-subtle pb-2 text-3xl font-medium text-foreground">Description</label>
                                <AutoResizeTextarea id="lead-description" minRows={4} value={form.description} onChange={value => update('description', value)} className={fieldClass} />
                            </div>
                        </div>
                    </fieldset>
                    {saveError && <p role="alert" className="mx-6 mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-xl text-red-500 sm:mx-8">{saveError}</p>}
                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle bg-black/5 px-6 py-4 dark:bg-white/5 sm:px-8 md:bg-transparent dark:md:bg-transparent">
                        <Link href={listHref} className="rounded-md border border-border-subtle bg-black/5 px-4 py-2 text-xl font-medium text-foreground shadow-sm transition-colors hover:bg-black/10 focus:ring-2 focus:ring-crm-500 dark:bg-white/5 dark:hover:bg-white/10">Cancel</Link>
                        <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-emerald-600 px-4 py-2 text-xl font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-500 disabled:opacity-50">
                            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />} Save Lead
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
