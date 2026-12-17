'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, Plus, Search, MapPin, Database } from 'lucide-react';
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
import { createdDateFields, initialDateFilter, matchesDateFilter } from '@/lib/dateFilters';
import { excelTable, type ExcelColumn } from '@/lib/excelExport';

interface Vault { id: number; name: string; location: string | null; capacity: string | null; status: string; created_at: string; is_active?: boolean; }

const thCls = "px-6 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase tracking-widest";
const tdCls = "px-6 py-4 whitespace-nowrap";
const vaultColumns: ExcelColumn<Vault>[] = [
    { key: 'name', label: 'Name', value: vault => vault.name },
    { key: 'status', label: 'Status', value: vault => vault.status },
    { key: 'location', label: 'Location', value: vault => vault.location },
    { key: 'capacity', label: 'Capacity', value: vault => vault.capacity },
    { key: 'createdAt', label: 'Created At', value: vault => new Date(vault.created_at).toLocaleDateString() },
];

const getStatusStyle = (status: string) => {
    switch (status) {
        case 'Open': return { bg: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: 'rgba(16,185,129,0.25)' };
        case 'Locked': return { bg: 'rgba(239,68,68,0.15)', color: '#fca5a5', border: 'rgba(239,68,68,0.25)' };
        case 'Maintenance': return { bg: 'rgba(245,158,11,0.15)', color: '#fcd34d', border: 'rgba(245,158,11,0.25)' };
        default: return { bg: 'rgba(100,116,139,0.15)', color: '#94a3b8', border: 'rgba(100,116,139,0.25)' };
    }
};

export default function VaultsPage() {
    const [vaults, setVaults] = useState<Vault[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [showInactive, setShowInactive] = useState(false);
    const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
    const [dateFilter, setDateFilter] = useState(initialDateFilter);

    useEffect(() => {
        const fetchVaults = async () => {
            try { const response = await api.get('/vaults'); setVaults(response.data); }
            catch (error) { console.error("Failed to load vaults:", error); }
            finally { setLoading(false); }
        };
        fetchVaults();
    }, []);

    const query = searchQuery.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive) || hasColumnFilters(columnFilters);
    const filteredVaults = vaults.filter(vault => {
        const matchesActive = showInactive
            ? vault.is_active === false
            : vault.is_active !== false;
        const matchesSearch = !query || vault.name.toLowerCase().includes(query) ||
            (vault.location && vault.location.toLowerCase().includes(query));
        const matchesColumns = matchesColumnFilters(columnFilters, {
            name: vault.name,
            status: vault.status,
            location: vault.location,
            capacity: vault.capacity,
            createdAt: new Date(vault.created_at).toLocaleDateString(),
        });
        return matchesActive && matchesSearch && matchesColumns && matchesDateFilter(vault, dateFilter, createdDateFields);
    });

    const sortedVaults = [...filteredVaults].sort((a, b) => {
        if (sortBy === 'status') {
            return compareSortValues(a.status, b.status, sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const handleReactivate = async (event: React.MouseEvent, vaultId: number) => {
        event.stopPropagation();
        try {
            await api.patch(`/vaults/${vaultId}/reactivate`);
            setVaults(current => current.map(vault =>
                vault.id === vaultId ? { ...vault, is_active: true } : vault
            ));
        } catch (error) {
            console.error('Failed to reactivate vault', error);
        }
    };


    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-lg">
                        <Shield className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Vaults</h1>
                        <ListRecordCount noun="vaults" total={vaults.length} matching={filteredVaults.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'vaults-inactive' : 'vaults'}
                        disabled={loading || sortedVaults.length === 0}
                        getSheets={() => [excelTable('Vaults', vaultColumns, sortedVaults)]} />
                    <Link href="/dashboard/vaults/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl shadow-lg transition-transform hover:-translate-y-0.5 duration-200"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="w-4 h-4" /> New Vault
                    </Link>
                </div>
            </div>

            <div className="rounded-2xl overflow-hidden glass-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text" />
                        <input type="text" placeholder="Search vaults by name or location…"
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
                            { value: 'status', label: 'Vault Status' },
                        ]}
                    />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={createdDateFields} />
                    <InactiveToggle
                        checked={showInactive}
                        onChange={setShowInactive}
                        label="Show inactive vaults only?"
                    />
                </div>

                <ScrollableTable>
                    <table className="min-w-full">
                        <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                            <tr>
                                {vaultColumns.map(column => (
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
                                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-text text-xl">Loading vaults…</td></tr>
                            ) : sortedVaults.length === 0 ? (
                                <tr><td colSpan={6} className="px-6 py-16 text-center">
                                    <div className="flex flex-col items-center opacity-50">
                                        <Shield className="h-10 w-10 text-muted-text mb-3" />
                                        <p className="text-foreground text-xl font-semibold">No vaults found.</p>
                                    </div>
                                </td></tr>
                            ) : (
                                sortedVaults.map((vault) => {
                                    const isActive = vault.is_active !== false;
                                    const rowStyle = isActive ? {} : { opacity: 0.5, filter: 'grayscale(100%)' };
                                    const st = getStatusStyle(vault.status);
                                    const href = `/dashboard/vaults/${vault.id}`;
                                    return (
                                        <tr key={vault.id} className="transition-colors duration-150 group hover:bg-black/5 dark:hover:bg-white/5" style={rowStyle}>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className={`${tdCls} flex items-center gap-3`}>
                                                    <div className="w-9 h-9 rounded-lg flex items-center justify-center"
                                                        style={{ background: 'rgba(99,102,241,0.12)' }}>
                                                        <Shield className="h-4 w-4 text-indigo-500" />
                                                    </div>
                                                    <span className="flex flex-col">
                                                        <span className="text-xl font-medium text-foreground">{vault.name}</span>
                                                        {!isActive && <span className="text-base text-muted-text uppercase tracking-wider">Inactive</span>}
                                                    </span>
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className={`${tdCls} block`}><span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-lg font-semibold"
                                                    style={{ background: st.bg, color: st.color, border: `1px solid ${st.border}` }}>
                                                    {vault.status}
                                                </span></Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className={`${tdCls} flex items-center text-xl text-muted-text`}>
                                                    <MapPin className="mr-1.5 h-3.5 w-3.5 text-muted-text" />{vault.location || '—'}
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap">
                                                <Link href={href} className={`${tdCls} flex items-center text-xl text-muted-text`}>
                                                    <Database className="mr-1.5 h-3.5 w-3.5 text-muted-text" />{vault.capacity || '—'}
                                                </Link>
                                            </td>
                                            <td className="p-0 whitespace-nowrap"><Link href={href} className={`${tdCls} block text-xl text-muted-text`}>{new Date(vault.created_at).toLocaleDateString()}</Link></td>
                                            <td className={tdCls}>
                                                {!isActive && (
                                                    <button onClick={(event) => handleReactivate(event, vault.id)}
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
