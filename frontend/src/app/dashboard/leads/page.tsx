'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Briefcase, Plus, MoreHorizontal, ArrowRight, DollarSign, Calendar, Search, Loader2 } from 'lucide-react';
import { usePreferences } from '@/components/PreferencesProvider';
import SortControl from '@/components/SortControl';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import DateFilterControl from '@/components/DateFilterControl';
import { createdDateFields, initialDateFilter, matchesDateFilter } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';
import { compareSortValues, dateSortValue, SortDirection } from '@/lib/sorting';

const STATUSES = ['New', 'Contacted', 'Qualified', 'Lost'];

interface LeadRecord {
    id: number;
    title: string;
    status: string;
    value: number | null;
    created_at: string;
}

const leadColumns: ExcelColumn<LeadRecord>[] = [
    { key: 'title', label: 'Title', value: lead => lead.title },
    { key: 'status', label: 'Status', value: lead => lead.status },
    { key: 'value', label: 'Value', value: lead => lead.value ?? 0 },
    { key: 'created', label: 'Created', value: lead => new Date(lead.created_at).toLocaleDateString() },
];

const STATUS_STYLES: Record<string, { top: string; bg: string; badge: string; badgeTxt: string }> = {
    New: { top: '#6366f1', bg: 'rgba(99,102,241,0.06)', badge: 'rgba(99,102,241,0.15)', badgeTxt: '#6366f1' },
    Contacted: { top: '#3b82f6', bg: 'rgba(59,130,246,0.06)', badge: 'rgba(59,130,246,0.15)', badgeTxt: '#3b82f6' },
    Qualified: { top: '#10b981', bg: 'rgba(16,185,129,0.06)', badge: 'rgba(16,185,129,0.15)', badgeTxt: '#10b981' },
    Lost: { top: '#ef4444', bg: 'rgba(239,68,68,0.06)', badge: 'rgba(239,68,68,0.15)', badgeTxt: '#ef4444' },
};

