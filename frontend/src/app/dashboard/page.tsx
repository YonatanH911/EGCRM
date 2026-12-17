'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Users2, Building, Briefcase, DollarSign, Landmark, Calendar, ArrowRight, CalendarClock } from 'lucide-react';
import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import DateFilterControl from '@/components/DateFilterControl';
import type { ExcelSheet } from '@/lib/excelExport';
import { createdDateField, createdDateFields, initialDateFilter, matchesDateFilter, type DateField } from '@/lib/dateFilters';
import { isActivityDueSoon, isActivityOverdue } from '@/lib/activityDueDates';
import { formatOpportunityAmount, type OpportunityCurrency, type OpportunityRecord } from '@/lib/opportunities';

interface DashboardDeposit {
    id: number;
    reference_number: string;
    product_name?: string | null;
    supplier?: string | null;
    date?: string | null;
    created_at: string;
    status: string;
    is_active?: boolean;
}

interface DashboardActivity {
    id: number;
    subject: string;
    regarding?: string | null;
    due_date: string | null;
    start_date: string | null;
    created_at: string;
    is_active: boolean;
    task_type?: { name: string; color: string } | null;
}

type CreatedRecord = { created_at: string };

const depositReceivedDate: DateField<DashboardDeposit> = {
    key: 'date', label: 'Date Received (Open Deposits)', getDate: deposit => deposit.date,
};
const activitySentDate: DateField<DashboardActivity> = {
    key: 'start_date', label: 'Sent On (Activities)', getDate: activity => activity.start_date,
};
const activityDueDate: DateField<DashboardActivity> = {
    key: 'due_date', label: 'Due Date (Activities)', getDate: activity => activity.due_date,
};
const dashboardDateOptions = [
    { key: createdDateField.key, label: 'Date Created (all sections)' },
    depositReceivedDate, activitySentDate, activityDueDate,
];
const dashboardDepositFields = [createdDateField, depositReceivedDate];
const dashboardActivityFields = [createdDateField, activitySentDate, activityDueDate];

const STAT_CARDS = [
    { key: 'accounts', label: 'Total Accounts', icon: Building, gradient: 'from-blue-600 to-cyan-500', glow: 'rgba(59,130,246,0.25)' },
    { key: 'contacts', label: 'Total Contacts', icon: Users2, gradient: 'from-violet-600 to-purple-500', glow: 'rgba(139,92,246,0.25)' },
    { key: 'opportunities', label: 'Active Opportunities', icon: Briefcase, gradient: 'from-amber-500 to-orange-500', glow: 'rgba(245,158,11,0.25)' },
    { key: 'pipelineValue', label: 'Est. Pipeline Value', icon: DollarSign, gradient: 'from-emerald-500 to-teal-500', glow: 'rgba(16,185,129,0.25)' },
] as const;

