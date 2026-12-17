'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Users, Plus, Search } from 'lucide-react';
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

interface Contact {
    id: number;
    first_name: string;
    last_name: string;
    job_title: string | null;
    account_ids?: (number | string)[];
    account_id: number | null;
    account?: { name: string } | null;
    email: string | null;
    phone: string | null;
    mobile_phone: string | null;
    is_israeli?: boolean | null;
    is_active?: boolean;
    created_at: string;
}

const formatIsraeli = (value: Contact['is_israeli']) => value == null ? '' : value ? 'Yes' : 'No';

const thCls = "px-6 py-3.5 ltr:text-left rtl:text-right text-base font-bold text-muted-text uppercase tracking-widest";
const tdCls = "px-6 py-4 whitespace-nowrap";
const dash = '-';

export default function ContactsPage() {
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [accounts, setAccounts] = useState<{ id: number; name: string }[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState('created_at');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [showInactive, setShowInactive] = useState(false);
    const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
    const [dateFilter, setDateFilter] = useState(initialDateFilter);

    useEffect(() => {
        const fetchContacts = async () => {
            try {
                const [contactsRes, accountsRes] = await Promise.all([
                    api.get('/contacts'),
                    api.get('/accounts'),
                ]);
                setContacts(contactsRes.data);
                setAccounts(accountsRes.data);
            } catch (error) {
                console.error("Failed to fetch contacts", error);
            } finally {
                setLoading(false);
            }
        };
        fetchContacts();
    }, []);

    const accountNamesById = accounts.reduce((map, account) => {
        map[String(account.id)] = account.name;
        return map;
    }, {} as Record<string, string>);

    const getAccountNames = (contact: Contact, fallback = dash) => {
        const accountIds = contact.account_ids?.length ? contact.account_ids : (contact.account_id ? [contact.account_id] : []);
        const names = accountIds
            .map((accountId: number | string) => accountNamesById[String(accountId)])
            .filter(Boolean);

        if (names.length > 0) return names.join(', ');
        return contact.account?.name || fallback;
    };

    const contactColumns: ExcelColumn<Contact>[] = [
        { key: 'name', label: 'Name', value: contact => [
            `${contact.first_name || ''} ${contact.last_name || ''}`.trim(), contact.job_title,
        ].filter(Boolean).join('\n') },
        { key: 'account', label: 'Account', value: contact => getAccountNames(contact, '') },
        { key: 'email', label: 'Email', value: contact => contact.email },
        { key: 'businessPhone', label: 'Business Phone', value: contact => contact.phone },
        { key: 'mobilePhone', label: 'Mobile Phone', value: contact => contact.mobile_phone },
        { key: 'isIsraeli', label: 'Is Israeli?', value: contact => formatIsraeli(contact.is_israeli) },
        { key: 'created', label: 'Created', value: contact => new Date(contact.created_at).toLocaleDateString() },
    ];

    const query = searchQuery.trim().toLowerCase();
    const hasFilters = Boolean(query || dateFilter.date || showInactive) || hasColumnFilters(columnFilters);
    const filteredContacts = contacts.filter(contact => {
        const matchesActive = showInactive
            ? contact.is_active === false
            : contact.is_active !== false;
        const fullName = `${contact.first_name || ''} ${contact.last_name || ''}`.toLowerCase();
        const matchesSearch = fullName.includes(query) ||
            (contact.email && contact.email.toLowerCase().includes(query)) ||
            (contact.phone && contact.phone.toLowerCase().includes(query)) ||
            (contact.mobile_phone && contact.mobile_phone.toLowerCase().includes(query)) ||
            getAccountNames(contact).toLowerCase().includes(query);
        const isIsraeli = formatIsraeli(contact.is_israeli) || dash;
        const matchesColumns = matchesColumnFilters(columnFilters, {
            name: `${contact.first_name || ''} ${contact.last_name || ''}`,
            account: getAccountNames(contact),
            email: contact.email,
            businessPhone: contact.phone,
            mobilePhone: contact.mobile_phone,
            isIsraeli,
            created: new Date(contact.created_at).toLocaleDateString(),
        });
        return matchesActive && matchesSearch && matchesColumns && matchesDateFilter(contact, dateFilter, createdDateFields);
    });

    const sortedContacts = [...filteredContacts].sort((a, b) => {
        if (sortBy === 'name') {
            const aName = `${a.first_name || ''} ${a.last_name || ''}`.trim();
            const bName = `${b.first_name || ''} ${b.last_name || ''}`.trim();
            return compareSortValues(aName, bName, sortDirection);
        }
        return compareSortValues(dateSortValue(a.created_at), dateSortValue(b.created_at), sortDirection);
    });

    const handleReactivate = async (event: React.MouseEvent, contactId: number) => {
        event.stopPropagation();
        try {
            await api.patch(`/contacts/${contactId}/reactivate`);
            setContacts(current => current.map(contact =>
                contact.id === contactId ? { ...contact, is_active: true } : contact
            ));
        } catch (error) {
            console.error('Failed to reactivate contact', error);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-500 to-purple-500 shadow-lg">
                        <Users className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-5xl font-bold text-foreground">Contacts</h1>
                        <ListRecordCount noun="contacts" total={contacts.length} matching={filteredContacts.length} hasFilters={hasFilters} />
                    </div>
                </div>
                <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
                    <ExportToExcelButton filename={showInactive ? 'contacts-inactive' : 'contacts'}
                        disabled={loading || sortedContacts.length === 0}
                        getSheets={() => [excelTable('Contacts', contactColumns, sortedContacts)]} />
                    <Link href="/dashboard/contacts/new"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xl font-semibold text-white rounded-xl shadow-lg transition-transform hover:-translate-y-0.5 duration-200"
                        style={{ background: 'linear-gradient(135deg, #6366f1, #3b82f6)' }}>
                        <Plus className="w-4 h-4" /> Add Contact
                    </Link>
                </div>
            </div>

            <div className="rounded-2xl overflow-hidden glass-card">
                <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
                    <div className="relative w-full min-w-0 max-w-sm sm:flex-[1_1_12rem]">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-text" />
                        <input type="text" placeholder="Search contacts..."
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
                            { value: 'name', label: 'Contact Name' },
                        ]}
                    />
                    <DateFilterControl value={dateFilter} onChange={setDateFilter} fields={createdDateFields} />
                    <InactiveToggle
                        checked={showInactive}
                        onChange={setShowInactive}
                        label="Show inactive contacts only?"
                    />
                </div>

                <ScrollableTable>
                    {loading ? (
                        <div className="p-12 text-center text-muted-text text-xl">Loading contacts...</div>
                    ) : (
                        <table className="min-w-full">
                            <thead className="border-b border-border-subtle bg-black/5 dark:bg-white/5">
                                <tr>
                                    {contactColumns.map(column => (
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
                                {sortedContacts.length === 0 ? (
                                    <tr>
                                        <td colSpan={contactColumns.length + 1} className="px-4 py-12 text-center text-xl text-muted-text">
                                            {hasFilters ? 'No contacts match these filters.' : 'No contacts found.'}
                                            {!hasFilters && (
                                                <Link href="/dashboard/contacts/new" className="mt-2 block font-medium text-indigo-500 hover:text-indigo-400">
                                                    Create Contact
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                ) : sortedContacts.map((contact) => {
                                    const isActive = contact.is_active !== false;
                                    const rowStyle = isActive ? {} : { opacity: 0.5, filter: 'grayscale(100%)' };
                                    return (
                                    <tr key={contact.id}
                                        className="group transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/5"
                                        style={rowStyle}
                                    >
                                        <td className={tdCls}>
                                            <div className="flex items-center gap-3">
                                                <Link href={`/dashboard/contacts/${contact.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                                                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-lg uppercase shadow-sm bg-gradient-to-br from-indigo-500 to-purple-500">
                                                        {(contact.first_name || '?').charAt(0)}{(contact.last_name || '').charAt(0)}
                                                    </div>
                                                    <div className="flex min-w-0 flex-col">
                                                        <span className="text-xl font-medium text-foreground">{contact.first_name} {contact.last_name}</span>
                                                        {!isActive && <span className="text-base text-muted-text uppercase tracking-wider">Inactive</span>}
                                                        {contact.job_title && <span className="text-lg text-muted-text">{contact.job_title}</span>}
                                                    </div>
                                                </Link>
                                                <CopyButton value={contact.email} label={`Copy email for ${contact.first_name} ${contact.last_name}`} />
                                            </div>
                                        </td>
                                        <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/contacts/${contact.id}`} className={`${tdCls} block text-xl text-muted-text`}>{getAccountNames(contact)}</Link></td>
                                        <td className={tdCls}>
                                            <div className="flex items-center gap-1.5">
                                                <Link href={`/dashboard/contacts/${contact.id}`} className="flex-1 text-xl text-muted-text">{contact.email || dash}</Link>
                                                <CopyButton value={contact.email} label="Copy email" />
                                            </div>
                                        </td>
                                        <td className={tdCls}>
                                            <div className="flex items-center gap-1.5">
                                                <Link href={`/dashboard/contacts/${contact.id}`} className="flex-1 text-xl text-foreground">{contact.phone || dash}</Link>
                                                <CopyButton value={contact.phone} label="Copy business phone" />
                                            </div>
                                        </td>
                                        <td className={tdCls}>
                                            <div className="flex items-center gap-1.5">
                                                <Link href={`/dashboard/contacts/${contact.id}`} className="flex-1 text-xl text-foreground">{contact.mobile_phone || dash}</Link>
                                                <CopyButton value={contact.mobile_phone} label="Copy mobile phone" />
                                            </div>
                                        </td>
                                        <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/contacts/${contact.id}`} className={`${tdCls} block text-xl text-muted-text`}>{formatIsraeli(contact.is_israeli) || dash}</Link></td>
                                        <td className="p-0 whitespace-nowrap"><Link href={`/dashboard/contacts/${contact.id}`} className={`${tdCls} block ltr:text-right rtl:text-left text-xl text-muted-text`}>{new Date(contact.created_at).toLocaleDateString()}</Link></td>
                                        <td className={tdCls}>
                                            {!isActive && (
                                                <button onClick={(event) => handleReactivate(event, contact.id)}
                                                    className="px-3 py-1.5 text-base font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors border border-emerald-500/20 uppercase tracking-widest">
                                                    Reactivate
                                                </button>
                                            )}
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
