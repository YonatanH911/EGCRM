'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Landmark, Shield } from 'lucide-react';
import api from '@/lib/api';
import SearchableDropdown from '@/components/SearchableDropdown';
import AutoResizeTextarea from '@/components/AutoResizeTextarea';

interface Account {
    id: number;
    name: string;
}

interface Contact {
    id: number;
    first_name: string;
    last_name: string;
    email?: string | null;
}

interface Vault {
    id: number;
    name: string;
}

export default function NewDepositPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [isVaulted, setIsVaulted] = useState(false);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [vaults, setVaults] = useState<Vault[]>([]);

    // Generate a random 8 char ref number for placeholder convenience
    const defaultRef = 'REF-' + Math.random().toString(36).substring(2, 10).toUpperCase();

    const [formData, setFormData] = useState({
        reference_number: defaultRef,
        amount: 0,
        status: 'Open',
        date: new Date().toISOString().split('T')[0],
        date_vaulted: '',
        contact_ids: [] as string[],
        vault_ids: [] as string[],
        supplier: [] as string[],
        product_name: '',
        version: '',
        box: '',
        description: '',
        is_confirmation_sent: false,
        confirmation_sent: false,
        date_confirmation_sent: '',
        verified_by_contact_id: '',
        date_report_sent: '',
        received_by: ''
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [accountsRes, contactsRes, vaultsRes] = await Promise.all([
                    api.get('/accounts'),
                    api.get('/contacts'),
                    api.get('/vaults')
                ]);
                setAccounts(accountsRes.data);
                setContacts(contactsRes.data);
                setVaults(vaultsRes.data);
            } catch (err) {
                console.error("Failed to load initial form data", err);
            }
        };
        fetchData();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const payload = {
                ...formData,
                box: formData.box || null,
                description: formData.description || null,
                amount: Number(formData.amount),
                contact_ids: formData.contact_ids.map(Number),
                vault_ids: formData.vault_ids.map(Number),
                vault_id: formData.vault_ids[0] ? Number(formData.vault_ids[0]) : null,
                supplier: formData.supplier.join(', '),
                date: formData.date ? new Date(formData.date).toISOString() : null,
                date_vaulted: formData.date_vaulted ? new Date(formData.date_vaulted).toISOString() : null,
                date_confirmation_sent: formData.date_confirmation_sent ? new Date(formData.date_confirmation_sent).toISOString() : null,
                verified_by_contact_id: formData.verified_by_contact_id ? Number(formData.verified_by_contact_id) : null,
                date_report_sent: formData.date_report_sent ? new Date(formData.date_report_sent).toISOString() : null,
            };

            await api.post('/deposits', payload);
            router.push('/dashboard/deposits');
        } catch (err: any) {
            setError(err.response?.data?.detail || 'Failed to record deposit');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            <div className="flex items-center gap-4">
                <Link
                    href="/dashboard/deposits"
                    className="p-2 text-muted-text hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5 rounded-full transition-colors bg-black/5 dark:bg-white/5"
                >
                    <ArrowLeft className="w-5 h-5 ltr:mr-0 rtl:rotate-180" />
                </Link>
                <div>
                    <h1 className="text-5xl font-bold text-foreground flex items-center gap-2">
                        <Landmark className="w-6 h-6 text-crm-600" />
                        New Deposit
                    </h1>
                    <p className="text-xl text-muted-text mt-1">Record an incoming financial transaction.</p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="glass-card shadow-sm rounded-xl border border-border-subtle overflow-hidden">
                <div className="p-6 sm:p-8 space-y-8">
                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-xl">
                            {error}
                        </div>
                    )}

                    <div className="space-y-8">
                        <div>
                            <h3 className="text-3xl font-medium leading-6 text-foreground border-b border-border-subtle pb-2 mb-4">General Information</h3>
                            <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <label htmlFor="reference_number" className="block text-xl font-medium text-foreground">
                                        Deposit Number *
                                    </label>
                                    <div className="mt-1">
                                        <input
                                            type="text"
                                            name="reference_number"
                                            id="reference_number"
                                            required
                                            value={formData.reference_number}
                                            onChange={(e) => setFormData({ ...formData, reference_number: e.target.value })}
                                            className="shadow-sm font-mono focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border placeholder-muted-text"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="supplier" className="block text-xl font-medium text-foreground">Supplier</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.supplier}
                                            multiple
                                            onChange={(value) => setFormData({ ...formData, supplier: value })}
                                            placeholder="Select Supplier"
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={accounts.map(account => ({ value: account.name, label: account.name }))}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="product_name" className="block text-xl font-medium text-foreground">Product Name</label>
                                    <div className="mt-1">
                                        <input
                                            type="text"
                                            id="product_name"
                                            value={formData.product_name}
                                            onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border placeholder-muted-text"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="version" className="block text-xl font-medium text-foreground">Version</label>
                                    <div className="mt-1">
                                        <input
                                            type="text"
                                            id="version"
                                            value={formData.version}
                                            onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border placeholder-muted-text"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="date" className="block text-xl font-medium text-foreground">
                                        Deposit Date
                                    </label>
                                    <div className="mt-1">
                                        <input
                                            type="date"
                                            name="date"
                                            id="date"
                                            value={formData.date}
                                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="received_by" className="block text-xl font-medium text-foreground">Received By</label>
                                    <div className="mt-1">
                                        <input
                                            type="text"
                                            id="received_by"
                                            value={formData.received_by}
                                            onChange={(e) => setFormData({ ...formData, received_by: e.target.value })}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border placeholder-muted-text"
                                            placeholder=""
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="confirmation_sent" className="block text-xl font-medium text-foreground">Is Confirmation Sent?</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.confirmation_sent ? 'Yes' : 'No'}
                                            onChange={(value) => setFormData(prev => ({
                                                ...prev,
                                                confirmation_sent: value === 'Yes',
                                                date_confirmation_sent: value === 'Yes' ? prev.date_confirmation_sent : '',
                                            }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={[
                                                { value: 'No', label: 'No' },
                                                { value: 'Yes', label: 'Yes' },
                                            ]}
                                        />
                                    </div>
                                </div>

                                <div className={!formData.confirmation_sent ? 'opacity-50' : ''}>
                                    <label htmlFor="date_confirmation_sent" className="block text-xl font-medium text-foreground">Date Confirmation Sent</label>
                                    <div className="mt-1">
                                        <input
                                            type="date"
                                            id="date_confirmation_sent"
                                            value={formData.date_confirmation_sent}
                                            disabled={!formData.confirmation_sent}
                                            onChange={(event) => setFormData(prev => ({ ...prev, date_confirmation_sent: event.target.value }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border disabled:cursor-not-allowed"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="text-3xl font-medium leading-6 text-foreground border-b border-border-subtle pb-2 mb-4 flex items-center gap-2">
                                <Shield className="w-5 h-5 text-muted-text" />
                                Vault Information
                            </h3>
                            <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="is_vaulted" className="block text-xl font-medium text-foreground">Is Vaulted</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={isVaulted ? 'Yes' : 'No'}
                                            onChange={(val) => {
                                                const yes = val === 'Yes';
                                                setIsVaulted(yes);
                                                if (!yes) {
                                                    setFormData(prev => ({ ...prev, vault_ids: [], date_vaulted: '' }));
                                                } else if (formData.vault_ids.length === 0 && vaults.length > 0) {
                                                    setFormData(prev => ({ ...prev, vault_ids: [String(vaults[0].id)] }));
                                                }
                                            }}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={[
                                                { value: 'No', label: 'No' },
                                                { value: 'Yes', label: 'Yes' },
                                            ]}
                                        />
                                    </div>
                                </div>
                                <div className={!isVaulted ? "opacity-50 pointer-events-none" : ""}>
                                    <label htmlFor="vault_select" className="block text-xl font-medium text-foreground">Vault</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.vault_ids[0] || ''}
                                            onChange={(val) => setFormData(prev => ({ ...prev, vault_ids: val ? [val] : [] }))}
                                            placeholder="Select a storage vault"
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={vaults.map(vault => ({ value: String(vault.id), label: vault.name }))}
                                        />
                                    </div>
                                </div>
                                <div className={!isVaulted ? "opacity-50" : ""}>
                                    <label htmlFor="date_vaulted" className="block text-xl font-medium text-foreground">Date Vaulted</label>
                                    <div className="mt-1">
                                        <input
                                            type="date"
                                            id="date_vaulted"
                                            value={formData.date_vaulted}
                                            disabled={!isVaulted}
                                            onChange={(event) => setFormData(prev => ({ ...prev, date_vaulted: event.target.value }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border disabled:cursor-not-allowed"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="box" className="block text-xl font-medium text-foreground">Box</label>
                                    <div className="mt-1">
                                        <textarea
                                            id="box"
                                            rows={1}
                                            maxLength={255}
                                            value={formData.box}
                                            onChange={(event) => setFormData(prev => ({ ...prev, box: event.target.value }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border placeholder-muted-text"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="text-3xl font-medium leading-6 text-foreground border-b border-border-subtle pb-2 mb-4">Verification Information</h3>
                            <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="verification_status" className="block text-xl font-medium text-foreground">Verification Status</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.status}
                                            onChange={(val) => setFormData(prev => ({
                                                ...prev,
                                                status: val,
                                                verified_by_contact_id: val === 'Verified' ? prev.verified_by_contact_id : '',
                                            }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={[
                                                { value: 'Verified', label: 'Verified' },
                                                { value: 'Open', label: 'Open' },
                                                { value: 'Passive', label: 'Passive' },
                                            ]}
                                        />
                                    </div>
                                </div>

                                <div className={formData.status !== 'Verified' ? 'opacity-50' : ''}>
                                    <label htmlFor="verified_by_contact_id" className="block text-xl font-medium text-foreground">Verified By</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.verified_by_contact_id}
                                            onChange={(value) => setFormData(prev => ({ ...prev, verified_by_contact_id: value }))}
                                            placeholder="Select a contact"
                                            disabled={formData.status !== 'Verified'}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={[
                                                { value: '', label: 'No verifier selected' },
                                                ...contacts.map(contact => ({
                                                    value: String(contact.id),
                                                    label: `${contact.first_name} ${contact.last_name}`,
                                                    email: contact.email,
                                                })),
                                            ]}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="is_report_sent" className="block text-xl font-medium text-foreground">Is Report Sent</label>
                                    <div className="mt-1">
                                        <SearchableDropdown
                                            value={formData.is_confirmation_sent ? 'Yes' : 'No'}
                                            onChange={(val) => setFormData(prev => ({ ...prev, is_confirmation_sent: val === 'Yes' }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                            options={[
                                                { value: 'No', label: 'No' },
                                                { value: 'Yes', label: 'Yes' },
                                            ]}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="date_report_sent" className="block text-xl font-medium text-foreground">Date Report Sent</label>
                                    <div className="mt-1">
                                        <input
                                            type="date"
                                            id="date_report_sent"
                                            value={formData.date_report_sent}
                                            onChange={(event) => setFormData(prev => ({ ...prev, date_report_sent: event.target.value }))}
                                            className="shadow-sm focus:ring-crm-500 focus:border-crm-500 block w-full sm:text-xl border-border-subtle bg-black/5 dark:bg-white/5 text-foreground rounded-md py-2 px-3 border"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

                <div className="px-6 pb-6 sm:px-8 sm:pb-8">
                    <label htmlFor="description" className="mb-4 block border-b border-border-subtle pb-2 text-3xl font-medium text-foreground">Description</label>
                    <AutoResizeTextarea id="description" minRows={4} maxLength={1000} value={formData.description}
                        onChange={description => setFormData(prev => ({ ...prev, description }))}
                        className="block w-full rounded-md border border-border-subtle bg-black/5 px-3 py-2 text-xl text-foreground focus:border-crm-500 focus:ring-crm-500 dark:bg-white/5" />
                </div>

                <div className="bg-black/5 dark:bg-white/5 md:bg-transparent px-6 py-4 border-t border-border-subtle flex items-center justify-end gap-3 sm:px-8">
                    <Link
                        href="/dashboard/deposits"
                        className="px-4 py-2 border border-border-subtle shadow-sm text-xl font-medium rounded-md text-foreground bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-crm-500 transition-colors"
                    >
                        Cancel
                    </Link>
                    <button
                        type="submit"
                        disabled={loading}
                        className="inline-flex justify-center px-4 py-2 border border-transparent shadow-sm text-xl font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 transition-colors disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Record Deposit'}
                    </button>
                </div>
            </form>
        </div>
    );
}
