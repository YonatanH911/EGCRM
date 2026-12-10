'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import clsx from 'clsx';
import CopyButton from '@/components/CopyButton';

export type DropdownOption = {
    value: string;
    label: string;
    email?: string | null;
    searchText?: string;
};

interface BaseSearchableDropdownProps {
    options: DropdownOption[];
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    className?: string;
    disabled?: boolean;
    wrapLabels?: boolean;
    labelledBy?: string;
}

type SearchableDropdownProps = BaseSearchableDropdownProps & (
    | {
        value: string;
        onChange: (value: string) => void;
        multiple?: false;
    }
    | {
        value: string[];
        onChange: (value: string[]) => void;
        multiple: true;
    }
);

export default function SearchableDropdown({
    value,
    options,
    onChange,
    placeholder = 'Select an option',
    searchPlaceholder = 'Type to filter...',
    emptyText = 'No options found',
    className,
    disabled = false,
    wrapLabels = false,
    labelledBy,
    multiple = false,
}: SearchableDropdownProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [menuStyle, setMenuStyle] = useState({ left: 0, top: 0, width: 0, maxHeight: 256 });
    const rootRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const selectedValues = useMemo(
        () => multiple && Array.isArray(value) ? value : [],
        [multiple, value]
    );
    const selected = !multiple && typeof value === 'string'
        ? options.find(option => option.value === value)
        : undefined;
    const selectedOptions = multiple
        ? options.filter(option => selectedValues.includes(option.value))
        : [];
    const filteredOptions = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        if (!normalizedQuery) return options;
        return options.filter(option => {
            if (option.searchText !== undefined) {
                return option.searchText.toLowerCase().includes(normalizedQuery);
            }
            return option.label.toLowerCase().includes(normalizedQuery) ||
                option.value.toLowerCase().includes(normalizedQuery) ||
                Boolean(option.email?.toLowerCase().includes(normalizedQuery));
        });
    }, [options, query]);

    useEffect(() => {
        if (!open) return;
        const updateMenuPosition = () => {
            const rect = rootRef.current?.getBoundingClientRect();
            if (!rect) return;
            const viewportPadding = 12;
            const gap = 8;
            const preferredHeight = 256;
            const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
            const spaceAbove = rect.top - viewportPadding;
            const opensAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
            const maxHeight = Math.max(160, Math.min(preferredHeight, opensAbove ? spaceAbove - gap : spaceBelow - gap));

            const width = wrapLabels
                ? Math.min(Math.max(rect.width, 192), window.innerWidth - viewportPadding * 2)
                : rect.width;

            setMenuStyle({
                left: wrapLabels
                    ? Math.max(viewportPadding, Math.min(rect.left, window.innerWidth - width - viewportPadding))
                    : rect.left,
                top: opensAbove
                    ? Math.max(viewportPadding, rect.top - maxHeight - gap)
                    : Math.min(rect.bottom + gap, window.innerHeight - viewportPadding),
                width,
                maxHeight,
            });
        };

        updateMenuPosition();
        window.setTimeout(() => inputRef.current?.focus(), 0);

        const handlePointerDown = (event: MouseEvent) => {
            const target = event.target as Node;
            if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
                setOpen(false);
                setQuery('');
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                setQuery('');
            }
        };

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('resize', updateMenuPosition);
        window.addEventListener('scroll', updateMenuPosition, true);

        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('resize', updateMenuPosition);
            window.removeEventListener('scroll', updateMenuPosition, true);
        };
    }, [open, wrapLabels]);

    const removeOption = (nextValue: string) => {
        if (!multiple) return;
        (onChange as (value: string[]) => void)(selectedValues.filter(item => item !== nextValue));
    };

    const selectOption = (nextValue: string) => {
        if (multiple) {
            if (!nextValue || selectedValues.includes(nextValue)) return;
            (onChange as (value: string[]) => void)([...selectedValues, nextValue]);
            setQuery('');
            window.setTimeout(() => inputRef.current?.focus(), 0);
            return;
        }

        (onChange as (value: string) => void)(nextValue);
        setOpen(false);
        setQuery('');
    };

    const toggleOpen = () => {
        if (!disabled) setOpen(prev => !prev);
    };

    return (
        <div ref={rootRef} className="relative w-full">
            <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-labelledby={labelledBy}
                aria-disabled={disabled}
                onClick={toggleOpen}
                onKeyDown={event => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggleOpen();
                    }
                }}
                className={clsx(
                    'flex w-full cursor-pointer items-center justify-between gap-3 text-left',
                    disabled && 'cursor-not-allowed opacity-60',
                    className
                )}
            >
                {multiple ? (
                    <span className={clsx('min-w-0 flex-1', selectedOptions.length === 0 && 'text-muted-text')}>
                        {selectedOptions.length > 0 ? (
                            <span className="flex flex-wrap gap-2">
                                {selectedOptions.map(option => (
                                    <span
                                        key={option.value}
                                        className="inline-flex max-w-full items-center gap-1 rounded-lg bg-crm-500/10 px-2 py-0.5 text-crm-500"
                                    >
                                        <span className="truncate">{option.label}</span>
                                        <CopyButton value={option.email} label={`Copy email for ${option.label}`} />
                                        <span
                                            role="button"
                                            tabIndex={0}
                                            onClick={event => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                removeOption(option.value);
                                            }}
                                            onKeyDown={event => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    removeOption(option.value);
                                                }
                                            }}
                                            className="rounded-full p-0.5 hover:bg-crm-500/20"
                                            aria-label={`Remove ${option.label}`}
                                        >
                                            <X className="h-3 w-3" />
                                        </span>
                                    </span>
                                ))}
                            </span>
                        ) : placeholder}
                    </span>
                ) : (
                    <>
                        <span className={clsx('min-w-0 flex-1', wrapLabels ? 'whitespace-normal break-words' : 'truncate', !selected && 'text-muted-text')}>
                            {selected?.label || placeholder}
                        </span>
                        <CopyButton value={selected?.email} label={`Copy email for ${selected?.label || 'contact'}`} />
                    </>
                )}
                <ChevronDown className={clsx('h-4 w-4 flex-shrink-0 text-muted-text transition-transform', open && 'rotate-180')} />
            </div>

            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    className="fixed z-[9999] overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-2xl"
                    style={{ left: menuStyle.left, top: menuStyle.top, width: menuStyle.width }}
                >
                    <div className="relative border-b border-border-subtle">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-text" />
                        <input
                            ref={inputRef}
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                            placeholder={searchPlaceholder}
                            className="w-full bg-transparent py-2.5 pl-9 pr-3 text-xl text-foreground placeholder-muted-text outline-none"
                        />
                    </div>
                    <div className="overflow-y-auto py-1" style={{ maxHeight: menuStyle.maxHeight }}>
                        {filteredOptions.length > 0 ? (
                            filteredOptions.map((option, optionIndex) => {
                                const active = multiple
                                    ? selectedValues.includes(option.value)
                                    : option.value === value;
                                return (
                                    <div
                                        key={`${option.value}-${option.label}-${optionIndex}`}
                                        className={clsx(
                                            'flex w-full items-center gap-2 pr-3 text-left text-xl transition-colors',
                                            active
                                                ? 'bg-crm-500/10 text-crm-500'
                                                : 'text-foreground hover:bg-black/5 dark:hover:bg-white/5'
                                        )}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => selectOption(option.value)}
                                            className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-3 text-left"
                                        >
                                            <span className={clsx('min-w-0 flex-1', wrapLabels ? 'whitespace-normal break-words' : 'truncate')}>{option.label}</span>
                                            {option.email && (
                                                <span className="min-w-0 max-w-[45%] truncate text-base text-muted-text" title={option.email}>
                                                    {option.email}
                                                </span>
                                            )}
                                            {active
                                                ? <Check className="h-4 w-4 flex-shrink-0" />
                                                : multiple && <Plus className="h-4 w-4 flex-shrink-0" />
                                            }
                                        </button>
                                        <CopyButton value={option.email} label={`Copy email for ${option.label}`} />
                                    </div>
                                );
                            })
                        ) : (
                            <div className="px-3 py-3 text-xl text-muted-text">{emptyText}</div>
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
