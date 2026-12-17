import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isActivityDueSoon, matchesActivityDueDatePeriod } from '../src/lib/activityDueDates';

const now = new Date(2026, 11, 17, 15, 30);

test('includes the entire seventh overdue day, today, and tomorrow', () => {
    for (const date of ['2026-12-10T00:00:00', '2026-12-17T00:00:00', '2026-12-18T23:59:59.999']) {
        assert.equal(isActivityDueSoon(date, now), true, date);
    }
});

test('excludes dates outside the dashboard window and missing or invalid dates', () => {
    for (const date of ['2026-12-09T23:59:59.999', '2026-12-19T00:00:00', null, 'not a date']) {
        assert.equal(isActivityDueSoon(date, now), false, String(date));
    }
});

test('the Activities list period still includes older overdue dates', () => {
    assert.equal(matchesActivityDueDatePeriod('2026-12-01T12:00:00', 'tomorrow_or_earlier', now), true);
});
