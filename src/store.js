export const STORAGE_KEY = 'taban-family-trips-v1';

export const PACKING_CATEGORIES = [
  '證件與金錢',
  '衣物與配件',
  '健康與清潔',
  '電子用品',
  '親子用品',
  '其他',
];

export function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createDemoTrip() {
  return {
    id: createId(),
    name: '範例｜週末小旅行',
    destination: '台南',
    startDate: '2027-05-01',
    endDate: '2027-05-03',
    travelers: [],
    itinerary: [
      { id: createId(), date: '2027-05-01', time: '10:00', title: '抵達後先寄放行李', place: '住宿附近', note: '留一點緩衝時間，先補充水分。' },
      { id: createId(), date: '2027-05-01', time: '14:00', title: '景點自由活動', place: '可替換成想去的景點', note: '範例行程，可直接編輯或刪除。' },
      { id: createId(), date: '2027-05-02', time: '09:30', title: '早餐後出發', place: '', note: '記得帶水壺與防曬用品。' },
    ],
    packingItems: [
      { id: createId(), name: '身分證件與健保卡', category: '證件與金錢', quantity: '每人 1 份', assignee: '全家', checked: false },
      { id: createId(), name: '換洗衣物', category: '衣物與配件', quantity: '每人 2 套', assignee: '全家', checked: false },
      { id: createId(), name: '常用藥品', category: '健康與清潔', quantity: '1 組', assignee: '全家', checked: false },
      { id: createId(), name: '充電器與行動電源', category: '電子用品', quantity: '1 組', assignee: '全家', checked: true },
      { id: createId(), name: '濕紙巾與備用袋', category: '親子用品', quantity: '各 1 包', assignee: '全家', checked: false },
    ],
  };
}

export function createTrip({ name, destination = '', startDate = '', endDate = '', travelers = [] }) {
  const people = Array.isArray(travelers)
    ? travelers.map((person) => String(person).trim()).filter(Boolean)
    : String(travelers).split(/[，,、\n]/).map((person) => person.trim()).filter(Boolean);
  return {
    id: createId(),
    name: String(name ?? '').trim() || '未命名旅程',
    destination: String(destination ?? '').trim(),
    startDate,
    endDate,
    travelers: people,
    itinerary: [],
    packingItems: [],
  };
}

function cleanString(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function cleanDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : '';
}

export function normalizeTrip(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const travelers = Array.isArray(raw.travelers)
    ? raw.travelers.map((person) => cleanString(person, 40)).filter(Boolean).slice(0, 30)
    : [];
  const itinerary = Array.isArray(raw.itinerary)
    ? raw.itinerary.filter((item) => item && typeof item === 'object').slice(0, 500).map((item) => ({
      id: cleanString(item.id, 100) || createId(),
      date: cleanDate(item.date),
      time: /^\d{2}:\d{2}$/.test(item.time ?? '') ? item.time : '',
      title: cleanString(item.title, 140) || '未命名活動',
      place: cleanString(item.place, 180),
      note: cleanString(item.note, 1200),
    }))
    : [];
  const packingItems = Array.isArray(raw.packingItems)
    ? raw.packingItems.filter((item) => item && typeof item === 'object').slice(0, 1000).map((item) => ({
      id: cleanString(item.id, 100) || createId(),
      name: cleanString(item.name, 140) || '未命名物品',
      category: PACKING_CATEGORIES.includes(item.category) ? item.category : '其他',
      quantity: cleanString(item.quantity, 60),
      assignee: cleanString(item.assignee, 40) || '全家',
      checked: item.checked === true,
    }))
    : [];
  return {
    id: cleanString(raw.id, 100) || createId(),
    name: cleanString(raw.name, 100) || '未命名旅程',
    destination: cleanString(raw.destination, 100),
    startDate: cleanDate(raw.startDate),
    endDate: cleanDate(raw.endDate),
    travelers,
    itinerary,
    packingItems,
  };
}

export function loadTrips(storage = globalThis.localStorage) {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed.map(normalizeTrip).filter(Boolean);
    }
  } catch {
    // A blocked or malformed local store should not prevent the planner from opening.
  }
  return [createDemoTrip()];
}

export function saveTrips(trips, storage = globalThis.localStorage) {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(trips.map(normalizeTrip).filter(Boolean)));
    return true;
  } catch {
    return false;
  }
}

export function parseTripsJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('檔案不是有效的 JSON 格式。');
  }
  const values = Array.isArray(parsed) ? parsed : parsed?.trips;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('備份中找不到旅程資料。');
  }
  const trips = values.map(normalizeTrip).filter(Boolean);
  if (!trips.length) throw new Error('備份中沒有可讀取的旅程。');
  return trips;
}

export function getStarterPackingItems() {
  const suggestions = [
    ['身分證件／護照', '證件與金錢', '每人 1 份'],
    ['訂房與交通資料', '證件與金錢', '1 組'],
    ['換洗衣物', '衣物與配件', '每人 2 套'],
    ['外套與雨具', '衣物與配件', '依天氣準備'],
    ['常用藥與兒童藥品', '健康與清潔', '1 組'],
    ['牙刷、牙膏與清潔用品', '健康與清潔', '每人 1 組'],
    ['充電器與行動電源', '電子用品', '1 組'],
    ['水壺與小點心', '親子用品', '依人數準備'],
    ['濕紙巾與備用袋', '親子用品', '各 1 包'],
  ];
  return suggestions.map(([name, category, quantity]) => ({
    id: createId(), name, category, quantity, assignee: '全家', checked: false,
  }));
}
