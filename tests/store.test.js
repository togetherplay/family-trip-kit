import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKING_CATEGORIES,
  STORAGE_KEY,
  createDemoTrip,
  createTrip,
  getStarterPackingItems,
  loadTrips,
  normalizeTrip,
  parseTripsJson,
  saveTrips,
} from '../src/store.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

test('createTrip trims fields and parses comma-separated travelers', () => {
  const trip = createTrip({ name: '  春假旅行  ', destination: ' 京都 ', travelers: '旅伴甲、旅伴乙,旅伴丙' });
  assert.equal(trip.name, '春假旅行');
  assert.equal(trip.destination, '京都');
  assert.deepEqual(trip.travelers, ['旅伴甲', '旅伴乙', '旅伴丙']);
  assert.deepEqual(trip.itinerary, []);
});

test('createTrip leaves traveler count unspecified when none are entered', () => {
  const trip = createTrip({ name: '城市小旅行' });
  assert.deepEqual(trip.travelers, []);
});

test('demo trip uses generic sample data without a fixed traveler count', () => {
  const trip = createDemoTrip();
  assert.deepEqual(trip.travelers, []);
  assert.equal(trip.name, '範例｜週末小旅行');
  assert.ok(trip.itinerary.every((item) => !item.title.includes('親子')));
});

test('normalizeTrip rejects non-objects and cleans unsupported values', () => {
  assert.equal(normalizeTrip(null), null);
  const trip = normalizeTrip({
    name: '  福岡  ',
    startDate: '2027-03-20',
    endDate: 'bad-date',
    travelers: [' 旅伴甲 ', '', '旅伴乙'],
    itinerary: [{ title: ' 景點 ', date: '2027-03-21', time: '09:00', note: '<script>' }],
    packingItems: [{ name: '雨衣', category: '未定類別', checked: 'false' }],
  });
  assert.equal(trip.name, '福岡');
  assert.equal(trip.endDate, '');
  assert.deepEqual(trip.travelers, ['旅伴甲', '旅伴乙']);
  assert.equal(trip.itinerary[0].title, '景點');
  assert.equal(trip.packingItems[0].category, '其他');
  assert.equal(trip.packingItems[0].checked, false);
});

test('saveTrips and loadTrips preserve the local trip collection', () => {
  const storage = memoryStorage();
  const trip = createDemoTrip();
  assert.equal(saveTrips([trip], storage), true);
  assert.deepEqual(loadTrips(storage), [trip]);
  assert.ok(storage.getItem(STORAGE_KEY));
});

test('loadTrips falls back to a demo trip when stored JSON is malformed', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{bad json' });
  const trips = loadTrips(storage);
  assert.equal(trips.length, 1);
  assert.equal(trips[0].name, '範例｜週末小旅行');
});

test('parseTripsJson accepts exported envelopes and raw trip arrays', () => {
  const trip = createDemoTrip();
  assert.deepEqual(parseTripsJson(JSON.stringify({ format: 'taban-backup', version: 1, trips: [trip] })), [trip]);
  assert.deepEqual(parseTripsJson(JSON.stringify([trip])), [trip]);
});

test('parseTripsJson gives useful errors for invalid backups', () => {
  assert.throws(() => parseTripsJson('not json'), /有效的 JSON/);
  assert.throws(() => parseTripsJson('{"trips":[]}'), /找不到旅程/);
  assert.throws(() => parseTripsJson('{"hello":"world"}'), /找不到旅程/);
});

test('starter packing suggestions use supported categories and unique ids', () => {
  const items = getStarterPackingItems();
  assert.ok(items.length >= 8);
  assert.ok(items.every((item) => PACKING_CATEGORIES.includes(item.category)));
  assert.equal(new Set(items.map((item) => item.id)).size, items.length);
});
