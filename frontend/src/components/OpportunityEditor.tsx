'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Briefcase, Check, CreditCard, FileText, Loader2, Save, X, type LucideIcon } from 'lucide-react';
import AutoResizeTextarea from '@/components/AutoResizeTextarea';
import SearchableDropdown, { type DropdownOption } from '@/components/SearchableDropdown';
import api from '@/lib/api';
import {
    DEVELOP_COMPLETION_OPTIONS, OPPORTUNITY_CURRENCIES, OPPORTUNITY_RATINGS, OPPORTUNITY_STAGES, PURCHASE_PROCESSES, PURCHASE_TIMEFRAMES,
    contactName, potentialCustomerName,
    type DevelopCompletion, type OpportunityAccount, type OpportunityContact, type OpportunityCurrency, type OpportunityRecord, type OpportunityStage,
} from '@/lib/opportunities';

const listHref = '/dashboard/opportunities';
const fieldClass = 'block min-h-10 w-full min-w-0 rounded-md border border-border-subtle bg-black/5 px-3 py-2 text-xl text-foreground shadow-sm focus:border-crm-500 focus:ring-crm-500 dark:bg-white/5';
const labelClass = 'mb-1 block text-xl font-medium text-foreground';
const panelClass = 'glass-card min-w-0 overflow-hidden rounded-xl border border-border-subtle shadow-sm';
const fieldGridClass = 'grid min-w-0 grid-cols-1 gap-x-4 gap-y-5 p-6 md:grid-cols-2';
const timeframeOptions = PURCHASE_TIMEFRAMES.map(value => ({ value, label: value }));
const currencyOptions = Object.entries(OPPORTUNITY_CURRENCIES).map(([value, { label }]) => ({ value, label }));
const processOptions = PURCHASE_PROCESSES.map(value => ({ value, label: value }));
const ratingOptions = OPPORTUNITY_RATINGS.map(value => ({ value, label: value }));

function OpportunitySection({ id, title, icon: Icon, children }: {
    id: string;
    title: string;
    icon: LucideIcon;
    children: ReactNode;
}) {
    return (
        <section aria-labelledby={id} className={panelClass}>
            <div className="flex items-center gap-2 border-b border-border-subtle bg-black/5 px-6 py-4 dark:bg-white/5">
                <Icon className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                <h2 id={id} className="text-xl font-semibold text-foreground">{title}</h2>
            </div>
            {children}
        </section>
    );
}

