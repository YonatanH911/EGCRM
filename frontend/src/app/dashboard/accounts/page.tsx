'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Building2, Plus, Search } from 'lucide-react';
import SortControl from '@/components/SortControl';
import ScrollableTable from '@/components/ScrollableTable';
import CopyButton from '@/components/CopyButton';
import ColumnFilter from '@/components/ColumnFilter';
import ListRecordCount from '@/components/ListRecordCount';
import { ColumnFilters, hasColumnFilters, matchesColumnFilters } from '@/lib/columnFilters';
import { compareSortValues, dateSortValue, SortDirection } from '@/lib/sorting';
import InactiveToggle from '@/components/InactiveToggle';
import ExportToExcelButton from '@/components/ExportToExcelButton';
import DateFilterControl from '@/components/DateFilterControl';
import { createdDateFields, initialDateFilter, matchesDateFilter } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';

interface Account {
    id: number;
    name: string;
    website: string | null;
    street: string | null;
    city: string | null;
    country: string | null;
    created_at: string;
    is_active?: boolean;
}

const thCls = "px-6 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase tracking-widest";
const tdCls = "px-6 py-4 whitespace-nowrap";
const accountColumns: ExcelColumn<Account>[] = [
    { key: 'name', label: 'Account Name', value: account => account.name || 'Unnamed' },
    { key: 'website', label: 'Website', value: account => account.website },
    { key: 'street', label: 'Street', value: account => account.street },
    { key: 'city', label: 'City', value: account => account.city },
    { key: 'country', label: 'Country', value: account => account.country },
    { key: 'created', label: 'Created', value: account => new Date(account.created_at).toLocaleDateString() },
];

export default function AccountsPage() {
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [showInactive, setShowInactive] = useState(false);
    const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
    const [dateFilter, setDateFilter] = useState(initialDateFilter);

    useEffect(() => {
        const fetchAccounts = async () => {
            try {
                const response = await api.get('/accounts');
                setAccounts(response.data);
            } catch (error) {
                console.error("Failed to fetch accounts", error);
            } finally {
                setLoading(false);
            }
        };
        fetchAccounts();
    }, []);

    const query = searchQuery.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive) || hasColumnFilters(columnFilters);
    const filteredAccounts = accounts.filter(account => {
        const matchesActive = showInactive
            ? account.is_active === false
            : account.is_active !== false;
        const matchesSearch = !query || account.name?.toLowerCase().includes(query) ||
            (account.website && account.website.toLowerCase().includes(query));
        const matchesColumns = matchesColumnFilters(columnFilters, {
            name: account.name,
            website: account.website,
            street: account.street,
            city: account.city,
            country: account.country,
        });
        return matchesActive && matchesSearch && matchesColumns && matchesDateFilter(account, dateFilter, createdDateFields);
    });

    const sortedAccounts = [...filteredAccounts].sort((a, b) => {
        if (sortBy === 'name') {
            return compareSortValues(a.name, b.name, sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const handleReactivate = async (e: React.MouseEvent, accountId: number) => {
        e.stopPropagation();
        try {
            await api.patch(`/accounts/${accountId}/reactivate`);
            setAccounts(accounts.map(a => a.id === accountId ? { ...a, is_active: true } : a));
        } catch (error) {
            console.error("Failed to reactivate account", error);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                        style={{ background: 'linear-gradient(135deg, #3b82f6, #06b6d4)' }}>
                        <Building2 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Accounts</h1>
                        <ListRecordCount noun="accounts" total={accounts.length} matching={filteredAccounts.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'accounts-inactive' : 'accounts'}
                        disabled={loading || sortedAccounts.length === 0}
                        getSheets={() => [excelTable('Accounts', accountColumns, sortedAccounts)]} />
                    <Link href="/dashboard/accounts/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl shadow-lg transition-all duration-200"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="w-4 h-4" /> Add Account
                    </Link>
                </div>
            </div>

            <div className="rounded-2xl overflow-hidden glass-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text" />
                        <input type="text" placeholder="Search names or websites..."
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
                            { value: 'name', label: 'Account Name' },
                        ]}
                    />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={createdDateFields} />
                    <InactiveToggle
                        checked={showInactive}
                        onChange={setShowInactive}
                        label="Show inactive accounts only?"
                    />
                </div>

                <ScrollableTable>
                    {loading ? (
                        <div className="p-12 text-center text-muted-text text-xl">Loading accounts...</div>
                    ) : (
                        <table className="min-w-full">
                            <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                                <tr>
                                    {accountColumns.map(column => (
                                        <th key={column.key} scope="col" className={thCls}>
                                            <div className="flex items-center gap-1.5">
                                                <span>{column.label}</span>
                                                {column.key !== 'created' && <ColumnFilter
                                                    label={column.label}
                                                    value={columnFilters[column.key] || ''}
                                                    onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))}
                                                />}
                                            </div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle">
                                {sortedAccounts.length === 0 ? (
                                    <tr>
                                        <td colSpan={accountColumns.length} className="px-4 py-12 text-center text-xl text-muted-text">
                                            {hasFilters ? 'No accounts match these filters.' : 'No accounts found.'}
                                            {!hasFilters && (
                                                <Link href="/dashboard/accounts/new" className="mt-2 block font-medium text-indigo-500 hover:text-indigo-400">
                                                    Create Account
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                ) : sortedAccounts.map((account) => {
                                    const isActive = account.is_active !== false;
                                    const rowStyle = isActive ? {} : { opacity: 0.5, filter: 'grayscale(100%)' };
                                    return (
                                        <tr key={account.id}
                                            className="group transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/5"
                                            style={rowStyle}
                                        >
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={`/dashboard/accounts/${account.id}`} className="flex items-center gap-3 px-6 py-4">
                                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-lg uppercase shadow-sm"
                                                        style={{ background: isActive ? 'linear-gradient(135deg, #6366f1, #3b82f6)' : '#64748b' }}>
                                                        {account.name?.charAt(0) || '?'}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-xl font-medium text-foreground">{account.name || 'Unnamed'}</span>
                                                        {!isActive && <span className="text-base text-muted-text uppercase tracking-wider">Inactive</span>}
                                                    </div>
                                                </Link>
                                            </td>
                                            <td className={tdCls}>
                                                <div className="flex items-center gap-1.5">
                                                    <Link href={`/dashboard/accounts/${account.id}`} className="flex-1 text-xl text-muted-text">{account.website || '—'}</Link>
                                                    <CopyButton value={account.website} label="Copy website" />
                                                </div>
                                            </td>
                                            <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/accounts/${account.id}`} className={`${tdCls} block text-xl text-muted-text`}>{account.street || '—'}</Link></td>
                                            <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/accounts/${account.id}`} className={`${tdCls} block text-xl text-muted-text`}>{account.city || '—'}</Link></td>
                                            <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/accounts/${account.id}`} className={`${tdCls} block text-xl text-muted-text`}>{account.country || '—'}</Link></td>
                                            <td className={tdCls}>
                                                <div className="flex items-center gap-2">
                                                    {!isActive && (
                                                        <button onClick={(e) => handleReactivate(e, account.id)}
                                                            className="px-3 py-1.5 text-base font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors border border-emerald-500/20 uppercase tracking-widest">
                                                            Reactivate
                                                        </button>
                                                    )}
                                                    <Link href={`/dashboard/accounts/${account.id}`} className="text-lg text-muted-text">
                                                        {new Date(account.created_at).toLocaleDateString()}
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </ScrollableTable>
            </div>
        </div>
    );
}
