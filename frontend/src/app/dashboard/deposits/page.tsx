'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Landmark, Plus, Search, Shield, Calendar, Package, Tag, User, Box, CheckSquare } from 'lucide-react';
import api from '@/lib/api';
import ScrollableTable from '@/components/ScrollableTable';
import CopyButton from '@/components/CopyButton';
import ColumnFilter from '@/components/ColumnFilter';
import ListRecordCount from '@/components/ListRecordCount';
import { ColumnFilters, hasColumnFilters, matchesColumnFilters } from '@/lib/columnFilters';
import SortControl from '@/components/SortControl';
import { compareSortValues, dateSortValue, SortDirection } from '@/lib/sorting';
import InactiveToggle from '@/components/InactiveToggle';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import DateFilterControl from '@/components/DateFilterControl';
import { createdDateField, initialDateFilter, matchesDateFilter, type DateField } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';

interface Vault { id: number; name: string; }
interface Deposit {
    id: number; reference_number: string; date: string | null;
    vault: Vault | null; is_confirmation_sent: boolean | null; version: string | null;
    supplier: string | null; received_by: string | null; product_name: string | null; status: string;
    box: string | null; created_at: string; date_report_sent: string | null; is_active?: boolean;
    date_vaulted?: string | null; date_confirmation_sent?: string | null;
}

const depositDateFields: DateField<Deposit>[] = [
    { key: 'date', label: 'Date Received', getDate: deposit => deposit.date },
    createdDateField,
    { key: 'date_vaulted', label: 'Date Vaulted', getDate: deposit => deposit.date_vaulted },
    { key: 'date_confirmation_sent', label: 'Date Confirmation Sent', getDate: deposit => deposit.date_confirmation_sent },
    { key: 'date_report_sent', label: 'Date Report Sent', getDate: deposit => deposit.date_report_sent },
];

const formatDepositDate = (date: string | null) => date
    ? new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

const depositColumns = [
    { key: 'productName', label: 'Product Name', icon: Package, value: deposit => deposit.product_name },
    { key: 'version', label: 'Version', icon: Tag, value: deposit => deposit.version },
    { key: 'date', label: 'Date Received', icon: Calendar, value: deposit => formatDepositDate(deposit.date) },
    { key: 'supplier', label: 'Supplier', icon: User, value: deposit => deposit.supplier },
    { key: 'vault', label: 'Vault', icon: Shield, value: deposit => deposit.vault?.name },
    { key: 'box', label: 'Box', icon: Box, value: deposit => deposit.box },
    { key: 'depositNumber', label: 'Deposit number', icon: Landmark, value: deposit => deposit.reference_number },
    { key: 'status', label: 'Verification Status', icon: CheckSquare, value: deposit => deposit.status || 'Open' },
] satisfies (ExcelColumn<Deposit> & { icon: typeof Package })[];

const thCls = "px-3 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase tracking-widest";
const tdCls = "px-3 py-3.5";

