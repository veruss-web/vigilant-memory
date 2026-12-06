import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const { sortNotifications } = load('lib/notification-order');
const n = (id, created_at, time = '') => ({ id, type: 'info', title: id, detail: '', time, page: 'Orders', created_at });

test('stock alerts first (habis before menipis), then real timestamps newest first - not the display text', () => {
  const list = [
    n('order-1', '2026-11-26T10:15:00Z', '10.15'),       // yesterday morning
    n('low-p1', undefined, 'Perlu perhatian'),
    n('order-2', '2026-11-27T09:00:00Z', '09.00'),       // today: must beat yesterday even though "10.15" > "09.00" as text
    n('out-p2', undefined, 'Perlu tindakan'),
    n('act-1', '2026-11-27T11:30:00Z', '27/11/2026, 11.30.00'),
    n('act-0', '2026-12-01T08:00:00Z', '01/12/2026, 08.00.00'), // later month; as text "01/12" < "27/11"
  ];
  assert.deepEqual(sortNotifications(list).map((x) => x.id), ['out-p2', 'low-p1', 'act-0', 'act-1', 'order-2', 'order-1']);
});

test('without a timestamp an item sinks below dated ones and the original order is kept (stable)', () => {
  const list = [n('a', undefined), n('b', '2026-01-01T00:00:00Z'), n('c', undefined), n('d', 'garbage')];
  assert.deepEqual(sortNotifications(list).map((x) => x.id), ['b', 'a', 'c', 'd']);
});

test('does not mutate its input', () => {
  const list = [n('a', '2026-01-01T00:00:00Z'), n('b', '2026-02-01T00:00:00Z')];
  const copy = list.slice();
  sortNotifications(list);
  assert.deepEqual(list, copy);
});
