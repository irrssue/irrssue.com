// The date a gem photo was taken: read leniently, shown plainly.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { takenDate } from '../src/lib/content.js';

test('a photo date shows as much as is known', () => {
    assert.deepEqual(takenDate('2025-12-07'), { iso: '2025-12-07', text: 'Dec 7, 2025' });
    assert.deepEqual(takenDate(' 2025-12 '), { iso: '2025-12', text: 'Dec 2025' });
    assert.deepEqual(takenDate('2025'), { iso: '2025', text: '2025' });
});

test('a date that is not real shows nothing', () => {
    for (const bad of ['', null, '2025-13', '2025-00', '2025-02-30', '12/07/2025', 'last winter', '1500']) {
        assert.equal(takenDate(bad), null, String(bad));
    }
});
