'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Loader2, Plus, Search } from 'lucide-react';
import ColumnFilter from '@/components/ColumnFilter';
import DateFilterControl from '@/components/DateFilterControl';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import ScrollableTable from '@/components/ScrollableTable';
import SortControl from '@/components/SortControl';
import api from '@/lib/api';
import { matchesColumnFilters } from '@/lib/columnFilters';
import { createdDateField, initialDateFilter, matchesDateFilter } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';
import { leadName, leadStatusReason, type LeadRecord } from '@/lib/leads';
import { compareSortValues, dateSortValue, type SortDirection } from '@/lib/sorting';

const dateFields = [{ ...createdDateField, label: 'Created On' }];
const leadColumns = [
    { key: 'name', label: 'Name', value: lead => leadName(lead) },
    { key: 'title', label: 'Topic', value: lead => lead.title },
    { key: 'status', label: 'Status Reason', value: lead => leadStatusReason(lead) },
    { key: 'created_at', label: 'Created On', value: lead => new Date(lead.created_at).toLocaleDateString() },
] satisfies ExcelColumn<LeadRecord>[];
const thCls = 'px-6 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase';
const tdCls = 'px-6 py-4';

export default function LeadsPage() {
    const [leads, setLeads] = useState<LeadRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [dateFilter, setDateFilter] = useState(initialDateFilter);
    const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

    useEffect(() => {
        api.get<LeadRecord[]>('/leads')
            .then(response => setLeads(response.data))
            .catch(() => setLoadFailed(true))
            .finally(() => setLoading(false));
    }, []);

    const query = search.trim().toLowerCase();
    const sortColumn = leadColumns.find(column => column.key === sortBy);
    const sortValue = (lead: LeadRecord) => sortBy === 'created_at' ? dateSortValue(lead.created_at) : sortColumn?.value(lead);
    const visibleLeads = leads.filter(lead => {
        const columns = Object.fromEntries(leadColumns.map(column => [column.key, column.value(lead)]));
        return Object.values(columns).some(value => value.toLowerCase().includes(query)) &&
            matchesColumnFilters(columnFilters, columns) && matchesDateFilter(lead, dateFilter, dateFields);
    }).sort((a, b) => compareSortValues(sortValue(a), sortValue(b), sortDirection));

    return (
        <div className="min-w-0 space-y-6">
            <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 shadow-lg">
                        <Briefcase className="h-5 w-5 text-white" />
                    </div>
                    <h1 className="text-5xl font-bold text-foreground">Leads</h1>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename="leads" disabled={loading || visibleLeads.length === 0}
                        getSheets={() => [excelTable('Leads', leadColumns, visibleLeads)]} />
                    <Link href="/dashboard/leads/new"
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xl font-semibold text-white shadow-lg transition-transform duration-200 hover:-translate-y-0.5"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="h-4 w-4 shrink-0" /> New Lead
                    </Link>
                </div>
            </header>

            <div className="glass-card overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                        <input type="search" aria-label="Search leads" placeholder="Search leads..." value={search} onChange={event => setSearch(event.target.value)}
                            className="w-full rounded-xl border border-black/5 bg-black/5 py-2 pe-3 ps-9 text-xl text-foreground placeholder-muted-text transition-all focus:border-crm-500 focus:outline-none focus:ring-4 focus:ring-crm-500/10 dark:border-white/5 dark:bg-white/5" />
                    </div>
                    <SortControl value={sortBy} onChange={setSortBy} direction={sortDirection} onDirectionChange={setSortDirection}
                        options={leadColumns.map(({ key, label }) => ({ value: key, label }))} />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={dateFields} />
                </div>

                <ScrollableTable>
                    <table aria-label="Leads" className="w-full table-fixed">
                        <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            <tr>
                                {leadColumns.map(column => (
                                    <th scope="col" key={column.key} className={`${thCls} ${column.key === 'title' ? 'lg:w-[38%]' : column.key === 'name' ? 'lg:w-[26%]' : 'lg:w-[18%]'}`}>
                                        <div className="flex flex-wrap items-center gap-x-1.5">
                                            {column.label}
                                            <ColumnFilter label={column.label} value={columnFilters[column.key] || ''}
                                                onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))} />
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading || loadFailed || visibleLeads.length === 0 ? (
                                <tr><td colSpan={4}>
                                    <div role={loadFailed ? 'alert' : 'status'} className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-xl text-muted-text">
                                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                        {!loading && !loadFailed && <Briefcase className="h-10 w-10 opacity-50" />}
                                        {loading ? 'Loading leads...' : loadFailed ? 'Could not load leads.' : leads.length ? 'No leads match these filters.' : 'No leads yet.'}
                                        {!loading && !loadFailed && !leads.length && <Link href="/dashboard/leads/new" className="mt-2 font-medium text-indigo-500 hover:text-indigo-400">Create Lead</Link>}
                                    </div>
                                </td></tr>
                            ) : visibleLeads.map(lead => (
                                <tr key={lead.id} className="group transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/5">
                                    {leadColumns.map((column, index) => {
                                        const value = column.value(lead);
                                        return (
                                            <td key={column.key} className="p-0">
                                                <Link href={`/dashboard/leads/${lead.id}`} tabIndex={index === 0 ? undefined : -1}
                                                    aria-label={index === 0 ? `Open lead: ${value || lead.title}` : undefined}
                                                    className={`${tdCls} block break-words rounded-sm text-xl focus-visible:outline-2 focus-visible:outline-crm-500 ${column.key === 'name' || column.key === 'title' ? 'font-medium text-foreground' : 'text-muted-text'}`}>
                                                    <span className="block text-xs font-normal text-muted-text lg:hidden">{column.label}</span>
                                                    {value || '\u2014'}
                                                </Link>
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
