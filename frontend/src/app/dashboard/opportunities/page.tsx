'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Loader2, Plus, Power, Search } from 'lucide-react';
import ColumnFilter from '@/components/ColumnFilter';
import CopyButton from '@/components/CopyButton';
import DateFilterControl from '@/components/DateFilterControl';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import InactiveToggle from '@/components/InactiveToggle';
import ScrollableTable from '@/components/ScrollableTable';
import SortControl from '@/components/SortControl';
import api from '@/lib/api';
import ListRecordCount from '@/components/ListRecordCount';
import { hasColumnFilters, matchesColumnFilters } from '@/lib/columnFilters';
import { createdDateField, initialDateFilter, matchesDateFilter } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';
import { OPPORTUNITY_RATINGS, contactName, formatOpportunityAmount, opportunityRatingRank, potentialCustomerName, type OpportunityRecord } from '@/lib/opportunities';
import { compareSortValues, dateSortValue, type SortDirection } from '@/lib/sorting';

const dateFields = [createdDateField, {
    key: 'estimated_close_date', label: 'Est. close date', getDate: (row: OpportunityRecord) => row.estimated_close_date,
}];
const columns = [
    { key: 'topic', label: 'Topic', width: 'lg:w-[18%]', value: row => row.topic },
    { key: 'customer', label: 'Potential Customer', width: 'lg:w-[16%]', value: row => potentialCustomerName(row) },
    { key: 'estimated_close_date', label: 'Est. close date', width: 'lg:w-[11%]', value: row => row.estimated_close_date ? new Date(`${row.estimated_close_date}T00:00:00`).toLocaleDateString() : '' },
    { key: 'estimated_revenue', label: 'Est. Revenue', width: 'lg:w-[11%]', value: row => row.estimated_revenue == null ? '' : formatOpportunityAmount(row.estimated_revenue, row.currency) },
    { key: 'contact', label: 'Contact', width: 'lg:w-[11%]', value: row => contactName(row.contact) },
    { key: 'account', label: 'Account', width: 'lg:w-[12%]', value: row => row.account?.name || '' },
    { key: 'rating', label: 'Rating', width: 'lg:w-[8%]', value: row => row.rating || '' },
    { key: 'email', label: 'Email', width: 'lg:w-[13%]', value: row => row.email || '' },
] satisfies (ExcelColumn<OpportunityRecord> & { width: string })[];
const listHref = '/dashboard/opportunities';
const ratingOptions = [
    { label: 'All ratings', value: '' },
    ...OPPORTUNITY_RATINGS.map(value => ({ label: value, value })),
    { label: 'Unrated', value: 'unrated' },
];

