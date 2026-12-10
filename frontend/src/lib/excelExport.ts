import type { Row } from 'write-excel-file/browser' with { 'resolution-mode': 'import' };

type ExcelCell = string | number | null | undefined;
type ExcelRow = readonly ExcelCell[];

export type ExcelColumn<T> = {
    key: string;
    label: string;
    value: (record: T) => ExcelCell;
};

export type ExcelSheet = {
    name: string;
    headers: readonly string[];
    rows: readonly ExcelRow[];
};

export function excelTable<T>(name: string, columns: readonly ExcelColumn<T>[], records: readonly T[]): ExcelSheet {
    return {
        name,
        headers: columns.map(column => column.label),
        rows: records.map(record => columns.map(column => column.value(record))),
    };
}

function lines(value: ExcelCell) {
    return String(value ?? '').split(/\r\n|\r|\n/);
}

export function styleExcelSheet({ name, headers, rows }: ExcelSheet) {
    const columns = headers.map(label => ({ width: Math.min(48, Math.max(12, label.length + 3)) }));
    for (const row of rows) {
        columns.forEach((column, index) => {
            for (const line of lines(row[index])) {
                column.width = Math.min(48, Math.max(column.width, line.length + 3));
            }
        });
    }

    const header: Row = headers.map(value => ({
        value,
        type: String,
        backgroundColor: '#1E40AF',
        textColor: '#FFFFFF',
        fontWeight: 'bold',
        alignVertical: 'center',
        wrap: true,
        height: 26,
    }));
    const body: Row[] = rows.map((row, index) => {
        const lineCount = columns.reduce((height, { width }, column) =>
            Math.max(height, lines(row[column]).reduce((total, line) =>
                total + Math.max(1, Math.ceil(line.length / (width - 3))), 0)), 1);

        return columns.map((_, column) => {
            const value = row[column];
            const style = {
                backgroundColor: index % 2 === 0 ? '#FFFFFF' : '#EFF6FF',
                textColor: '#0F172A',
                alignVertical: 'center' as const,
                wrap: true,
                height: Math.min(400, 14 * lineCount + 6),
            };
            if (value == null) return style;
            // Keep IDs and formula-looking values as literal text.
            return typeof value === 'number'
                ? { ...style, value, type: Number }
                : { ...style, value, type: String };
        });
    });

    return { sheet: name, columns, data: [header, ...body], stickyRowsCount: 1, showGridLines: false };
}
