export const LEAD_STAGES = ['Qualify', 'Develop', 'Propose', 'Close'] as const;
export const PURCHASE_TIMEFRAMES = ['Immediate', 'This Quarter', 'Next Quarter', 'This Year', 'Unknown'] as const;
export const PURCHASE_PROCESSES = ['individual', 'committee', 'unknown'] as const;
export const LEAD_CURRENCIES = {
    EUR: { label: 'Euro', symbol: '\u20ac' },
    ILS: { label: 'Sheqel', symbol: '\u20aa' },
    GBP: { label: 'Pound Sterling', symbol: '\u00a3' },
    USD: { label: 'US Dollar', symbol: '$' },
} as const;

export type LeadStage = (typeof LEAD_STAGES)[number];
export type LeadCurrency = keyof typeof LEAD_CURRENCIES;

export interface LeadContact {
    id: number;
    first_name: string;
    last_name: string;
    email?: string | null;
}

export interface LeadRecord {
    id: number;
    title: string;
    name: string | null;
    status: string | null;
    status_reason: string | null;
    value: number | null;
    stage: LeadStage | null;
    contact_id: number | null;
    contact: LeadContact | null;
    purchase_timeframe: string | null;
    currency: LeadCurrency | null;
    purchase_process: string | null;
    description: string | null;
    created_at: string;
}

export function contactName(contact: LeadContact) {
    return [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim();
}

export function leadName(lead: LeadRecord) {
    return lead.name?.trim() || (lead.contact ? contactName(lead.contact) : '');
}

export function leadStatusReason(lead: LeadRecord) {
    return lead.status_reason?.trim() || lead.status || 'New';
}

export function leadStage(lead: LeadRecord): LeadStage {
    if (lead.stage) return lead.stage;
    if (lead.status === 'Lost') return 'Close';
    if (lead.status === 'Qualified') return 'Develop';
    return 'Qualify';
}

export function formatLeadBudget(value: number, currency: LeadCurrency | null) {
    const amount = value.toLocaleString(undefined, { maximumFractionDigits: 2 });
    return currency ? `${amount} ${LEAD_CURRENCIES[currency].symbol}` : amount;
}
