'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    FileText, Plus, Search, Building2, Calendar,
} from 'lucide-react';
import api from '@/lib/api';
import SortControl from '@/components/SortControl';
import ScrollableTable from '@/components/ScrollableTable';
import ColumnFilter from '@/components/ColumnFilter';
import ListRecordCount from '@/components/ListRecordCount';
import { ColumnFilters, hasColumnFilters, matchesColumnFilters } from '@/lib/columnFilters';
import { compareSortValues, dateSortValue, SortDirection } from '@/lib/sorting';
import InactiveToggle from '@/components/InactiveToggle';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import DateFilterControl from '@/components/DateFilterControl';
import { createdDateField, initialDateFilter, matchesDateFilter, type DateField } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';

interface Account { id: number; name: string; }
interface Contract {
    id: number; title: string; beneficiary_title?: string | null; supplier_title?: string | null;
    status: string; contact_type?: string | null; value: number; currency: string | null;
    source_opportunity_id?: number | null;
    start_date: string | null; end_date: string | null; account: Account | null; created_at: string;
    is_active?: boolean;
}

const thCls = "px-6 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase tracking-widest";
const contractDateFields: DateField<Contract>[] = [
    createdDateField,
    { key: 'start_date', label: 'Date Signed', getDate: contract => contract.start_date },
    { key: 'end_date', label: 'Expiry Date', getDate: contract => contract.end_date },
];

const contactTypeBadge = { bg: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: 'rgba(99,102,241,0.25)' };

const formatDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : null;

const formatCurrency = (value: number, currency: string | null) => {
    const cur = currency || 'USD';
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(value); }
    catch { return `${cur} ${value.toLocaleString(undefined, { minimumFractionDigits: 2 })}`; }
};

const splitContractTitle = (contract: Contract, fallback = '-') => {
    if (contract.source_opportunity_id != null || contract.beneficiary_title || contract.supplier_title) {
        return {
            beneficiaryTitle: contract.beneficiary_title || fallback,
            supplierTitle: contract.supplier_title || fallback,
        };
    }

    const [beneficiary, ...supplierParts] = contract.title.split(' - ');
    return {
        beneficiaryTitle: beneficiary?.trim() || fallback,
        supplierTitle: supplierParts.join(' - ').trim() || fallback,
    };
};

const contractColumns: ExcelColumn<Contract>[] = [
    { key: 'beneficiary', label: 'Beneficiary', value: contract => splitContractTitle(contract, '').beneficiaryTitle },
    { key: 'supplier', label: 'Supplier', value: contract => splitContractTitle(contract, '').supplierTitle },
    { key: 'contactType', label: 'Contact Type', value: contract => contract.contact_type || '3-party' },
    { key: 'account', label: 'Account', value: contract => contract.account?.name },
    { key: 'value', label: 'Value', value: contract => formatCurrency(contract.value, contract.currency) },
    { key: 'dates', label: 'Dates', value: contract => contract.start_date || contract.end_date
        ? `${formatDate(contract.start_date) || '—'} – ${formatDate(contract.end_date) || '—'}`
        : '' },
];

