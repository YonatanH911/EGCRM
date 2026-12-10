'use client';

import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { styleExcelSheet, type ExcelSheet } from '@/lib/excelExport';

type Props = {
    filename: string;
    getSheets: () => readonly ExcelSheet[];
    disabled?: boolean;
};

export default function ExportToExcelButton({ filename, getSheets, disabled }: Props) {
    const [exporting, setExporting] = useState(false);
    const [failed, setFailed] = useState(false);

    async function exportWorkbook() {
        if (disabled || exporting) return;
        setExporting(true);
        setFailed(false);
        try {
            const sheets = getSheets().map(styleExcelSheet);
            const { default: writeExcelFile } = await import('write-excel-file/browser');
            await writeExcelFile(sheets, { fontFamily: 'Calibri', fontSize: 11 }).toFile(`${filename}.xlsx`);
        } catch {
            setFailed(true);
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="min-w-0 max-w-full">
            <button type="button" onClick={exportWorkbook} disabled={disabled || exporting} aria-busy={exporting}
                className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-border-subtle px-2 py-2 text-start text-base font-semibold text-foreground transition-colors hover:bg-background-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crm-500 disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-4">
                {exporting
                    ? <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
                    : <Download aria-hidden="true" className="h-4 w-4 shrink-0" />}
                <span className="min-w-0 break-words">Export to Excel</span>
            </button>
            {failed && <p role="alert" className="mt-1 text-sm text-red-500">Export failed. Try again.</p>}
        </div>
    );
}