export default function DepositsPage() {
    const [deposits, setDeposits] = useState<Deposit[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('date');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [showInactive, setShowInactive] = useState(false);
    const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
    const [dateFilter, setDateFilter] = useState(() => initialDateFilter('date'));

    useEffect(() => {
        const fetchDeposits = async () => {
            try { const response = await api.get('/deposits'); setDeposits(response.data); }
            catch (error) { console.error("Failed to load deposits:", error); }
            finally { setLoading(false); }
        };
        fetchDeposits();
    }, []);

    const query = searchQuery.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive) || hasColumnFilters(columnFilters);
    const filteredDeposits = deposits.filter(deposit => {
        const matchesActive = showInactive
            ? deposit.is_active === false
            : deposit.is_active !== false;
        const matchesSearch = (
            (deposit.reference_number || '').toLowerCase().includes(query) ||
            (deposit.supplier || '').toLowerCase().includes(query) ||
            (deposit.version || '').toLowerCase().includes(query) ||
            (deposit.vault?.name || '').toLowerCase().includes(query) ||
            (deposit.received_by || '').toLowerCase().includes(query) ||
            (deposit.box || '').toLowerCase().includes(query)
        );
        const matchesColumns = matchesColumnFilters(columnFilters, {
            productName: deposit.product_name,
            version: deposit.version,
            supplier: deposit.supplier,
            date: formatDepositDate(deposit.date),
            vault: deposit.vault?.name,
            depositNumber: deposit.reference_number,
            status: deposit.status || 'Open',
            box: deposit.box,
        });
        return matchesActive && matchesSearch && matchesColumns && matchesDateFilter(deposit, dateFilter, depositDateFields);
    });

    const sortedDeposits = [...filteredDeposits].sort((a, b) => {
        if (sortBy === 'date') {
            return compareSortValues(dateSortValue(a.date), dateSortValue(b.date), sortDirection);
        }
        if (sortBy === 'date_report_sent') {
            return compareSortValues(dateSortValue(a.date_report_sent), dateSortValue(b.date_report_sent), sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const dash = <span className="text-slate-600 italic">—</span>;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-cyan-500 to-indigo-500 shadow-lg">
                        <Landmark className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Deposits</h1>
                        <ListRecordCount noun="deposits" total={deposits.length} matching={filteredDeposits.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'deposits-inactive' : 'deposits'}
                        disabled={loading || sortedDeposits.length === 0}
                        getSheets={() => [excelTable('Deposits', depositColumns, sortedDeposits)]} />
                    <Link href="/dashboard/deposits/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl shadow-lg transition-transform hover:-translate-y-0.5 duration-200"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="w-4 h-4" /> New Deposit
                    </Link>
                </div>
            </div>

            <div className="rounded-2xl overflow-hidden glass-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text" />
                        <input type="text" placeholder="Search by deposit number, supplier, version…"
                            value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full ltr:pl-9 ltr:pr-3 rtl:pr-9 rtl:pl-3 py-2 text-xl rounded-xl text-foreground placeholder-muted-text focus:outline-none transition-all bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5 focus:border-crm-500 focus:ring-4 focus:ring-crm-500/10"
                        />
                    </div>
                    <SortControl
                        value={sortBy}
                        onChange={setSortBy}
                        direction={sortDirection}
                        onDirectionChange={setSortDirection}
                        options={[
                            { value: 'created_at', label: 'Date Created' },
                            { value: 'date', label: 'Date Received' },
                            { value: 'date_report_sent', label: 'Date Report Sent' },
                        ]}
                    />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={depositDateFields} />
                    <InactiveToggle
                        checked={showInactive}
                        onChange={setShowInactive}
                        label="Show inactive deposits only?"
                    />
                </div>

                <ScrollableTable className="[&_td]:!overflow-visible [&_td>a]:!overflow-visible">
                    <table className="w-full table-fixed">
                        <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            <tr>
                                {depositColumns.map(({ key, label, icon: Icon }) => (
                                    <th key={key} className={thCls}>
                                        <div className="flex min-w-0 flex-wrap items-start gap-1">
                                            <Icon className="mt-0.5 h-3 w-3 shrink-0" />
                                            <span className="break-words leading-tight">{label}</span>
                                            <ColumnFilter
                                                label={label}
                                                value={columnFilters[key] || ''}
                                                onChange={value => setColumnFilters(current => ({ ...current, [key]: value }))}
                                            />
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading ? (
                                <tr><td colSpan={8} className="px-3 py-12 text-center text-muted-text text-xl">Loading deposits…</td></tr>
                            ) : sortedDeposits.length === 0 ? (
                                <tr><td colSpan={8} className="px-3 py-16 text-center">
                                    <div className="flex flex-col items-center opacity-50">
                                        <Landmark className="h-10 w-10 text-muted-text mb-3" />
                                        <p className="text-foreground text-xl font-semibold">No deposits found.</p>
                                    </div>
                                </td></tr>
                            ) : (
                                sortedDeposits.map((deposit) => {
                                    const isActive = deposit.is_active !== false;
                                    const rowStyle = isActive ? {} : { opacity: 0.5, filter: 'grayscale(100%)' };
                                    const href = `/dashboard/deposits/${deposit.id}`;
                                    return (
                                    <tr key={deposit.id} className="transition-colors duration-150 group hover:bg-black/5 dark:hover:bg-white/5" style={rowStyle}>
                                        <td className="p-0"><Link href={href} className={`${tdCls} flex flex-col`}><span className="break-words text-xl text-foreground">{deposit.product_name || dash}</span>{!isActive && <span className="text-base text-muted-text uppercase tracking-wider">Inactive</span>}</Link></td>
                                        <td className="p-0"><Link href={href} className={`${tdCls} block`}><div className="break-all text-xl font-medium text-foreground">{deposit.version || dash}</div></Link></td>
                                        <td className="p-0 whitespace-nowrap">
                                            <Link href={href} className={`${tdCls} flex items-center text-xl text-muted-text whitespace-nowrap`}>
                                                <Calendar className="mr-1 h-3.5 w-3.5 text-muted-text" />
                                                {formatDepositDate(deposit.date) || dash}
                                            </Link>
                                        </td>
                                        <td className="p-0"><Link href={href} className={`${tdCls} block`}><div className="break-words text-xl text-muted-text">{deposit.supplier || dash}</div></Link></td>
                                        <td className="p-0">
                                            <Link href={href} className={`${tdCls} flex items-start text-xl text-muted-text`}>
                                                <Shield className="mr-1 mt-1 h-3.5 w-3.5 shrink-0 text-muted-text" />
                                                <span className="min-w-0 break-words">{deposit.vault ? deposit.vault.name : dash}</span>
                                            </Link>
                                        </td>
                                        <td className="p-0">
                                            <Link href={href} className={`${tdCls} block`}>
                                                <span className="block whitespace-pre-wrap break-words text-xl text-muted-text">
                                                    {deposit.box || dash}
                                                </span>
                                            </Link>
                                        </td>
                                        <td className={tdCls}>
                                            <div className="flex min-w-0 items-start gap-1.5">
                                                <Link href={href} className="inline-flex min-w-0 break-all whitespace-normal rounded-lg px-2 py-0.5 text-lg font-mono font-semibold"
                                                    style={{ background: 'rgba(99,102,241,0.12)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.2)' }}>
                                                    {deposit.reference_number}
                                                </Link>
                                                <CopyButton value={deposit.reference_number} label="Copy deposit number" />
                                            </div>
                                        </td>
                                        <td className="p-0 whitespace-nowrap">
                                            <Link href={href} className={`${tdCls} block`}><span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-lg font-semibold ${
                                                deposit.status === 'Verified' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                                                deposit.status === 'Open' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                                'bg-slate-500/10 text-slate-500 border-slate-500/20'
                                            }`} style={{ border: '1px solid' }}>
                                                {deposit.status || 'Open'}
                                            </span></Link>
                                        </td>
                                    </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </ScrollableTable>
            </div>
        </div>
    );
}
