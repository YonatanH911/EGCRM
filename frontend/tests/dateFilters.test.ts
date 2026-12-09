import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createdDateField, initialDateFilter, matchesDateFilter, type DateFilter } from '../src/lib/dateFilters';

const fields = [
    createdDateField,
    { key: 'received', label: 'Date Received', getDate: (row: { received: string | null }) => row.received },
];
const date = '2026-07-20';
const before: DateFilter = { field: 'received', date, comparison: 'before' };
const after: DateFilter = { ...before, comparison: 'after' };

test('uses the selected date field instead of the creation date', () => {
    const row = { received: '2026-07-19', created_at: '2026-07-21' };
    assert.equal(matchesDateFilter(row, before, fields), true);
    assert.equal(matchesDateFilter(row, { ...before, field: 'created_at' }, fields), false);
});

test('before and after both exclude the entire chosen day', () => {
    for (const received of [date, `${date}T00:00:00`, `${date}T23:59:59.999`]) {
        const row = { received, created_at: '' };
        assert.equal(matchesDateFilter(row, before, fields), false);
        assert.equal(matchesDateFilter(row, after, fields), false);
    }
    assert.equal(matchesDateFilter({ received: '2026-07-19T23:59:59', created_at: '' }, before, fields), true);
    assert.equal(matchesDateFilter({ received: '2026-07-21T00:00:00', created_at: '' }, after, fields), true);
});

test('compares timestamp values using the day displayed in the local timezone', () => {
    const localLateEvening = new Date(2026, 6, 20, 23, 30).toISOString();
    const row = { received: localLateEvening, created_at: '' };
    assert.equal(matchesDateFilter(row, before, fields), false);
    assert.equal(matchesDateFilter(row, after, fields), false);
});

test('ignores missing and invalid dates only when the filter is clear', () => {
    for (const received of [null, '', 'not a date', '2026-02-30']) {
        const row = { received, created_at: date };
        assert.equal(matchesDateFilter(row, before, fields), false);
        assert.equal(matchesDateFilter(row, after, fields), false);
        assert.equal(matchesDateFilter(row, initialDateFilter('received'), fields), true);
    }
});