function OpportunityChoice({ id, label, options, value, onChange, disabled }: {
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

const blankDevelop = {
    customerNeed: '', proposedSolution: '',
    stakeholders: 'mark complete' as DevelopCompletion, competitors: 'mark complete' as DevelopCompletion,
};
const developTextFields = [['customerNeed', 'Customer Need'], ['proposedSolution', 'Proposed Solution']] as const;
const developStatusFields = [['stakeholders', 'Identify Stakeholders'], ['competitors', 'Identify Competitors']] as const;

const blankForm = {
    topic: '', customer: '', contact: '', account: '', closeDate: '', revenue: '', rating: '', email: '',
    stage: 'Qualify' as OpportunityStage, timeframe: '', currency: '' as OpportunityCurrency | '',
    budget: '', process: '', description: '', develop: blankDevelop,
};

function includeSelected<T extends { id: number }>(rows: T[], ...selected: (T | null | undefined)[]) {
    const result = [...rows];
    for (const row of selected) {
        if (row && !result.some(item => item.id === row.id)) result.push(row);
    }
    return result;
}

function AmountField({ id, label, currency, value, onChange }: {
    id: string;
    label: string;
    currency: OpportunityCurrency | '';
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="min-w-0">
            <label htmlFor={id} className={labelClass}>{label}</label>
            <div dir="ltr" className="flex min-w-0 items-center rounded-md border border-border-subtle bg-black/5 shadow-sm focus-within:border-crm-500 focus-within:ring-1 focus-within:ring-crm-500 dark:bg-white/5">
                <input id={id} type="number" inputMode="decimal" min="0" step="0.01" value={value}
                    onChange={event => onChange(event.target.value)} className="min-h-10 min-w-0 flex-1 bg-transparent px-3 py-2 text-xl text-foreground outline-none" />
                {currency && <span className="border-s border-border-subtle px-3 text-xl text-muted-text">{OPPORTUNITY_CURRENCIES[currency].symbol}</span>}
            </div>
        </div>
    );
}

export default function OpportunityEditor({ opportunityId }: { opportunityId?: string }) {
    const router = useRouter();
    const [opportunity, setOpportunity] = useState<OpportunityRecord | null>(null);
    const [contacts, setContacts] = useState<OpportunityContact[]>([]);
    const [accounts, setAccounts] = useState<OpportunityAccount[]>([]);
    const [form, setForm] = useState(blankForm);
    const developDialog = useRef<HTMLDialogElement>(null);
    const [developDraft, setDevelopDraft] = useState(blankDevelop);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [saveError, setSaveError] = useState('');

    useEffect(() => {
        let cancelled = false;
        async function load() {
            try {
                const [contactResult, accountResult, opportunityResult] = await Promise.all([
                    api.get<OpportunityContact[]>('/contacts'),
                    api.get<OpportunityAccount[]>('/accounts'),
                    opportunityId ? api.get<OpportunityRecord>(`/opportunities/${opportunityId}`) : Promise.resolve(null),
                ]);
                if (cancelled) return;
                const record = opportunityResult?.data;
                setContacts(includeSelected(contactResult.data, record?.contact, record?.potential_customer_contact));
                setAccounts(includeSelected(accountResult.data, record?.account, record?.potential_customer_account));
                if (record) {
                    setOpportunity(record);
                    setForm({
                        topic: record.topic, contact: record.contact_id?.toString() || '', account: record.account_id?.toString() || '',
                        customer: record.potential_customer_account_id != null ? `account:${record.potential_customer_account_id}` :
                            record.potential_customer_contact_id != null ? `contact:${record.potential_customer_contact_id}` : '',
                        closeDate: record.estimated_close_date ?? '', revenue: record.estimated_revenue ?? '',
                        rating: record.rating ?? '', email: record.email ?? '',
                        stage: record.stage, timeframe: record.purchase_timeframe ?? '',
                        currency: record.currency ?? '', budget: record.budget_amount ?? '',
                        process: record.purchase_process ?? '', description: record.description ?? '',
                        develop: {
                            customerNeed: record.customer_need ?? '', proposedSolution: record.proposed_solution ?? '',
                            stakeholders: record.stakeholders_status ?? 'mark complete',
                            competitors: record.competitors_status ?? 'mark complete',
                        },
                    });
                }
            } catch {
                if (!cancelled) setLoadError('Could not load the opportunity form.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [opportunityId]);

    const contactOptions = useMemo(() => contacts.map(contact => ({
        value: String(contact.id), label: contactName(contact), email: contact.email,
        searchText: `${contactName(contact)} ${contact.email || ''}`,
    })), [contacts]);
    const accountOptions = useMemo(() => accounts.map(account => ({
        value: String(account.id), label: account.name || `Account ${account.id}`,
    })), [accounts]);
    const customerOptions = useMemo(() => [
        ...accountOptions.map(option => ({ ...option, value: `account:${option.value}`, label: `${option.label} (Account)` })),
        ...contactOptions.map(option => ({ ...option, value: `contact:${option.value}`, label: `${option.label} (Contact)` })),
    ], [accountOptions, contactOptions]);

    function update<K extends keyof typeof blankForm>(key: K, value: (typeof blankForm)[K]) {
        setForm(current => ({ ...current, [key]: value }));
    }

    function selectStage(stage: OpportunityStage) {
        if (stage === 'Develop') {
            setDevelopDraft(form.develop);
            developDialog.current?.showModal();
        } else {
            update('stage', stage);
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.topic.trim()) {
            setSaveError('Enter a topic.');
            return;
        }
        setSaving(true);
        setSaveError('');
        const [customerType, customerId] = form.customer.split(':');
        const payload = {
            topic: form.topic.trim(), contact_id: form.contact ? Number(form.contact) : null,
            account_id: form.account ? Number(form.account) : null,
            potential_customer_account_id: customerType === 'account' ? Number(customerId) : null,
            potential_customer_contact_id: customerType === 'contact' ? Number(customerId) : null,
            estimated_close_date: form.closeDate || null, estimated_revenue: form.revenue || null,
            rating: form.rating || null, email: form.email.trim() || null,
            stage: form.stage, purchase_timeframe: form.timeframe || null,
            currency: form.currency || null, budget_amount: form.budget || null,
            purchase_process: form.process || null, description: form.description || null,
            customer_need: form.develop.customerNeed || null, proposed_solution: form.develop.proposedSolution || null,
            stakeholders_status: form.develop.stakeholders, competitors_status: form.develop.competitors,
        };
        try {
            if (opportunityId) await api.put(`/opportunities/${opportunityId}`, payload);
            else await api.post('/opportunities', payload);
            router.push(listHref);
        } catch (error) {
            const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail;
            setSaveError(typeof detail === 'string' ? detail : 'Could not save the opportunity. Check the field values.');
            setSaving(false);
        }
    }

    const activeStage = OPPORTUNITY_STAGES.indexOf(form.stage);

    return (
        <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-6">
            <header className="flex items-center gap-4">
                <Link href={listHref} aria-label="Back to Opportunities" title="Back to Opportunities"
                    className="shrink-0 rounded-full bg-black/5 p-2 text-muted-text transition-colors hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10">
                    <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
                </Link>
                <div className="min-w-0 flex-1">
                    <h1 className="flex items-center gap-2 text-3xl font-bold text-foreground sm:text-5xl">
                        <Briefcase className="h-6 w-6 shrink-0 text-crm-600" />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{opportunityId ? 'Edit Opportunity' : 'New Opportunity'}</span>
                    </h1>
                    {opportunity && <p className="mt-1 break-words text-xl text-muted-text">{[opportunity.topic, potentialCustomerName(opportunity)].filter(Boolean).join(' / ')}</p>}
                </div>
            </header>

            {loading ? (
                <p role="status" className="flex items-center gap-2 py-8 text-lg text-muted-text"><Loader2 className="h-5 w-5 animate-spin" /> Loading opportunity...</p>
            ) : loadError ? (
                <p role="alert" className="border-y border-border-subtle py-5 text-lg text-red-500">{loadError}</p>
            ) : (
                <form onSubmit={save} className="space-y-5">
                    <fieldset disabled={saving} className="min-w-0 space-y-5">
                        <ol aria-label="Opportunity progress" className={`${panelClass} grid grid-cols-4 bg-black/5 dark:bg-white/5`}>
                            {OPPORTUNITY_STAGES.map((stage, index) => (
                                <li key={stage} className="min-w-0 border-e border-border-subtle last:border-e-0">
                                    <button type="button" aria-current={index === activeStage ? 'step' : undefined}
                                        aria-haspopup={stage === 'Develop' ? 'dialog' : undefined}
                                        onClick={() => selectStage(stage)}
                                        className={`flex h-full min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 border-b-2 px-0.5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-crm-500 sm:flex-row sm:gap-2 sm:px-1.5 sm:text-lg ${index === activeStage ? 'border-crm-500 bg-crm-500/10 text-crm-600 dark:text-crm-300' : 'border-transparent text-muted-text hover:bg-black/5 dark:hover:bg-white/5'}`}>
                                        <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-xs ${index <= activeStage ? 'border-crm-500 bg-crm-500 text-white' : 'border-border-subtle'}`}>
                                            {index < activeStage ? <Check className="h-3 w-3" /> : index + 1}
                                        </span>
                                        <span className="min-w-0 max-w-full [overflow-wrap:anywhere]">{stage}</span>
                                    </button>
                                </li>
                            ))}
                        </ol>

                        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
                            <OpportunitySection id="opportunity-general-heading" title="General Information" icon={Briefcase}>
                                <div className={fieldGridClass}>
                                    <div className="min-w-0">
                                        <label htmlFor="opportunity-topic" className={labelClass}>Topic</label>
                                        <input id="opportunity-topic" required maxLength={255} value={form.topic} onChange={event => update('topic', event.target.value)} className={fieldClass} />
                                    </div>
                                    <OpportunityChoice id="opportunity-account-label" label="Account" options={accountOptions}
                                        value={form.account} onChange={value => update('account', value)} disabled={saving} />
                                    <div className="min-w-0">
                                        <label htmlFor="opportunity-email" className={labelClass}>Email</label>
                                        <input id="opportunity-email" type="email" maxLength={254} value={form.email} onChange={event => update('email', event.target.value)} className={fieldClass} />
                                    </div>
                                    <OpportunityChoice id="opportunity-contact-label" label="Contact" options={contactOptions}
                                        value={form.contact} onChange={value => update('contact', value)} disabled={saving} />
                                    <div className="min-w-0">
                                        <label htmlFor="opportunity-close-date" className={labelClass}>Est. close date</label>
                                        <input id="opportunity-close-date" type="date" value={form.closeDate} onChange={event => update('closeDate', event.target.value)} className={fieldClass} />
                                    </div>
                                    <OpportunityChoice id="opportunity-rating-label" label="Rating" options={ratingOptions}
                                        value={form.rating} onChange={value => update('rating', value)} disabled={saving} />
                                </div>
                            </OpportunitySection>

                            <OpportunitySection id="opportunity-finances-heading" title="Finances" icon={CreditCard}>
                                <div className={fieldGridClass}>
                                    <OpportunityChoice id="opportunity-customer-label" label="Potential Customer" options={customerOptions}
                                        value={form.customer} onChange={value => update('customer', value)} disabled={saving} />
                                    <OpportunityChoice id="opportunity-currency-label" label="Currency" options={currencyOptions}
                                        value={form.currency} onChange={value => update('currency', value as OpportunityCurrency | '')} disabled={saving} />
                                    <AmountField id="opportunity-revenue" label="Est. Revenue" currency={form.currency}
                                        value={form.revenue} onChange={value => update('revenue', value)} />
                                    <AmountField id="opportunity-budget" label="Budget Amount" currency={form.currency}
                                        value={form.budget} onChange={value => update('budget', value)} />
                                    <OpportunityChoice id="opportunity-timeframe-label" label="Purchase Timeframe" options={timeframeOptions}
                                        value={form.timeframe} onChange={value => update('timeframe', value)} disabled={saving} />
                                    <OpportunityChoice id="opportunity-process-label" label="Purchase Process" options={processOptions}
                                        value={form.process} onChange={value => update('process', value)} disabled={saving} />
                                </div>
                            </OpportunitySection>
                        </div>

                        <OpportunitySection id="opportunity-description-heading" title="Description" icon={FileText}>
                            <div className="p-6">
                                <label htmlFor="opportunity-description" className="sr-only">Description</label>
                                <AutoResizeTextarea id="opportunity-description" minRows={4} value={form.description} onChange={value => update('description', value)} className={fieldClass} />
                            </div>
                        </OpportunitySection>
                    </fieldset>
                    {saveError && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-xl text-red-500">{saveError}</p>}
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        <Link href={listHref} className="rounded-md border border-border-subtle bg-black/5 px-4 py-2 text-xl font-medium text-foreground shadow-sm transition-colors hover:bg-black/10 focus:ring-2 focus:ring-crm-500 dark:bg-white/5 dark:hover:bg-white/10">Cancel</Link>
                        <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-emerald-600 px-4 py-2 text-xl font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-500 disabled:opacity-50">
                            {saving ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" /> : <Save className="h-5 w-5 shrink-0" />} Save Opportunity
                        </button>
                    </div>
                </form>
            )}
            <dialog ref={developDialog} aria-labelledby="opportunity-develop-heading"
                className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-lg border border-border-subtle bg-surface text-foreground shadow-xl backdrop:bg-black/40">
                <form onSubmit={event => {
                    event.preventDefault();
                    setForm(current => ({ ...current, stage: 'Develop', develop: developDraft }));
                    developDialog.current?.close();
                }}>
                    <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-black/5 px-5 py-3 dark:bg-white/5">
                        <h2 id="opportunity-develop-heading" className="text-xl font-semibold">Develop</h2>
                        <button type="button" aria-label="Close Develop" title="Close Develop"
                            onClick={() => developDialog.current?.close()}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted-text hover:bg-background-subtle focus-visible:outline-2 focus-visible:outline-crm-500">
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="grid min-w-0 gap-x-4 gap-y-4 p-5 sm:grid-cols-2">
                        {developTextFields.map(([key, label]) => (
                            <div key={key} className="min-w-0 sm:col-span-2">
                                <label htmlFor={`develop-${key}`} className={labelClass}>{label}</label>
                                <textarea id={`develop-${key}`} rows={3} maxLength={10000} className={`${fieldClass} resize-y`}
                                    value={developDraft[key]} onChange={event => setDevelopDraft(current => ({ ...current, [key]: event.target.value }))} />
                            </div>
                        ))}
                        {developStatusFields.map(([key, label]) => (
                            <div key={key} className="min-w-0">
                                <label htmlFor={`develop-${key}`} className={labelClass}>{label}</label>
                                <select id={`develop-${key}`} className={`${fieldClass} [color-scheme:light] dark:[color-scheme:dark]`}
                                    value={developDraft[key]} onChange={event => setDevelopDraft(current => ({ ...current, [key]: event.target.value as DevelopCompletion }))}>
                                    {DEVELOP_COMPLETION_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
                                </select>
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle px-5 py-3">
                        <button type="button" onClick={() => developDialog.current?.close()}
                            className="rounded-md border border-border-subtle bg-black/5 px-4 py-2 text-lg font-medium hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10">
                            Cancel
                        </button>
                        <button type="submit" className="rounded-md bg-crm-600 px-4 py-2 text-lg font-semibold text-white hover:bg-crm-700">
                            Apply
                        </button>
                    </div>
                </form>
            </dialog>
        </div>
    );
}
