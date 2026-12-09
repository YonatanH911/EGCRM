'use client';

import { Download } from 'lucide-react';
import { serializeCsv, type CsvRow } from '@/lib/csvExport';

type Props = {
    filename: string;
    getRows: () => readonly CsvRow[];
    disabled?: boolean;
};

export default function ExportToExcelButton({ filename, getRows, disabled }: Props) {
    function exportCsv() {
        const url = URL.createObjectURL(new Blob([serializeCsv(getRows())], {
            type: 'text/csv;charset=utf-8',
        }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return (
        <button type="button" onClick={exportCsv} disabled={disabled}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-border-subtle px-2 py-2 text-start text-base font-semibold text-foreground transition-colors hover:bg-background-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crm-500 disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-4">
            <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">Export to Excel</span>
        </button>
    );
}
