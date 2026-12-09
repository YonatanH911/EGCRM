'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import SearchableDropdown from '@/components/SearchableDropdown';
import { SortDirection } from '@/lib/sorting';

export type SortOption = {
    value: string;
    label: string;
};

interface SortControlProps {
    value: string;
    onChange: (value: string) => void;
    direction: SortDirection;
    onDirectionChange: (direction: SortDirection) => void;
    options: SortOption[];
}

export default function SortControl({
    value,
    onChange,
    direction,
    onDirectionChange,
    options,
}: SortControlProps) {
    const ascending = direction === 'asc';
    const directionLabel = ascending ? 'Ascending' : 'Descending';

    return (
        <div className="flex w-full max-w-full flex-wrap items-center gap-2 sm:w-[24rem]">
            <div className="flex min-w-0 flex-[1_1_11rem] flex-col items-stretch rounded-xl border border-black/5 bg-black/5 dark:border-white/5 dark:bg-white/5 sm:flex-row sm:items-center">
                <span className="px-2 pt-1 text-base font-semibold text-muted-text sm:shrink-0 sm:px-3 sm:pt-0">Sort by</span>
                <div className="min-w-0 flex-1 sm:border-s sm:border-border-subtle">
                    <SearchableDropdown
                        value={value}
                        onChange={onChange}
                        className="min-h-11 gap-1 px-2 py-2 text-lg text-foreground focus-visible:outline-2 focus-visible:outline-crm-500 sm:gap-2 sm:px-3"
                        wrapLabels
                        options={options}
                    />
                </div>
            </div>
            <button
                type="button"
                onClick={() => onDirectionChange(ascending ? 'desc' : 'asc')}
                className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-black/5 bg-black/5 text-foreground transition-colors hover:bg-black/10 focus:outline-none focus:ring-4 focus:ring-crm-500/10 dark:border-white/5 dark:bg-white/5 dark:hover:bg-white/10"
                title={`${directionLabel} order`}
                aria-label={`Sort ${directionLabel.toLowerCase()}; click to switch direction`}
            >
                {ascending ? <ArrowUp className="h-5 w-5" /> : <ArrowDown className="h-5 w-5" />}
            </button>
        </div>
    );
}
