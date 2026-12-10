export const OPPORTUNITY_STAGES = ['Qualify', 'Develop', 'Propose', 'Close'] as const;
export const PURCHASE_TIMEFRAMES = ['Immediate', 'This Quarter', 'Next Quarter', 'This Year', 'Unknown'] as const;
export const PURCHASE_PROCESSES = ['individual', 'committee', 'unknown'] as const;
export const OPPORTUNITY_RATINGS = ['Hot', 'Warm', 'Cold'] as const;
export const DEVELOP_COMPLETION_OPTIONS = ['mark complete', 'completed'] as const;
export const OPPORTUNITY_CURRENCIES = {
    EUR: { label: 'Euro', symbol: '\u20ac' },
    ILS: { label: 'Sheqel', symbol: '\u20aa' },
    GBP: { label: 'Pound Sterling', symbol: '\u00a3' },
    USD: { label: 'US Dollar', symbol: '$' },
} as const;

export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];
export type OpportunityCurrency = keyof typeof OPPORTUNITY_CURRENCIES;
export type DevelopCompletion = (typeof DEVELOP_COMPLETION_OPTIONS)[number];

export interface OpportunityContact {
    id: number;
    first_name: string;
    last_name: string;
    email?: string | null;
}

export interface OpportunityAccount {
    id: number;
    name: string | null;
}

export interface OpportunityRecord {
    id: number;
    topic: string;
    stage: OpportunityStage;
    contact_id: number | null;
    contact: OpportunityContact | null;
    account_id: number | null;
    account: OpportunityAccount | null;
    potential_customer_contact_id: number | null;
    potential_customer_contact: OpportunityContact | null;
    potential_customer_account_id: number | null;
    potential_customer_account: OpportunityAccount | null;
    estimated_close_date: string | null;
    estimated_revenue: string | null;
    rating: string | null;
    email: string | null;
    purchase_timeframe: string | null;
    currency: OpportunityCurrency | null;
    budget_amount: string | null;
    purchase_process: string | null;
    description: string | null;
    customer_need: string | null;
    proposed_solution: string | null;
    stakeholders_status: DevelopCompletion | null;
    competitors_status: DevelopCompletion | null;
    created_at: string;
}

export function contactName(contact?: OpportunityContact | null) {
    return contact ? [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim() : '';
}

export function potentialCustomerName(opportunity: OpportunityRecord) {
    return opportunity.potential_customer_account?.name || contactName(opportunity.potential_customer_contact);
}

export function formatOpportunityAmount(value: string | number, currency: OpportunityCurrency | null) {
    const amount = Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
    return currency ? `${amount} ${OPPORTUNITY_CURRENCIES[currency].symbol}` : amount;
}
