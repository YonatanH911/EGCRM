
'use client';

import { useState, useRef, useEffect } from 'react';
import {
    Bell, X, Sparkles, CheckCircle2, Building2, Briefcase, Filter, Phone, Search, Users,
    Box, CalendarDays, Database, Download, FolderTree, LayoutGrid,
} from 'lucide-react';
import packageInfo from '../../package.json';

const RELEASE_STORAGE_KEY = 'egcrm:last-read-release';

export default function ReleaseNotesDropdown() {
    const [isOpen, setIsOpen] = useState(false);
    const [hasUnread, setHasUnread] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setHasUnread(window.localStorage.getItem(RELEASE_STORAGE_KEY) !== packageInfo.version);

        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const markReleaseRead = () => {
        window.localStorage.setItem(RELEASE_STORAGE_KEY, packageInfo.version);
        setHasUnread(false);
    };

    const toggleOpen = () => {
        if (!isOpen) markReleaseRead();
        setIsOpen(current => !current);
    };

    const notes = [
        {
            title: 'Upcoming and Overdue Activities',
            description: 'The dashboard separates active activities due today or tomorrow from those overdue by up to seven days. The Activities list marks overdue dates in red with a warning icon.',
            icon: CalendarDays,
            color: 'text-rose-500',
            bg: 'bg-rose-500/10',
        },
        {
            title: 'Filtered List Counts',
            description: 'List headers show the total by default and the number of matching records when you search or apply filters.',
            icon: Filter,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Dynamics Opportunities Import',
            description: 'Opportunities can now be imported with their Dynamics notes, stage checklists, currencies, and customer links. Won and lost records appear in the inactive view.',
            icon: Database,
            color: 'text-teal-500',
            bg: 'bg-teal-500/10',
        },
        {
            title: 'Opportunity Rating Filter',
            description: 'Opportunities sort Hot, Warm, then Cold by default. The Rating filter stays visible when you change the sort or no records match.',
            icon: Filter,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Opportunity Contracts and Record Actions',
            description: 'Create a linked draft contract from Close. You can also deactivate, reactivate, or delete opportunities without deleting their linked contracts.',
            icon: Briefcase,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Opportunities Workspace',
            description: 'Manage opportunities in their own list, separate from existing Leads. Open a record to edit General Information, Finances, and Description.',
            icon: Briefcase,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Opportunity Stage Checklists',
            description: 'Develop, Propose, and Close open small popups with notes, completion checklists, and a decision date.',
            icon: CheckCircle2,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Deposit Box and Description',
            description: 'Box and Description are separate editable fields. The deposit list, Box filter, and Excel export now show the stored Box value.',
            icon: Box,
            color: 'text-cyan-500',
            bg: 'bg-cyan-500/10',
        },
        {
            title: 'Styled Excel Workbooks',
            description: 'Export the current view to .xlsx with blue headers, frozen header rows, and separate tabs for dashboard sections.',
            icon: Download,
            color: 'text-teal-500',
            bg: 'bg-teal-500/10',
        },
        {
            title: 'Date Filters and Wider Sorting',
            description: 'Filter your current view by a date field using Before or After, and read full sort labels on desktop and mobile.',
            icon: CalendarDays,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Production Readiness Reports',
            description: 'New release series can send an email report covering CRM availability, login, and missing baseline data.',
            icon: CheckCircle2,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Server and Database Maintenance',
            description: 'Admins can now manage EGCRM services and use compressed database backups to prepare a standby server.',
            icon: Database,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Account Field Recovery',
            description: 'Missing website, phone, description, and address values can now be restored from mapped Dynamics accounts without replacing existing EGCRM data.',
            icon: Database,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Legacy Contact Compatibility',
            description: 'Contracts, activities, and contact-dependent views now remain available when imported Dynamics records contain historical email text that does not meet modern validation rules.',
            icon: CheckCircle2,
            color: 'text-rose-500',
            bg: 'bg-rose-500/10',
        },
        {
            title: 'Dynamics Record Recovery',
            description: 'Accounts, contacts, deposits, and their relationships can now be safely separated when duplicate names, emails, or deposit numbers previously merged distinct Dynamics records.',
            icon: Database,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Complete Dynamics Snapshot',
            description: 'A read-only browser exporter and validated migration workflow now recover active and inactive core CRM data while checking every mapping before database changes are committed.',
            icon: CheckCircle2,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Compact Deposit Layout',
            description: 'Box now sits beside Date Vaulted and directly after Vault in the list, while every deposit column wraps its full value within the page.',
            icon: LayoutGrid,
            color: 'text-indigo-500',
            bg: 'bg-indigo-500/10',
        },
        {
            title: 'Deposit Box and Table',
            description: 'Deposits now show Box in the list and under Vault Information, with Date Received before Supplier, complete version values, and newest deposits first.',
            icon: Box,
            color: 'text-cyan-500',
            bg: 'bg-cyan-500/10',
        },
        {
            title: 'Date Vaulted',
            description: 'Deposits now include a Date Vaulted calendar field under Vault Information, supported by forms, the API, Excel imports, and Dynamics recovery.',
            icon: CalendarDays,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Deposit Data Recovery',
            description: 'A safe Dynamics exporter and dry-run migration can restore confirmation, vaulting, verification, and report details missing from historical deposits.',
            icon: Database,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Organized Maintenance Tools',
            description: 'Backend migrations and regression tests now live in dedicated folders with updated commands and full test coverage.',
            icon: FolderTree,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
        },
        {
            title: 'Project Cleanup',
            description: 'Removed obsolete maintenance utilities and unused starter assets while preserving current migrations, imports, and production data tools.',
            icon: CheckCircle2,
            color: 'text-violet-500',
            bg: 'bg-violet-500/10',
        },
        {
            title: 'Reliable Account Editing',
            description: 'Account edit fields now retain keyboard focus while typing, so details can be updated continuously without clicking the field again.',
            icon: CheckCircle2,
            color: 'text-rose-500',
            bg: 'bg-rose-500/10',
        },
        {
            title: 'Contract Accounts',
            description: 'Beneficiary and Supplier titles now select their related accounts directly, replacing the separate Related Account field.',
            icon: Building2,
            color: 'text-indigo-500',
            bg: 'bg-indigo-500/10',
        },
        {
            title: 'Inactive-Only Views',
            description: 'The inactive checkbox now switches every supported list from active records to inactive records only.',
            icon: Filter,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
        },
        {
            title: 'Consistent Inactive Records',
            description: 'Inactive contacts, contracts, deposits, vaults, activities, and accounts are clearly labeled and can be reactivated from their lists.',
            icon: Users,
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
        },
        {
            title: 'Contact Phone Fields',
            description: 'Contacts now separate Business Phone and Mobile Phone, with search, filtering, copy controls, and updated Excel data.',
            icon: Phone,
            color: 'text-cyan-500',
            bg: 'bg-cyan-500/10',
        },
        {
            title: 'Contract Contact Search',
            description: 'Beneficiary and Supplier contact searches now return unique matching names and display only first and last name when selected.',
            icon: Search,
            color: 'text-amber-500',
            bg: 'bg-amber-500/10',
        }
    ];

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={toggleOpen}
                className={`relative p-2 transition-all rounded-xl hover:bg-black/5 dark:hover:bg-white/5 ${
                    isOpen
                        ? 'text-foreground bg-black/5 dark:bg-white/5'
                        : hasUnread
                            ? 'bg-indigo-500/10 text-indigo-500 ring-1 ring-indigo-500/40 shadow-[0_0_16px_rgba(99,102,241,0.65)]'
                            : 'text-muted-text hover:text-foreground'
                }`}
                title={hasUnread ? `What's new in v${packageInfo.version}` : "What's new"}
                aria-label={hasUnread ? `Unread release notes for version ${packageInfo.version}` : 'Release notes'}
                aria-expanded={isOpen}
            >
                <Bell className={`w-5 h-5 ${hasUnread ? 'animate-pulse' : ''}`} />
                {hasUnread && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-indigo-500 rounded-full border-2 border-surface" />}
            </button>

            {isOpen && (
                <div className="absolute ltr:right-0 rtl:left-0 mt-3 w-80 sm:w-96 bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-border-subtle overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="px-5 py-4 border-b border-border-subtle bg-zinc-50 dark:bg-zinc-800/50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-indigo-500" />
                            <h3 className="text-xl font-bold text-foreground">What's New</h3>
                            <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 font-mono text-sm font-semibold text-indigo-500">
                                v{packageInfo.version}
                            </span>
                        </div>
                        <button onClick={() => setIsOpen(false)} className="text-muted-text hover:text-foreground">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    
                    <div className="max-h-[70vh] overflow-y-auto p-5 space-y-6 bg-white dark:bg-zinc-900">
                        {notes.map((note, i) => (
                            <div key={i} className="flex gap-4 group">
                                <div className={`flex-shrink-0 w-10 h-10 rounded-xl ${note.bg} flex items-center justify-center transition-transform group-hover:scale-110`}>
                                    <note.icon className={`w-5 h-5 ${note.color}`} />
                                </div>
                                <div className="space-y-1">
                                    <h4 className="text-xl font-semibold text-foreground flex items-center gap-2">
                                        {note.title}
                                        <CheckCircle2 className="w-3 h-3 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </h4>
                                    <p className="text-lg text-muted-text leading-relaxed">
                                        {note.description}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 border-t border-border-subtle text-center">
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="text-base font-bold uppercase tracking-widest text-muted-text hover:text-foreground transition-colors"
                        >
                            Dismiss All
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
