export type DateFilter = {
    field: string;
    comparison: 'before' | 'after';
    date: string;
};

export type DateFieldOption = {
    key: string;
    label: string;
};

export type DateField<Row> = DateFieldOption & {
    getDate: (row: Row) => string | null | undefined;
};

export const createdDateField = {
    key: 'created_at',
    label: 'Date Created',
    getDate: (row: { created_at: string }) => row.created_at,
};

export const createdDateFields = [createdDateField];

export function initialDateFilter(field = createdDateField.key): DateFilter {
    return { field, comparison: 'before', date: '' };
}

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

function calendarDay(value: string | null | undefined) {
    if (!value) return null;
    // Date-only API values are calendar days, not midnight in UTC.
    const literal = dateOnly.test(value);
    const parsed = new Date(literal ? `${value}T00:00:00` : value);
    if (Number.isNaN(parsed.getTime())) return null;
    const day = [
        String(parsed.getFullYear()).padStart(4, '0'),
        String(parsed.getMonth() + 1).padStart(2, '0'),
        String(parsed.getDate()).padStart(2, '0'),
    ].join('-');
    return literal && value !== day ? null : day;
}

export function matchesDateFilter<Row>(row: Row, filter: DateFilter, fields: readonly DateField<Row>[]) {
    if (!filter.date) return true;
    const value = fields.find(field => field.key === filter.field)?.getDate(row);
    const day = calendarDay(value);
    if (!day) return false;
    return filter.comparison === 'before' ? day < filter.date : day > filter.date;
}
