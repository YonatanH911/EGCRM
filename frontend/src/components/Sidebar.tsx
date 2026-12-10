'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { LayoutDashboard, Users, Building2, Briefcase, Target, LogOut, FileText, Shield, Landmark, Activity } from 'lucide-react';
import clsx from 'clsx';

const navItems = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Accounts', href: '/dashboard/accounts', icon: Building2 },
    { name: 'Contacts', href: '/dashboard/contacts', icon: Users },
    { name: 'Opportunities', href: '/dashboard/opportunities', icon: Briefcase },
    { name: 'Contracts', href: '/dashboard/contracts', icon: FileText },
    { name: 'Activities', href: '/dashboard/activities', icon: Activity },
    { name: 'Vaults', href: '/dashboard/vaults', icon: Shield },
    { name: 'Deposits', href: '/dashboard/deposits', icon: Landmark },
];

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState<{ name: string, role: string } | null>(null);

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const response = await api.get('/users/me');
                setUser(response.data);
            } catch (err) {
                console.error("Failed to load user profile", err);
            }
        };
        fetchUser();
    }, []);

    const handleLogout = () => {
        localStorage.removeItem('token');
        router.push('/login');
    };

    return (
        <aside className="flex h-screen w-14 shrink-0 flex-col border-e border-border-subtle bg-surface shadow-2xl sm:w-64">

            {/* Logo */}
            <div className="flex h-16 shrink-0 items-center justify-center gap-3 border-b border-border-subtle px-2 sm:justify-start sm:px-5">
                <div className="relative">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-gradient-to-br from-crm-500 to-blue-500">
                        <Target className="w-4.5 h-4.5 text-white" strokeWidth={2.5} />
                    </div>
                    <span className="absolute -top-0.5 ltr:-right-0.5 rtl:-left-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-surface animate-pulse" />
                </div>
                <span className="sr-only text-3xl font-bold tracking-tight text-foreground sm:not-sr-only">
                    EG<span className="gradient-text">CRM</span>
                </span>
            </div>

            {/* Nav */}
            <div className="flex-1 space-y-0.5 overflow-y-auto px-1.5 py-5 sm:px-3">
                <p className="mb-3 hidden px-2 text-base font-bold uppercase tracking-widest text-muted-text sm:block">Main Menu</p>
                {navItems.map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            title={item.name}
                            className={clsx(
                                "group relative flex items-center justify-center gap-3 overflow-hidden rounded-xl px-2 py-2.5 text-xl font-medium transition-all duration-200 sm:justify-start sm:px-3",
                                isActive
                                    ? "text-crm-600 dark:text-white bg-crm-50 dark:bg-white/5"
                                    : "text-muted-text hover:text-foreground hover:bg-black/5 dark:hover:bg-white/5"
                            )}
                        >
                            {isActive && (
                                <span className="absolute ltr:left-0 rtl:right-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r bg-crm-500" />
                            )}
                            <Icon className={clsx("w-4.5 h-4.5 relative z-10 flex-shrink-0",
                                isActive ? "text-crm-600 dark:text-crm-400" : "text-muted-text group-hover:text-foreground")} />
                            <span className="sr-only sm:not-sr-only">{item.name}</span>
                        </Link>
                    );
                })}
            </div>

            {/* User footer */}
            <div className="border-t border-border-subtle p-1.5 sm:p-3">
                <div className="flex items-center justify-center rounded-xl border border-border-subtle bg-surface-hover px-1 py-1.5 sm:justify-between sm:px-2 sm:py-2">
                    <div className="hidden items-center gap-3 overflow-hidden sm:flex">
                        <div className="w-8 h-8 flex-shrink-0 rounded-full flex items-center justify-center text-white font-bold text-lg uppercase shadow-lg bg-gradient-to-br from-crm-500 to-blue-500">
                            {user ? user.name.slice(0, 2) : 'US'}
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="text-xl font-semibold text-foreground truncate">{user ? user.name : 'Loading…'}</span>
                            <span className="text-lg text-muted-text truncate">{user ? user.role : 'Member'}</span>
                        </div>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="p-1.5 text-muted-text hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-all duration-200"
                        title="Log out"
                        aria-label="Log out"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
