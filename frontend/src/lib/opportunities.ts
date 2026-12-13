export const OPPORTUNITY_STAGES = ['Qualify', 'Develop', 'Propose', 'Close'] as const;
export const PURCHASE_TIMEFRAMES = ['Immediate', 'This Quarter', 'Next Quarter', 'This Year', 'Unknown'] as const;
export const PURCHASE_PROCESSES = ['individual', 'committee', 'unknown'] as const;
export const OPPORTUNITY_RATINGS = ['Hot', 'Warm', 'Cold'] as const;
export const STAGE_COMPLETION_OPTIONS = ['mark complete', 'completed'] as const;
export const OPPORTUNITY_STAGE_FIELDS = {
    Develop: [
        { key: 'customer_need', label: 'Customer Need', type: 'text' },
        { key: 'proposed_solution', label: 'Proposed Solution', type: 'text' },
        { key: 'stakeholders_status', label: 'Identify Stakeholders', type: 'completion' },
        { key: 'competitors_status', label: 'Identify Competitors', type: 'completion' },
    ],
    Propose: [
        { key: 'pursuit_team_status', label: 'Identify Pursuit Team', type: 'completion' },
        { key: 'develop_proposal_status', label: 'Develop proposal', type: 'completion' },
        { key: 'internal_review_status', label: 'Complete Internal Review', type: 'completion' },
        { key: 'present_proposal_status', label: 'Present Proposal', type: 'completion' },
    ],
    Close: [
        { key: 'final_proposal_status', label: 'Complete Final Proposal', type: 'completion' },
        { key: 'present_final_proposal_status', label: 'Present Final Proposal', type: 'completion' },
        { key: 'decision_date', label: 'Confirm Decision Date', type: 'date' },
        { key: 'thank_you_status', label: 'Send Thank You', type: 'completion' },
        { key: 'debrief_status', label: 'File De-brief', type: 'completion' },
    ],
} as const;
export const OPPORTUNITY_CURRENCIES = {
    EUR: { label: 'Euro', symbol: '\u20ac' },
    ILS: { label: 'Sheqel', symbol: '\u20aa' },
    GBP: { label: 'Pound Sterling', symbol: '\u00a3' },
    USD: { label: 'US Dollar', symbol: '$' },
} as const;

export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];
export type OpportunityCurrency = keyof typeof OPPORTUNITY_CURRENCIES;
export type OpportunityPopupStage = keyof typeof OPPORTUNITY_STAGE_FIELDS;
type OpportunityStageField = (typeof OPPORTUNITY_STAGE_FIELDS)[OpportunityPopupStage][number];
export type OpportunityStageDetails = Partial<Record<OpportunityStageField['key'], string | null>>;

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

export interface OpportunityRecord extends OpportunityStageDetails {
    id: number;
    topic: string;
    stage: OpportunityStage;
    is_active: boolean;
    converted_contract_id: number | null;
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
    created_at: string;
}

export function opportunityRatingRank(rating: string | null) {
    const index = OPPORTUNITY_RATINGS.findIndex(value => value === rating);
    return index < 0 ? null : OPPORTUNITY_RATINGS.length - index;
}

export function readOpportunityStageDetails(record: OpportunityRecord): OpportunityStageDetails {
    return Object.fromEntries(Object.values(OPPORTUNITY_STAGE_FIELDS).flatMap(fields =>
        fields.map(({ key }) => [key, record[key] ?? null])));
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
