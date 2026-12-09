export type CsvCell = string | number | null | undefined;
export type CsvRow = readonly CsvCell[];

export type CsvColumn<Row> = {
    key: string;
    label: string;
    value: (row: Row) => CsvCell;
};

export function csvTable<Row>(columns: readonly CsvColumn<Row>[], rows: readonly Row[]): CsvRow[] {
    return [
        columns.map(column => column.label),
        ...rows.map(row => columns.map(column => column.value(row))),
    ];
}

export function csvSections(sections: readonly (readonly CsvRow[])[]): CsvRow[] {
    const rows = sections.flatMap((section, index) => index === 0 ? section : [[], ...section]);
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    return rows.map(row => [...row, ...Array<CsvCell>(width - row.length).fill('')]);
}

function encodeCell(value: CsvCell): string {
    const text = String(value ?? '');
    let prefix = '';
    if (typeof value === 'string') {
        // Excel treats a quoted formula-like value prefixed with a tab as text.
        if (/^[\s\0]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/u.test(text)) prefix = '\t';
        else if (['\t', '\r', '\n', '\0'].includes(text.charAt(0))) prefix = "'";
    }
    return `"${(prefix + text).replaceAll('"', '""')}"`;
}

export function serializeCsv(rows: readonly CsvRow[]): string {
    return '\uFEFF' + rows.map(row => row.map(encodeCell).join(',')).join('\r\n') + '\r\n';
}
