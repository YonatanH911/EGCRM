import assert from 'node:assert/strict';
import { test } from 'node:test';
import { csvSections, csvTable, serializeCsv, type CsvColumn } from '../src/lib/csvExport';

test('uses the requested column order and the supplied row order only', () => {
    const rows = [
        { name: 'Second', website: null, privateNotes: 'Not in the view' },
        { name: 'First', website: 'example.com', privateNotes: 'Also hidden' },
    ];
    const columns: CsvColumn<(typeof rows)[number]>[] = [
        { key: 'website', label: 'Website', value: row => row.website },
        { key: 'name', label: 'Name', value: row => row.name },
    ];
    assert.deepEqual(csvTable(columns, rows), [
        ['Website', 'Name'],
        [null, 'Second'],
        ['example.com', 'First'],
    ]);
});

test('preserves Unicode, newlines, quotes, commas, zero, and empty cells', () => {
    assert.equal(
        serializeCsv([['Name', 'Box', 'Value', 'Website'], ['\u05E9\u05DC\u05D5\u05DD', 'A, "B"\nC', 0, null]]),
        '\uFEFF"Name","Box","Value","Website"\r\n"\u05E9\u05DC\u05D5\u05DD","A, ""B""\nC","0",""\r\n',
    );
});

test('protects formula-like text without changing actual negative numbers', () => {
    assert.equal(
        serializeCsv([['=1+1', '  +123', '-example', '@test', '\t=test', '\uFF1Dtest', -10]]),
        '\uFEFF"\t=1+1","\t  +123","\t-example","\t@test","\t\t=test","\t\uFF1Dtest","-10"\r\n',
    );
});

test('separates dashboard sections without producing inconsistent row widths', () => {
    assert.deepEqual(csvSections([
        [['Overview'], ['Total Accounts', 3]],
        [['Open Deposits'], ['Product Name', 'Deposit number', 'Supplier'], ['Product', '0001', null]],
    ]), [
        ['Overview', '', ''],
        ['Total Accounts', 3, ''],
        ['', '', ''],
        ['Open Deposits', '', ''],
        ['Product Name', 'Deposit number', 'Supplier'],
        ['Product', '0001', null],
    ]);
});