export default function DashboardOverview() {
    const [accounts, setAccounts] = useState<CreatedRecord[]>([]);
    const [contacts, setContacts] = useState<CreatedRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
    const [deposits, setDeposits] = useState<DashboardDeposit[]>([]);
    const [activities, setActivities] = useState<DashboardActivity[]>([]);
    const [dateFilter, setDateFilter] = useState(initialDateFilter);

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const [accRes, conRes, opportunityRes, depositRes, activityRes] = await Promise.all([
                    api.get('/accounts'),
                    api.get('/contacts'),
                    api.get('/opportunities'),
                    api.get('/deposits'),
                    api.get('/activities', { params: { limit: 10000 } }),
                ]);
                setAccounts((accRes.data as CreatedRecord[]).map(({ created_at }) => ({ created_at })));
                setContacts((conRes.data as CreatedRecord[]).map(({ created_at }) => ({ created_at })));
                setOpportunities(opportunityRes.data);
                setDeposits(
                    (depositRes.data as DashboardDeposit[])
                        .filter(deposit => deposit.status === 'Open' && deposit.is_active !== false)
                        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                );
                setActivities((activityRes.data as DashboardActivity[]).filter(activity => activity.is_active));
            } catch (error) {
                setLoadFailed(true);
                console.error("Failed to fetch dashboard data", error);
            } finally {
                setLoading(false);
            }
        };
        fetchDashboardData();
    }, []);

    function matchesSection<Row>(row: Row, fields: readonly DateField<Row>[]) {
        return !fields.some(field => field.key === dateFilter.field) || matchesDateFilter(row, dateFilter, fields);
    }

    const filteredOpportunities = opportunities.filter(opportunity => opportunity.is_active !== false && matchesSection(opportunity, createdDateFields));
    const recentOpportunities = filteredOpportunities.slice(-5).reverse();
    const openDeposits = deposits.filter(deposit => matchesSection(deposit, dashboardDepositFields));
    const now = new Date();
    const upcomingActivities: DashboardActivity[] = [];
    const overdueActivities: DashboardActivity[] = [];
    for (const activity of activities
        .filter(activity => isActivityDueSoon(activity.due_date, now) && matchesSection(activity, dashboardActivityFields))
        .sort((a, b) => new Date(a.due_date as string).getTime() - new Date(b.due_date as string).getTime())) {
        const group = isActivityOverdue(activity.due_date, now) ? overdueActivities : upcomingActivities;
        group.push(activity);
    }
    const activityGroups = [
        { label: 'Due Today or Tomorrow', overdue: false, rows: upcomingActivities },
        { label: 'Overdue by Up to 7 Days', overdue: true, rows: overdueActivities },
    ];
    const dueSoonActivities = [...upcomingActivities, ...overdueActivities];
    const revenues = new Map<OpportunityCurrency | null, number>();
    for (const opportunity of filteredOpportunities) {
        if (opportunity.estimated_revenue != null) {
            revenues.set(opportunity.currency, (revenues.get(opportunity.currency) ?? 0) + Number(opportunity.estimated_revenue));
        }
    }
    const revenueTotals = Array.from(revenues, ([currency, amount]) =>
        currency ? formatOpportunityAmount(amount, currency) : `${formatOpportunityAmount(amount, null)} (no currency)`);
    const stats = {
        accounts: accounts.filter(account => matchesSection(account, createdDateFields)).length,
        contacts: contacts.filter(contact => matchesSection(contact, createdDateFields)).length,
        opportunities: filteredOpportunities.length,
        pipelineValue: revenueTotals.join(' / '),
    };

    const getExportSheets = (): ExcelSheet[] => [
        {
            name: 'Overview',
            headers: ['Metric', 'Value'],
            rows: [
                ...STAT_CARDS.map(({ key, label }) => [label, stats[key as keyof typeof stats]]),
                ['Activities Due Soon', dueSoonActivities.length],
                ['Open Deposits', openDeposits.length],
            ],
        },
        {
            name: 'Activities Due Soon',
            headers: ['Subject', 'Type', 'Regarding', 'Due Date'],
            rows: dueSoonActivities.map(activity => [
                activity.subject,
                activity.task_type?.name || 'Unassigned',
                activity.regarding,
                activity.due_date ? new Date(activity.due_date).toLocaleDateString('en-GB') : '',
            ]),
        },
        {
            name: 'Open Deposits',
            headers: ['Product Name', 'Deposit number', 'Supplier', 'Date Received'],
            rows: openDeposits.map(deposit => [
                deposit.product_name || 'Untitled deposit',
                deposit.reference_number,
                deposit.supplier,
                deposit.date ? new Date(deposit.date).toLocaleDateString('en-GB') : '',
            ]),
        },
        {
            name: 'Recent Opportunities',
            headers: ['Topic', 'Stage', 'Est. Revenue'],
            rows: recentOpportunities.map(opportunity => [
                opportunity.topic, opportunity.stage,
                opportunity.estimated_revenue == null ? null : formatOpportunityAmount(opportunity.estimated_revenue, opportunity.currency),
            ]),
        },
    ];

    if (loading) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="relative w-10 h-10">
                    <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20" />
                    <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-indigo-500 animate-spin" />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-5xl font-bold text-foreground">Dashboard <span className="gradient-text">Overview</span></h1>
                    <p className="text-xl text-muted-text mt-0.5">Welcome back. Here's what's happening with your pipeline today.</p>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={dashboardDateOptions} />
                    <ExportToExcelButton filename="dashboard" disabled={loadFailed} getSheets={getExportSheets} />
                    <Link href="/dashboard/opportunities/new"
                        className="flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl transition-all duration-200 shadow-lg"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        + New Opportunity
                    </Link>
                </div>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {STAT_CARDS.map(({ key, label, icon: Icon, gradient, glow }) => {
                    const val = stats[key];
                    return (
                        <div key={key} className="glass-card rounded-2xl p-5 relative overflow-hidden transition-transform duration-200 hover:-translate-y-0.5">
                            {/* glow blob */}
                            <div className="absolute -bottom-4 ltr:-right-4 rtl:-left-4 w-24 h-24 rounded-full blur-2xl opacity-40 pointer-events-none"
                                style={{ background: glow }} />
                            <div className="flex justify-between items-start relative z-10">
                                <div className="min-w-0">
                                    <p className="text-lg font-semibold text-muted-text uppercase tracking-wider [overflow-wrap:anywhere]">{label}</p>
                                    {key === 'pipelineValue' ? <div className="mt-1.5 break-words text-xl font-bold text-foreground">
                                        {revenueTotals.map(total => <p key={total}>{total}</p>)}
                                        {!revenueTotals.length && '\u2014'}
                                    </div> : <h3 className="mt-1.5 text-5xl font-bold text-foreground">{val}</h3>}
                                </div>
                                <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center bg-gradient-to-br ${gradient} shadow-lg`}>
                                    <Icon className="w-5 h-5 text-white" />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Activities Due Soon */}
            <div className="rounded-2xl overflow-hidden flex flex-col glass-card">
                <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 min-w-0">
                        <CalendarClock className="w-5 h-5 text-rose-500 flex-shrink-0" />
                        <h3 className="font-semibold text-foreground text-xl">Activities Due Soon</h3>
                        <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-base font-semibold text-rose-500">
                            {dueSoonActivities.length}
                        </span>
                    </div>
                    <Link href="/dashboard/activities" className="text-lg text-indigo-500 hover:text-indigo-400 font-medium transition-colors whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">View all <ArrowRight className="h-4 w-4" /></span>
                    </Link>
                </div>
                <div className="max-h-[420px] divide-y divide-border-subtle overflow-y-auto">
                    {activityGroups.map(({ label, overdue, rows }) => (
                        <section key={label} aria-label={label}>
                            <h4 className="bg-background-subtle px-5 py-2 text-base font-semibold text-foreground">{label}</h4>
                            <div className="divide-y divide-border-subtle">
                                {rows.length === 0 ? (
                                    <p className="px-5 py-3 text-lg text-muted-text">No matching activities.</p>
                                ) : rows.map(activity => (
                                    <Link
                                        key={activity.id}
                                        href={`/dashboard/activities/${activity.id}/edit`}
                                        className="grid grid-cols-1 gap-1 px-5 py-3 transition-colors hover:bg-black/5 dark:hover:bg-white/5 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_auto] sm:items-center sm:gap-4"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-xl font-medium text-foreground">{activity.subject}</p>
                                            <p className="truncate text-lg text-muted-text">{activity.task_type?.name || 'Unassigned'}</p>
                                        </div>
                                        <p className="truncate text-lg text-muted-text">{activity.regarding || 'No regarding'}</p>
                                        <span className={`inline-flex items-center gap-1 whitespace-nowrap text-lg font-medium ${overdue ? 'text-red-500' : 'text-amber-500'}`}>
                                            <Calendar className="h-3.5 w-3.5" />
                                            {overdue ? 'Overdue: ' : 'Due: '}
                                            {new Date(activity.due_date as string).toLocaleDateString('en-GB')}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            </div>

            {/* Bottom Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Open Deposits */}
                <div className="lg:col-span-2 rounded-2xl overflow-hidden flex flex-col glass-card">
                    <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <Landmark className="w-5 h-5 text-amber-500 flex-shrink-0" />
                            <h3 className="font-semibold text-foreground text-xl">Open Deposits</h3>
                            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-base font-semibold text-amber-500">
                                {openDeposits.length}
                            </span>
                        </div>
                        <Link href="/dashboard/deposits" className="text-lg text-indigo-500 hover:text-indigo-400 font-medium transition-colors whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">View all <ArrowRight className="h-4 w-4" /></span>
                        </Link>
                    </div>
                    <div className="max-h-[420px] overflow-y-auto">
                        {openDeposits.length > 0 ? (
                            <div className="divide-y divide-border-subtle">
                                {openDeposits.map(deposit => (
                                    <div key={deposit.id} className="flex items-center gap-3 px-5 py-3 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                                        <Link href={`/dashboard/deposits/${deposit.id}`} className="grid min-w-0 flex-1 grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                                            <div className="min-w-0">
                                                <p className="truncate text-xl font-medium text-foreground">{deposit.product_name || 'Untitled deposit'}</p>
                                                <p className="truncate text-lg text-muted-text">{deposit.reference_number}</p>
                                            </div>
                                            <p className="truncate text-lg text-muted-text">{deposit.supplier || 'No supplier'}</p>
                                            <span className="inline-flex items-center gap-1 whitespace-nowrap text-lg text-muted-text">
                                                <Calendar className="h-3.5 w-3.5" />
                                                {deposit.date ? new Date(deposit.date).toLocaleDateString('en-GB') : 'No date'}
                                            </span>
                                        </Link>
                                        <CopyButton value={deposit.reference_number} label="Copy deposit number" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="flex min-h-[240px] flex-col items-center justify-center px-5 py-8 text-center">
                                <Landmark className="mb-3 h-9 w-9 text-muted-text opacity-40" />
                                <p className="text-xl text-muted-text">No open deposits.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Recent Opportunities */}
                <div className="rounded-2xl overflow-hidden flex flex-col glass-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-4">
                        <h3 className="font-semibold text-foreground text-xl">Recent Opportunities</h3>
                        <Link href="/dashboard/opportunities" className="text-lg text-indigo-500 hover:text-indigo-400 font-medium transition-colors">
                            View all →
                        </Link>
                    </div>
                    <div className="p-4 flex-1">
                        {recentOpportunities.length > 0 ? (
                            <div className="space-y-3">
                                {recentOpportunities.map(opportunity => (
                                    <Link key={opportunity.id} href={`/dashboard/opportunities/${opportunity.id}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle py-2.5 last:border-0 hover:bg-background-subtle">
                                        <div className="min-w-0">
                                            <p className="break-words text-xl font-medium text-foreground">{opportunity.topic}</p>
                                            {opportunity.estimated_revenue != null && <p className="mt-0.5 break-words text-lg text-muted-text">{formatOpportunityAmount(opportunity.estimated_revenue, opportunity.currency)}</p>}
                                        </div>
                                        <span className="text-lg px-2 py-0.5 rounded-full font-medium text-crm-600 dark:text-crm-300 bg-crm-500/15 border border-crm-500/25">
                                            {opportunity.stage}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-center py-8">
                                <p className="text-xl text-muted-text">No recent opportunities found.</p>
                                <Link href="/dashboard/opportunities/new" className="text-xl text-indigo-500 font-medium mt-2 hover:text-indigo-400 transition-colors">
                                    Create Opportunity
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
