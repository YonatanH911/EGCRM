import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CellObject } from 'write-excel-file/browser' with { 'resolution-mode': 'import' };
import { excelTable, styleExcelSheet, type ExcelColumn } from '../src/lib/excelExport';

test('keeps the supplied row and column order without exporting hidden fields', () => {
    const rows = [
        { name: 'Second', website: null, privateNotes: 'Not in the view' },
        { name: 'First', website: 'example.com', privateNotes: 'Also hidden' },
    ];
    const columns: ExcelColumn<(typeof rows)[number]>[] = [
        { key: 'website', label: 'Website', value: row => row.website },
        { key: 'name', label: 'Name', value: row => row.name },
    ];
    assert.deepEqual(excelTable('Accounts', columns, rows), {
        name: 'Accounts',
        headers: ['Website', 'Name'],
        rows: [[null, 'Second'], ['example.com', 'First']],
    });
});

test('assigns real numeric cells and literal text cells', () => {
    const values = ['00123', '+972501234567', '=1+1', '\u05E9\u05DC\u05D5\u05DD\nA, "B"', 0, -10, null];
    const sheet = styleExcelSheet({ name: 'Data', headers: values.map(() => 'Label'), rows: [values] });
    const body = sheet.data[1] as CellObject[];
    assert.deepEqual(body.map(cell => cell.value), [...values.slice(0, -1), undefined]);
    assert.deepEqual(body.map(cell => cell.type), [String, String, String, String, Number, Number, undefined]);
});

test('adds a frozen blue header and striped, wrapped data cells', () => {
    const sheet = styleExcelSheet({ name: 'Overview', headers: ['Metric'], rows: [['First'], ['Second']] });
    const [header, first, second] = sheet.data.map(([cell]) => cell as CellObject);
    assert.equal(sheet.sheet, 'Overview');
    assert.equal(sheet.stickyRowsCount, 1);
    assert.equal(sheet.showGridLines, false);
    assert.equal(header.backgroundColor, '#1E40AF');
    assert.equal(header.textColor, '#FFFFFF');
    assert.equal(header.fontWeight, 'bold');
    assert.equal(first.backgroundColor, '#FFFFFF');
    assert.equal(second.backgroundColor, '#EFF6FF');
    assert.equal(second.wrap, true);
});

test('keeps columns comfortably sized and gives long or multiline values extra height', () => {
    const sheet = styleExcelSheet({
        name: 'Deposits',
        headers: ['Box', 'Id'],
        rows: [[`${'A'.repeat(120)}\nnext line`, '00123']],
    });
    assert.deepEqual(sheet.columns.map(column => column.width), [48, 12]);
    assert.ok((sheet.data[1][0] as CellObject).height! > 26);
});
