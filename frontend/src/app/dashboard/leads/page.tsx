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
        <div className="min-w-0 space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-crm-500/10 text-crm-500">
                        <Briefcase className="h-5 w-5" />
                    </div>
                    <h1 className="text-4xl font-bold text-foreground sm:text-5xl">Leads</h1>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <ExportToExcelButton filename="leads" disabled={loading || visibleLeads.length === 0}
                        getSheets={() => [excelTable('Leads', leadColumns, visibleLeads)]} />
                    <Link href="/dashboard/leads/new" className="inline-flex items-center gap-2 rounded-md bg-crm-600 px-4 py-2 text-xl font-semibold text-white hover:bg-crm-700">
                        <Plus className="h-4 w-4 shrink-0" /> New Lead
                    </Link>
                </div>
            </header>

            <div className="border-y border-border-subtle">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle py-3">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                        <input type="search" aria-label="Search leads" placeholder="Search leads" value={search} onChange={event => setSearch(event.target.value)}
                            className="w-full rounded-md border border-border-subtle bg-background-subtle py-2 pe-3 ps-9 text-xl text-foreground outline-none focus:border-crm-500 focus:ring-2 focus:ring-crm-500/20" />
                    </div>
                    <SortControl value={sortBy} onChange={setSortBy} direction={sortDirection} onDirectionChange={setSortDirection}
                        options={leadColumns.map(({ key, label }) => ({ value: key, label }))} />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={dateFields} />
                </div>

                <ScrollableTable>
                    <table aria-label="Leads" className="w-full table-fixed">
                        <thead className="border-b border-border-subtle bg-background-subtle">
                            <tr>
                                {leadColumns.map(column => (
                                    <th scope="col" key={column.key} className={`text-start text-base font-semibold text-muted-text ${column.key === 'title' ? 'lg:w-[38%]' : column.key === 'name' ? 'lg:w-[26%]' : 'lg:w-[18%]'}`}>
                                        <div className="flex flex-wrap items-center gap-x-1">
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
                                    <p role={loadFailed ? 'alert' : 'status'} className="flex items-center justify-center gap-2 py-8 text-lg text-muted-text">
                                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                        {loading ? 'Loading leads...' : loadFailed ? 'Could not load leads.' : leads.length ? 'No leads match these filters.' : 'No leads yet.'}
                                    </p>
                                </td></tr>
                            ) : visibleLeads.map(lead => (
                                <tr key={lead.id} className="transition-colors hover:bg-background-subtle">
                                    {leadColumns.map((column, index) => {
                                        const value = column.value(lead);
                                        return (
                                            <td key={column.key}>
                                                <Link href={`/dashboard/leads/${lead.id}`} tabIndex={index === 0 ? undefined : -1}
                                                    aria-label={index === 0 ? `Open lead: ${value || lead.title}` : undefined}
                                                    className={`block break-words rounded-sm focus-visible:outline-2 focus-visible:outline-crm-500 ${column.key === 'name' || column.key === 'title' ? 'font-medium text-foreground hover:underline' : 'text-muted-text'}`}>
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