export default function OpportunitiesPage() {
    const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState('rating');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [dateFilter, setDateFilter] = useState(initialDateFilter);
    const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
    const [ratingFilter, setRatingFilter] = useState('');
    const [showInactive, setShowInactive] = useState(false);
    const [reactivatingId, setReactivatingId] = useState<number | null>(null);
    const [reactivationMessage, setReactivationMessage] = useState<{ text: string; error: boolean } | null>(null);

    useEffect(() => {
        api.get<OpportunityRecord[]>('/opportunities')
            .then(response => setOpportunities(response.data))
            .catch(() => setLoadFailed(true))
            .finally(() => setLoading(false));
    }, []);

    const query = search.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive || ratingFilter) || hasColumnFilters(columnFilters);
    const sortColumn = columns.find(column => column.key === sortBy);
    function sortValue(opportunity: OpportunityRecord) {
        if (sortBy === 'created_at') return dateSortValue(opportunity.created_at);
        if (sortBy === 'rating') return opportunityRatingRank(opportunity.rating);
        if (sortBy === 'estimated_close_date') return dateSortValue(opportunity.estimated_close_date);
        if (sortBy === 'estimated_revenue') return opportunity.estimated_revenue == null ? null : Number(opportunity.estimated_revenue);
        return sortColumn?.value(opportunity);
    }
    const visibleOpportunities = opportunities.filter(opportunity => {
        if (showInactive !== (opportunity.is_active === false)) return false;
        if (ratingFilter && (ratingFilter === 'unrated' ? opportunity.rating != null : opportunity.rating !== ratingFilter)) return false;
        const values = Object.fromEntries(columns.map(column => [column.key, column.value(opportunity)]));
        return Object.values(values).some(value => value.toLowerCase().includes(query)) &&
            matchesColumnFilters(columnFilters, values) && matchesDateFilter(opportunity, dateFilter, dateFields);
    }).sort((a, b) => compareSortValues(sortValue(a), sortValue(b), sortDirection) ||
        compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), 'desc'));

    async function reactivate(id: number) {
        setReactivatingId(id);
        setReactivationMessage(null);
        try {
            const { data } = await api.patch<OpportunityRecord>(`/opportunities/${id}/reactivate`);
            setOpportunities(current => current.map(record => record.id === id ? data : record));
            setReactivationMessage({ text: 'Opportunity reactivated.', error: false });
        } catch {
            setReactivationMessage({ text: 'Could not reactivate the opportunity.', error: true });
        } finally {
            setReactivatingId(null);
        }
    }

    return (
        <div className="min-w-0 space-y-6">
            <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 shadow-lg">
                        <Briefcase className="h-5 w-5 text-white" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="min-w-0 text-3xl font-bold text-foreground [overflow-wrap:anywhere] sm:text-5xl">Opportunities</h1>
                        <ListRecordCount noun="opportunities" total={opportunities.length} matching={visibleOpportunities.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'opportunities-inactive' : 'opportunities'} disabled={loading || visibleOpportunities.length === 0}
                        getSheets={() => [excelTable('Opportunities', columns, visibleOpportunities)]} />
                    <Link href={`${listHref}/new`}
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xl font-semibold text-white shadow-lg transition-transform duration-200 hover:-translate-y-0.5"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="h-4 w-4 shrink-0" /> New Opportunity
                    </Link>
                </div>
            </header>

            <div className="glass-card overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                        <input type="search" aria-label="Search opportunities" placeholder="Search opportunities..." value={search} onChange={event => setSearch(event.target.value)}
                            className="w-full rounded-xl border border-black/5 bg-black/5 py-2 pe-3 ps-9 text-xl text-foreground placeholder-muted-text transition-all focus:border-crm-500 focus:outline-none focus:ring-4 focus:ring-crm-500/10 dark:border-white/5 dark:bg-white/5" />
                    </div>
                    <SortControl value={sortBy} onChange={setSortBy} direction={sortDirection} onDirectionChange={setSortDirection}
                        options={[
                            { value: 'rating', label: 'Rating' },
                            { value: createdDateField.key, label: createdDateField.label },
                            ...columns.filter(({ key }) => key !== 'rating').map(({ key, label }) => ({ value: key, label })),
                        ]} />
                    <div className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-border-subtle bg-black/5 px-3 text-base font-semibold text-muted-text dark:bg-white/5">
                        <label htmlFor="opportunity-rating-filter">Rating filter</label>
                        <select id="opportunity-rating-filter" value={ratingFilter} onChange={event => setRatingFilter(event.target.value)}
                            className="min-w-0 rounded-md bg-transparent py-1 text-lg font-medium text-foreground focus-visible:outline-2 focus-visible:outline-crm-500 [color-scheme:light] dark:[color-scheme:dark]">
                            {ratingOptions.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </div>
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={dateFields} />
                    <InactiveToggle checked={showInactive} onChange={setShowInactive} label="Show inactive only?" />
                </div>
                {reactivationMessage && <p role={reactivationMessage.error ? 'alert' : 'status'}
                    className={`border-b border-border-subtle px-4 py-2 text-base ${reactivationMessage.error ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {reactivationMessage.text}
                </p>}

                <ScrollableTable>
                    <table aria-label="Opportunities" className="w-full table-fixed">
                        <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            <tr>
                                {columns.map(column => (
                                    <th scope="col" key={column.key} className={`${column.width} px-3 py-3.5 text-start text-base font-bold uppercase text-muted-text`}>
                                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 [overflow-wrap:anywhere]">
                                            <span className="min-w-0">{column.label}</span>
                                            {column.key === 'rating' ? <ColumnFilter label={column.label} value={ratingFilter}
                                                options={ratingOptions} onChange={setRatingFilter} /> : <ColumnFilter label={column.label} value={columnFilters[column.key] || ''}
                                                onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))} />}
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading || loadFailed || visibleOpportunities.length === 0 ? (
                                <tr><td colSpan={columns.length}>
                                    <div role={loadFailed ? 'alert' : 'status'} className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-xl text-muted-text">
                                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                        {!loading && !loadFailed && <Briefcase className="h-10 w-10 opacity-50" />}
                                        {loading ? 'Loading opportunities...' : loadFailed ? 'Could not load opportunities.' : opportunities.length ? 'No opportunities match these filters.' : 'No opportunities yet.'}
                                        {!loading && !loadFailed && !opportunities.length && <Link href={`${listHref}/new`} className="mt-2 font-medium text-indigo-500 hover:text-indigo-400">Create Opportunity</Link>}
                                    </div>
                                </td></tr>
                            ) : visibleOpportunities.map(opportunity => (
                                <tr key={opportunity.id} className="group transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/5">
                                    {columns.map((column, index) => {
                                        const value = column.value(opportunity);
                                        const email = column.key === 'email' ? opportunity.email : column.key === 'contact' ? opportunity.contact?.email :
                                            column.key === 'customer' ? opportunity.potential_customer_contact?.email : null;
                                        return (
                                            <td key={column.key} className="p-0">
                                                <div className="flex min-w-0 items-center gap-1">
                                                    <Link href={`${listHref}/${opportunity.id}`} tabIndex={index === 0 ? undefined : -1}
                                                        className={`block min-w-0 flex-1 rounded-sm text-xl [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-crm-500 ${column.key === 'topic' ? 'font-medium text-foreground' : 'text-muted-text'} ${opportunity.is_active === false ? 'opacity-50 grayscale' : ''}`}>
                                                        <span className="block text-xs font-normal text-muted-text lg:hidden">{column.label}</span>
                                                        {value || '\u2014'}
                                                        {column.key === 'topic' && opportunity.is_active === false && <span className="block text-sm font-normal uppercase text-muted-text">Inactive</span>}
                                                    </Link>
                                                    {column.key === 'topic' && opportunity.is_active === false && (
                                                        <button type="button" disabled={reactivatingId !== null} title="Reactivate opportunity"
                                                            aria-label={`Reactivate ${opportunity.topic}`} onClick={() => void reactivate(opportunity.id)}
                                                            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-emerald-600 hover:bg-emerald-500/10 disabled:opacity-50 dark:text-emerald-400">
                                                            {reactivatingId === opportunity.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                                                        </button>
                                                    )}
                                                    <CopyButton value={email} label={column.key === 'email' ? 'Copy opportunity email' : `Copy email for ${value}`} />
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </ScrollableTable>
            </div>
        </div>
    );
}