export default function LeadsKanbanPage() {
    const [leads, setLeads] = useState<LeadRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [dateFilter, setDateFilter] = useState(initialDateFilter);
    const { isRTL } = usePreferences();

    const fetchLeads = async () => {
        try {
            const response = await api.get('/leads');
            setLeads(response.data);
        } catch (error) {
            console.error("Failed to fetch leads", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchLeads(); }, []);

    const moveLead = async (leadId: number, newStatus: string) => {
        try {
            await api.patch(`/leads/${leadId}/status?status=${newStatus}`);
            fetchLeads();
        } catch (error) {
            console.error("Failed to update status", error);
        }
    };

    const filteredLeads = leads.filter(lead => {
        const matchesSearch = lead.title?.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesSearch && matchesDateFilter(lead, dateFilter, createdDateFields);
    });

    const sortedLeads = [...filteredLeads].sort((a, b) => {
        if (sortBy === 'status') {
            return compareSortValues(STATUSES.indexOf(a.status), STATUSES.indexOf(b.status), sortDirection);
        }
        if (sortBy === 'value') {
            return compareSortValues(a.value, b.value, sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const stages = STATUSES.map(status => ({
        status, columnLeads: sortedLeads.filter(lead => lead.status === status),
    }));

    return (
        <div className="flex min-h-[calc(100vh-8rem)] flex-col space-y-5 lg:h-[calc(100vh-8rem)]">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-amber-500 to-orange-500 shadow-lg shadow-amber-500/20">
                        <Briefcase className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Sales Pipeline</h1>
                        <p className="text-lg text-muted-text">Track and manage your opportunities across stages.</p>
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename="leads"
                        disabled={loading || !stages.some(stage => stage.columnLeads.length > 0)}
                        getSheets={() => [excelTable('Sales Pipeline', leadColumns, stages.flatMap(stage => stage.columnLeads))]} />
                    <Link href="/dashboard/leads/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl bg-crm-500 hover:bg-crm-600 shadow-lg shadow-crm-500/20 whitespace-nowrap transition-transform hover:-translate-y-0.5 duration-200">
                        <Plus className="w-4 h-4" /> New Lead
                    </Link>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                    <Search className={`absolute ${isRTL ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text`} />
                    <input type="text" placeholder="Search leads…"
                        value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                        className={`w-full ${isRTL ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-2 text-xl rounded-xl text-foreground placeholder-muted-text focus:outline-none transition-all bg-background-subtle border border-border-subtle focus:border-crm-500/50 focus:ring-4 focus:ring-crm-500/10`}
                    />
                </div>
                <SortControl
                    value={sortBy}
                    onChange={setSortBy}
                    direction={sortDirection}
                    onDirectionChange={setSortDirection}
                    options={[
                        { value: 'created_at', label: 'Date Created' },
                        { value: 'status', label: 'Pipeline Status' },
                        { value: 'value', label: 'Value' },
                    ]}
                />
                <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={createdDateFields} />
            </div>

            {/* Kanban */}
            <div className="min-h-0 flex-1 overflow-y-auto pb-2 scrollbar-thin scrollbar-thumb-border-subtle hover:scrollbar-thumb-muted-text">
                {loading ? (
                    <div className="flex h-full items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-crm-500" />
                    </div>
                ) : (
                    <div className="grid min-h-full grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                        {stages.map(({ status, columnLeads }) => {
                            const st = STATUS_STYLES[status];
                            const totalValue = columnLeads.reduce((acc, lead) => acc + (lead.value || 0), 0);

                            return (
                                <div key={status} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border-subtle bg-background-subtle/50 xl:max-h-full"
                                    style={{ borderTop: `3px solid ${st.top}` }}>
                                    {/* Column header */}
                                    <div className="flex min-w-0 items-center justify-between gap-2 border-b border-border-subtle bg-background-subtle/30 px-3 py-2.5">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <h3 className="font-semibold text-foreground text-xl">{status}</h3>
                                            <span className="px-2 py-0.5 rounded-full text-base font-bold uppercase tracking-wider"
                                                style={{ background: st.badge, color: st.badgeTxt }}>
                                                {columnLeads.length}
                                            </span>
                                        </div>
                                        {totalValue > 0 && (
                                            <span className="truncate text-sm font-semibold text-muted-text">
                                                ${totalValue.toLocaleString()}
                                            </span>
                                        )}
                                    </div>

                                    {/* Cards */}
                                    <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                                        {columnLeads.map(lead => (
                                            <div key={lead.id} className="glass-card group min-w-0 cursor-default rounded-lg border border-border-subtle bg-background p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                                                style={{ borderLeft: isRTL ? 'none' : `3px solid ${st.top}`, borderRight: isRTL ? `3px solid ${st.top}` : 'none' }}>
                                                <div className="flex justify-between items-start mb-2.5">
                                                    <h4 className="line-clamp-2 min-w-0 break-words text-base font-semibold leading-snug text-foreground">{lead.title}</h4>
                                                    <button className="text-muted-text hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </button>
                                                </div>

                                                <div className="mb-2.5 flex items-center gap-1 text-base font-semibold text-emerald-500">
                                                    <DollarSign className="w-3.5 h-3.5" />
                                                    {lead.value?.toLocaleString() || '0'}
                                                </div>

                                                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2 text-sm text-muted-text">
                                                    <div className="flex items-center gap-1">
                                                        <Calendar className="w-3 h-3" />
                                                        {new Date(lead.created_at).toLocaleDateString()}
                                                    </div>
                                                    {status !== 'Lost' && status !== 'Qualified' && (
                                                        <button
                                                            onClick={() => {
                                                                const nextStatus = STATUSES[STATUSES.indexOf(status) + 1];
                                                                if (nextStatus) moveLead(lead.id, nextStatus);
                                                            }}
                                                            className="flex items-center gap-1 px-2 py-1 rounded-lg font-bold text-base uppercase transition-all duration-150 hover:brightness-110"
                                                            style={{ background: st.badge, color: st.badgeTxt }}>
                                                            Next <ArrowRight className={`w-3 h-3 ${isRTL ? 'rotate-180' : ''}`} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {columnLeads.length === 0 && (
                                            <div className="text-center py-10 rounded-xl text-muted-text text-lg border border-dashed border-border-subtle mx-2">
                                                No leads in this stage
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