export default function ContractsPage() {
    const [contracts, setContracts] = useState<Contract[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [showInactive, setShowInactive] = useState(false);
    const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
    const [dateFilter, setDateFilter] = useState(initialDateFilter);

    useEffect(() => {
        const fetchAll = async () => {
            try {
                const res = await api.get('/contracts');
                setContracts(res.data);
            } catch (error) { console.error('Failed to load contracts:', error); }
            finally { setLoading(false); }
        };
        fetchAll();
    }, []);

    const query = searchQuery.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive) || hasColumnFilters(columnFilters);
    const filteredContracts = contracts.filter(contract => {
        const matchesActive = showInactive
            ? contract.is_active === false
            : contract.is_active !== false;
        const titleParts = splitContractTitle(contract);
        const matchesSearch = titleParts.beneficiaryTitle.toLowerCase().includes(query) ||
            titleParts.supplierTitle.toLowerCase().includes(query) ||
            (contract.source_opportunity_id != null && contract.title.toLowerCase().includes(query)) ||
            (contract.account?.name && contract.account.name.toLowerCase().includes(query));
        const matchesColumns = matchesColumnFilters(columnFilters, {
            beneficiary: titleParts.beneficiaryTitle,
            supplier: titleParts.supplierTitle,
            contactType: contract.contact_type || '3-party',
            account: contract.account?.name,
            value: formatCurrency(contract.value, contract.currency),
            dates: `${formatDate(contract.start_date) || ''} ${formatDate(contract.end_date) || ''}`,
        });
        return matchesActive && matchesSearch && matchesColumns && matchesDateFilter(contract, dateFilter, contractDateFields);
    });

    const sortedContracts = [...filteredContracts].sort((a, b) => {
        if (sortBy === 'start_date') {
            return compareSortValues(dateSortValue(a.start_date), dateSortValue(b.start_date), sortDirection);
        }
        if (sortBy === 'end_date') {
            return compareSortValues(dateSortValue(a.end_date), dateSortValue(b.end_date), sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const handleReactivate = async (e: React.MouseEvent, contractId: number) => {
        e.stopPropagation();
        try {
            await api.patch(`/contracts/${contractId}/reactivate`);
            setContracts(contracts.map(c => c.id === contractId ? { ...c, is_active: true } : c));
        } catch (error) {
            console.error("Failed to reactivate contract", error);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-500 shadow-lg">
                        <FileText className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Contracts</h1>
                        <ListRecordCount noun="contracts" total={contracts.length} matching={filteredContracts.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'contracts-inactive' : 'contracts'}
                        disabled={loading || sortedContracts.length === 0}
                        getSheets={() => [excelTable('Contracts', contractColumns, sortedContracts)]} />
                    <Link href="/dashboard/contracts/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl shadow-lg transition-transform hover:-translate-y-0.5 duration-200"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="w-4 h-4" /> New Contract
                    </Link>
                </div>
            </div>

            <div className="rounded-2xl overflow-hidden glass-card">
                {/* Toolbar */}
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text" />
                        <input type="text" placeholder="Search contracts or accounts…"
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
                            { value: 'start_date', label: 'Signed Date' },
                            { value: 'end_date', label: 'Expiry Date' },
                        ]}
                    />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={contractDateFields} />
                    <InactiveToggle
                        checked={showInactive}
                        onChange={setShowInactive}
                        label="Show inactive contracts only?"
                    />
                </div>

                {/* Table */}
                <ScrollableTable>
                    <table className="min-w-full">
                        <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            <tr>
                                {contractColumns.map(column => (
                                    <th key={column.key} scope="col" className={thCls}>
                                        <div className="flex items-center gap-1.5">
                                            <span>{column.label}</span>
                                            <ColumnFilter
                                                label={column.label}
                                                value={columnFilters[column.key] || ''}
                                                onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))}
                                            />
                                        </div>
                                    </th>
                                ))}
                                <th scope="col" className={thCls}>Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading ? (
                                <tr><td colSpan={7} className="px-6 py-12 text-center text-muted-text text-xl">Loading contracts…</td></tr>
                            ) : sortedContracts.length === 0 ? (
                                <tr><td colSpan={7} className="px-6 py-16 text-center">
                                    <div className="flex flex-col items-center opacity-50">
                                        <FileText className="h-10 w-10 text-muted-text mb-3" />
                                        <p className="text-foreground text-xl font-semibold">No contracts found.</p>
                                    </div>
                                </td></tr>
                            ) : (
                                sortedContracts.map((contract) => {
                                    const isActive = contract.is_active !== false;
                                    const rowStyle = isActive ? {} : { opacity: 0.5, filter: 'grayscale(100%)' };
                                    const titleParts = splitContractTitle(contract);
                                    const href = `/dashboard/contracts/${contract.id}`;
                                    return (
                                        <tr key={contract.id}
                                            className={`group transition-colors duration-150 ${isActive ? 'hover:bg-black/5 dark:hover:bg-white/5' : 'hover:bg-black/10 dark:hover:bg-white/10'}`}
                                            style={rowStyle}
                                        >
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className="flex items-center gap-3 px-6 py-4">
                                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${isActive ? 'bg-indigo-500/10' : 'bg-slate-500/20'}`}>
                                                        <FileText className={`h-4 w-4 ${isActive ? 'text-indigo-500' : 'text-slate-400'}`} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-xl font-medium text-foreground">{titleParts.beneficiaryTitle}</span>
                                                        {contract.source_opportunity_id != null && contract.status === 'Draft' && (
                                                            <span className="break-words text-base text-muted-text">Draft: {contract.title}</span>
                                                        )}
                                                        {!isActive && <span className="text-base text-slate-400 uppercase tracking-wider">Inactive</span>}
                                                    </div>
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className="block px-6 py-4 text-xl font-medium text-foreground">{titleParts.supplierTitle}</Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className="block px-6 py-4"><span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-lg font-semibold"
                                                    style={{ background: contactTypeBadge.bg, color: contactTypeBadge.color, border: `1px solid ${contactTypeBadge.border}` }}>
                                                    {contract.contact_type || '3-party'}
                                                </span></Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className="flex items-center px-6 py-4 text-xl text-foreground">
                                                    <Building2 className="mr-1.5 h-4 w-4 text-muted-text" />
                                                    {contract.account ? contract.account.name : '—'}
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className="block px-6 py-4 text-xl font-semibold text-foreground">
                                                    {formatCurrency(contract.value, contract.currency)}
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap text-xl text-muted-text">
                                                <Link href={href} className="block px-6 py-4">{contract.start_date || contract.end_date ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Calendar className="h-3.5 w-3.5 text-muted-text" />
                                                        {formatDate(contract.start_date) || '—'} – {formatDate(contract.end_date) || '—'}
                                                    </div>
                                                ) : '—'}</Link>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                {!isActive && (
                                                    <button onClick={(e) => handleReactivate(e, contract.id)}
                                                        className="px-3 py-1.5 text-base font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors border border-emerald-500/20 uppercase tracking-widest">
                                                        Reactivate
                                                    </button>
                                                )}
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
