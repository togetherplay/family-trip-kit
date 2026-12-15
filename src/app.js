import {
  PACKING_CATEGORIES,
  createId,
  createTrip,
  getStarterPackingItems,
  loadTrips,
  parseTripsJson,
  saveTrips,
} from './store.js';

const app = document.querySelector('#app');
const modalRoot = document.querySelector('#modal-root');
const picker = document.querySelector('#trip-picker');
const importFile = document.querySelector('#import-file');
const state = {
  trips: loadTrips(),
  activeTripId: null,
  tab: 'itinerary',
  categoryFilter: '全部',
  personFilter: '全部',
  modal: null,
  editingEventId: null,
};
state.activeTripId = state.trips[0]?.id ?? null;

const CATEGORY_ICONS = {
  '證件與金錢': '◈', '衣物與配件': '◌', '健康與清潔': '＋',
  '電子用品': '⌁', '親子用品': '♡', '其他': '•',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function persist() {
  if (!saveTrips(state.trips)) toast('瀏覽器儲存空間不足，請先匯出備份。');
}

function activeTrip() {
  return state.trips.find((trip) => trip.id === state.activeTripId) ?? null;
}

function formatDate(value, options = { month: 'long', day: 'numeric', weekday: 'short' }) {
  if (!value) return '日期未設定';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-TW', options).format(date);
}

function dateRange(trip) {
  if (!trip.startDate && !trip.endDate) return '尚未設定日期';
  if (trip.startDate && trip.endDate && trip.startDate !== trip.endDate) {
    return `${formatDate(trip.startDate, { month: 'short', day: 'numeric' })} – ${formatDate(trip.endDate, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }
  return formatDate(trip.startDate || trip.endDate, { year: 'numeric', month: 'long', day: 'numeric' });
}

function durationDays(trip) {
  if (!trip.startDate || !trip.endDate) return 0;
  const start = new Date(`${trip.startDate}T00:00:00Z`);
  const end = new Date(`${trip.endDate}T00:00:00Z`);
  const days = Math.round((end - start) / 86400000) + 1;
  return days > 0 && days <= 90 ? days : 0;
}

function renderPicker() {
  picker.innerHTML = state.trips.length
    ? state.trips.map((trip) => `<option value="${escapeHtml(trip.id)}" ${trip.id === state.activeTripId ? 'selected' : ''}>${escapeHtml(trip.name)}</option>`).join('')
    : '<option value="">尚無旅程</option>';
}

function render() {
  renderPicker();
  const trip = activeTrip();
  if (!trip) {
    app.innerHTML = `<section class="panel empty-state">
      <img src="./assets/travel-doodle.svg" alt="行李箱與地圖的插畫" />
      <p class="eyebrow">下一趟旅程，從這裡開始</p>
      <h2>一起把旅行準備好</h2>
      <p>建立旅程後，就能安排每日活動、整理全家的打包清單。所有資料都留在這個瀏覽器。</p>
      <button class="button button-primary" data-action="add-trip" type="button">＋ 建立第一趟旅程</button>
    </section>`;
    renderModal();
    return;
  }
  const checked = trip.packingItems.filter((item) => item.checked).length;
  const total = trip.packingItems.length;
  const dayCount = durationDays(trip);
  const travelers = trip.travelers.length;
  app.innerHTML = `
    <section class="hero-card" aria-label="旅程摘要">
      <div class="hero-copy">
        <p class="eyebrow">一起出發吧</p>
        <h1>${escapeHtml(trip.name)}</h1>
        <p class="subtitle">把大大小小的準備收進同一份計畫，旅行時就能留更多心思給彼此。</p>
        <div class="trip-meta">
          <span><span aria-hidden="true">⌖</span>${escapeHtml(trip.destination || '目的地待定')}</span>
          <span class="meta-dot" aria-hidden="true">·</span>
          <span><span aria-hidden="true">▦</span>${escapeHtml(dateRange(trip))}</span>
        </div>
      </div>
      <img class="hero-art" src="./assets/travel-doodle.svg" alt="" aria-hidden="true" />
    </section>
    <section class="summary-grid" aria-label="旅程統計">
      <div class="summary-card"><span class="summary-icon" aria-hidden="true">▦</span><div><strong>${dayCount || '—'}</strong><small>旅行天數</small></div></div>
      <div class="summary-card"><span class="summary-icon" aria-hidden="true">♡</span><div><strong>${travelers || '—'}</strong><small>同行旅伴</small></div></div>
      <div class="summary-card"><span class="summary-icon" aria-hidden="true">✓</span><div><strong>${checked} / ${total}</strong><small>已完成打包</small></div></div>
    </section>
    <section class="panel">
      <div class="tabs" role="tablist" aria-label="旅程工具">
        <button class="tab-button" role="tab" aria-selected="${state.tab === 'itinerary'}" data-tab="itinerary" type="button">每日行程</button>
        <button class="tab-button" role="tab" aria-selected="${state.tab === 'packing'}" data-tab="packing" type="button">行李清單${total ? ` (${total})` : ''}</button>
      </div>
      ${state.tab === 'itinerary' ? renderItinerary(trip) : renderPacking(trip)}
    </section>`;
  renderModal();
}

function dayKeys(trip) {
  const days = durationDays(trip);
  if (!days) return [...new Set(trip.itinerary.map((item) => item.date).filter(Boolean))].sort();
  const result = [];
  const start = new Date(`${trip.startDate}T12:00:00`);
  for (let i = 0; i < days; i += 1) {
    const day = new Date(start);
    day.setDate(day.getDate() + i);
    result.push(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
  }
  for (const item of trip.itinerary) if (item.date && !result.includes(item.date)) result.push(item.date);
  return result.sort();
}

function renderItinerary(trip) {
  const days = dayKeys(trip);
  const activityCount = trip.itinerary.length;
  const dayMarkup = days.length ? days.map((day, index) => {
    const events = trip.itinerary.filter((item) => item.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    return `<section class="itinerary-day" aria-label="${escapeHtml(formatDate(day))}">
      <div class="day-label"><strong>第 ${index + 1} 天</strong><small>${escapeHtml(formatDate(day))}</small></div>
      <div class="day-events">${events.length ? events.map((event) => `<article class="event-card">
        <div class="event-time">${escapeHtml(event.time || '時間未定')}</div>
        <div><h3>${escapeHtml(event.title)}</h3>${event.place ? `<div class="event-place">⌖ ${escapeHtml(event.place)}</div>` : ''}${event.note ? `<p class="event-note">${escapeHtml(event.note)}</p>` : ''}</div>
        <div class="event-controls"><button class="icon-button" data-action="edit-event" data-id="${escapeHtml(event.id)}" type="button" aria-label="編輯活動：${escapeHtml(event.title)}" title="編輯活動">✎</button><button class="icon-button" data-action="delete-event" data-id="${escapeHtml(event.id)}" type="button" aria-label="刪除活動：${escapeHtml(event.title)}" title="刪除活動">×</button></div>
      </article>`).join('') : `<div class="day-empty">這一天還沒有安排，慢慢加上想做的事吧。</div>`}</div>
    </section>`;
  }).join('') : `<div class="empty-inline">先新增一個活動，旅行節奏就會慢慢清晰。</div>`;
  return `<div class="section-heading">
    <div><h2>每日行程</h2><p>${activityCount ? `目前安排了 ${activityCount} 個活動，可隨時調整。` : '把想去的地方與時間放進來，不用一次排滿。'}</p></div>
    <div class="section-actions"><button class="button button-primary button-small" data-action="add-event" type="button">＋ 新增活動</button><button class="button button-quiet button-small" data-action="edit-trip" type="button">編輯旅程</button></div>
  </div>
  ${dayMarkup}`;
}

function renderPacking(trip) {
  const items = trip.packingItems;
  const checked = items.filter((item) => item.checked).length;
  const categories = ['全部', ...PACKING_CATEGORIES];
  const people = ['全部', '全家', ...trip.travelers];
  const visible = items.filter((item) => (state.categoryFilter === '全部' || item.category === state.categoryFilter)
    && (state.personFilter === '全部' || item.assignee === state.personFilter || item.assignee === '全家'));
  const groups = PACKING_CATEGORIES.map((category) => {
    const group = visible.filter((item) => item.category === category);
    if (!group.length) return '';
    return `<section class="packing-group"><h3><span aria-hidden="true">${CATEGORY_ICONS[category]}</span>${category}<span class="sr-only">清單</span></h3><div class="packing-list">${group.map((item) => `<div class="packing-item ${item.checked ? 'is-checked' : ''}">
      <input type="checkbox" data-action="toggle-item" data-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} aria-label="${item.checked ? '取消完成' : '標記完成'}：${escapeHtml(item.name)}" />
      <div><div class="item-name">${escapeHtml(item.name)}</div>${item.quantity ? `<div class="item-detail">${escapeHtml(item.quantity)}</div>` : ''}</div>
      <span class="item-assignee">${escapeHtml(item.assignee || '全家')}</span>
      <button class="icon-button item-remove" data-action="delete-item" data-id="${escapeHtml(item.id)}" type="button" aria-label="刪除${escapeHtml(item.name)}" title="刪除項目">×</button>
    </div>`).join('')}</div></section>`;
  }).join('');
  return `<div class="section-heading with-progress">
    <div><h2>行李清單</h2><p>逐項打勾，出發前一起確認。</p></div>
    <div class="packing-progress" aria-label="已完成 ${checked} 項，共 ${items.length} 項">
      <div class="progress-copy"><strong>${checked} / ${items.length}</strong><br />已完成</div>
      <div class="progress-track"><div class="progress-fill" style="width:${items.length ? Math.round(checked / items.length * 100) : 0}%"></div></div>
    </div>
  </div>
  <div class="section-actions" style="margin:-5px 0 16px"><button class="button button-primary button-small" data-action="add-item" type="button">＋ 新增物品</button><button class="button button-quiet button-small" data-action="add-suggestions" type="button">加入基本清單</button><button class="button button-quiet button-small" data-action="edit-trip" type="button">管理旅伴</button></div>
  <div class="filter-row" aria-label="依類別篩選">${categories.map((category) => `<button class="filter-chip" data-filter-category="${escapeHtml(category)}" aria-pressed="${state.categoryFilter === category}" type="button">${category === '全部' ? '所有類別' : category}</button>`).join('')}</div>
  ${people.length > 2 ? `<div class="filter-row" aria-label="依旅伴篩選">${people.map((person) => `<button class="filter-chip" data-filter-person="${escapeHtml(person)}" aria-pressed="${state.personFilter === person}" type="button">${person === '全部' ? '所有旅伴' : person}</button>`).join('')}</div>` : ''}
  ${groups || `<div class="empty-inline">${items.length ? '這個篩選條件下沒有項目。' : '清單還是空的。可以加入基本清單，再依家人需要調整。'}</div>`}`;
}

function travelerOptions(trip, selected = '全家') {
  return ['全家', ...trip.travelers].map((person) => `<option value="${escapeHtml(person)}" ${person === selected ? 'selected' : ''}>${escapeHtml(person)}</option>`).join('');
}

function renderModal() {
  if (!state.modal) { modalRoot.innerHTML = ''; return; }
  const trip = activeTrip();
  const editingEvent = state.editingEventId ? trip?.itinerary.find((item) => item.id === state.editingEventId) : null;
  let content = '';
  if (state.modal === 'trip') {
    content = `<div class="modal-header"><div><h2>新增旅程</h2><p>先填上目的地與日期，之後都可以再修改。</p></div><button class="modal-close" data-action="close-modal" type="button" aria-label="關閉">×</button></div>
      <form data-form="trip"><div class="form-grid">
        <div class="form-field full"><label for="trip-name">旅程名稱 *</label><input id="trip-name" name="name" maxlength="100" required placeholder="例如：春假親子旅行" /></div>
        <div class="form-field full"><label for="trip-destination">目的地</label><input id="trip-destination" name="destination" maxlength="100" placeholder="例如：京都" /></div>
        <div class="form-field"><label for="trip-start">出發日期</label><input id="trip-start" name="startDate" type="date" /></div>
        <div class="form-field"><label for="trip-end">回程日期</label><input id="trip-end" name="endDate" type="date" /></div>
        <div class="form-field full"><label for="trip-travelers">同行旅伴</label><input id="trip-travelers" name="travelers" maxlength="200" placeholder="以逗號分隔輸入旅伴" /><span class="field-hint">可之後為每位旅伴分配要帶的物品。</span></div>
      </div><div class="modal-actions"><button class="button button-quiet" data-action="close-modal" type="button">取消</button><button class="button button-primary" type="submit">建立旅程</button></div></form>`;
  } else if (state.modal === 'event' && trip) {
    content = `<div class="modal-header"><div><h2>${editingEvent ? '編輯活動' : '新增活動'}</h2><p>一天安排幾個重點就好，留些彈性給旅途。</p></div><button class="modal-close" data-action="close-modal" type="button" aria-label="關閉">×</button></div>
      <form data-form="event"><div class="form-grid">
        <div class="form-field full"><label for="event-title">活動名稱 *</label><input id="event-title" name="title" required maxlength="140" value="${escapeHtml(editingEvent?.title)}" placeholder="例如：逛市場、搭乘列車" /></div>
        <div class="form-field"><label for="event-date">日期 *</label><input id="event-date" name="date" type="date" value="${escapeHtml(editingEvent?.date || trip.startDate)}" required /></div>
        <div class="form-field"><label for="event-time">時間</label><input id="event-time" name="time" type="time" value="${escapeHtml(editingEvent?.time)}" /></div>
        <div class="form-field full"><label for="event-place">地點</label><input id="event-place" name="place" maxlength="180" value="${escapeHtml(editingEvent?.place)}" placeholder="地址、站名或備註" /></div>
        <div class="form-field full"><label for="event-note">備註</label><textarea id="event-note" name="note" maxlength="1200" placeholder="預約資訊、交通提醒或想記住的事">${escapeHtml(editingEvent?.note)}</textarea></div>
      </div><div class="modal-actions"><button class="button button-quiet" data-action="close-modal" type="button">取消</button><button class="button button-primary" type="submit">${editingEvent ? '儲存變更' : '加入行程'}</button></div></form>`;
  } else if (state.modal === 'item' && trip) {
    content = `<div class="modal-header"><div><h2>新增打包物品</h2><p>可以分配給某位旅伴，或標記為全家共用。</p></div><button class="modal-close" data-action="close-modal" type="button" aria-label="關閉">×</button></div>
      <form data-form="item"><div class="form-grid">
        <div class="form-field full"><label for="item-name">物品名稱 *</label><input id="item-name" name="name" required maxlength="140" placeholder="例如：孩子的備用眼鏡" /></div>
        <div class="form-field"><label for="item-category">類別</label><select id="item-category" name="category">${PACKING_CATEGORIES.map((category) => `<option value="${escapeHtml(category)}">${category}</option>`).join('')}</select></div>
        <div class="form-field"><label for="item-assignee">負責旅伴</label><select id="item-assignee" name="assignee">${travelerOptions(trip)}</select></div>
        <div class="form-field full"><label for="item-quantity">數量／備註</label><input id="item-quantity" name="quantity" maxlength="60" placeholder="例如：每人 1 個" /></div>
      </div><div class="modal-actions"><button class="button button-quiet" data-action="close-modal" type="button">取消</button><button class="button button-primary" type="submit">加入清單</button></div></form>`;
  } else if (state.modal === 'edit-trip' && trip) {
    content = `<div class="modal-header"><div><h2>編輯旅程</h2><p>更新旅程名稱、日期與同行旅伴。</p></div><button class="modal-close" data-action="close-modal" type="button" aria-label="關閉">×</button></div>
      <form data-form="edit-trip"><div class="form-grid">
        <div class="form-field full"><label for="edit-name">旅程名稱 *</label><input id="edit-name" name="name" value="${escapeHtml(trip.name)}" maxlength="100" required /></div>
        <div class="form-field full"><label for="edit-destination">目的地</label><input id="edit-destination" name="destination" value="${escapeHtml(trip.destination)}" maxlength="100" /></div>
        <div class="form-field"><label for="edit-start">出發日期</label><input id="edit-start" name="startDate" type="date" value="${escapeHtml(trip.startDate)}" /></div>
        <div class="form-field"><label for="edit-end">回程日期</label><input id="edit-end" name="endDate" type="date" value="${escapeHtml(trip.endDate)}" /></div>
        <div class="form-field full"><label for="edit-travelers">同行旅伴</label><input id="edit-travelers" name="travelers" value="${escapeHtml(trip.travelers.join('、'))}" maxlength="200" /><span class="field-hint">以逗號或頓號分隔。移除旅伴不會刪除現有清單項目。</span></div>
      </div><div class="modal-actions"><button class="button button-danger button-small" data-action="ask-delete-trip" type="button">刪除此旅程</button><span style="flex:1"></span><button class="button button-quiet" data-action="close-modal" type="button">取消</button><button class="button button-primary" type="submit">儲存變更</button></div></form>`;
  } else if (state.modal === 'confirm-delete' && trip) {
    content = `<div class="modal-header"><div><h2>刪除這趟旅程？</h2><p>這項操作會一併刪除行程與打包清單。</p></div><button class="modal-close" data-action="close-modal" type="button" aria-label="關閉">×</button></div>
      <p class="confirm-copy">確定要刪除「${escapeHtml(trip.name)}」嗎？此操作無法復原，建議先匯出備份。</p>
      <div class="modal-actions"><button class="button button-quiet" data-action="close-modal" type="button">保留旅程</button><button class="button button-danger" data-action="delete-trip" type="button">刪除旅程</button></div>`;
  }
  modalRoot.innerHTML = content ? `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-label="${state.modal === 'trip' ? '新增旅程' : '編輯旅程'}">${content}</section></div>` : '';
  modalRoot.querySelector('input:not([type="date"]), textarea')?.focus({ preventScroll: true });
}

function toast(message) {
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = message;
  document.querySelector('#toast-root').append(element);
  window.setTimeout(() => element.remove(), 2800);
}

function closeModal() { state.modal = null; state.editingEventId = null; render(); }

function onClick(event) {
  const tab = event.target.closest('[data-tab]');
  if (tab) {
    state.tab = tab.dataset.tab;
    render();
    return;
  }
  const category = event.target.closest('[data-filter-category]');
  if (category) { state.categoryFilter = category.dataset.filterCategory; render(); return; }
  const person = event.target.closest('[data-filter-person]');
  if (person) { state.personFilter = person.dataset.filterPerson; render(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const trip = activeTrip();
  switch (button.dataset.action) {
    case 'add-trip': state.modal = 'trip'; renderModal(); break;
    case 'add-event': state.editingEventId = null; state.modal = 'event'; renderModal(); break;
    case 'edit-event': state.editingEventId = button.dataset.id; state.modal = 'event'; renderModal(); break;
    case 'add-item': state.modal = 'item'; renderModal(); break;
    case 'edit-trip': state.modal = 'edit-trip'; renderModal(); break;
    case 'close-modal': closeModal(); break;
    case 'backdrop-close': if (event.target === button) closeModal(); break;
    case 'ask-delete-trip': state.modal = 'confirm-delete'; renderModal(); break;
    case 'delete-event':
      if (trip) { trip.itinerary = trip.itinerary.filter((item) => item.id !== button.dataset.id); persist(); render(); toast('已移除活動'); }
      break;
    case 'delete-item':
      if (trip) { trip.packingItems = trip.packingItems.filter((item) => item.id !== button.dataset.id); persist(); render(); toast('已移除物品'); }
      break;
    case 'delete-trip':
      state.trips = state.trips.filter((item) => item.id !== trip?.id);
      state.activeTripId = state.trips[0]?.id ?? null;
      state.modal = null; persist(); render(); toast('旅程已刪除');
      break;
    case 'add-suggestions':
      if (trip) {
        const suggestions = getStarterPackingItems().filter((suggestion) => !trip.packingItems.some((item) => item.name === suggestion.name));
        trip.packingItems.push(...suggestions); persist(); render(); toast(suggestions.length ? `已加入 ${suggestions.length} 項基本用品` : '基本清單已經都在清單裡了');
      }
      break;
    case 'export': exportTrips(); break;
    case 'import': importFile.click(); break;
  }
}

function onChange(event) {
  if (event.target === picker) {
    state.activeTripId = picker.value || null;
    state.categoryFilter = '全部'; state.personFilter = '全部'; render(); return;
  }
  if (event.target.matches('[data-action="toggle-item"]')) {
    const item = activeTrip()?.packingItems.find((entry) => entry.id === event.target.dataset.id);
    if (item) { item.checked = event.target.checked; persist(); render(); }
  }
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function onSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const values = formValues(form);
  const trip = activeTrip();
  if (form.dataset.form === 'trip') {
    const next = createTrip({ ...values, travelers: values.travelers });
    state.trips.push(next); state.activeTripId = next.id; state.tab = 'itinerary';
    state.categoryFilter = '全部'; state.personFilter = '全部'; state.modal = null; persist(); render(); toast('新旅程已建立');
  } else if (form.dataset.form === 'event' && trip) {
    const valuesToSave = { date: values.date, time: values.time, title: values.title.trim(), place: values.place.trim(), note: values.note.trim() };
    const existingEvent = trip.itinerary.find((item) => item.id === state.editingEventId);
    if (existingEvent) Object.assign(existingEvent, valuesToSave);
    else trip.itinerary.push({ id: createId(), ...valuesToSave });
    state.editingEventId = null; state.modal = null; persist(); render(); toast(existingEvent ? '活動已更新' : '活動已加入行程');
  } else if (form.dataset.form === 'item' && trip) {
    trip.packingItems.push({ id: createId(), name: values.name.trim(), category: values.category, quantity: values.quantity.trim(), assignee: values.assignee, checked: false });
    state.modal = null; state.tab = 'packing'; persist(); render(); toast('物品已加入清單');
  } else if (form.dataset.form === 'edit-trip' && trip) {
    trip.name = values.name.trim() || trip.name;
    trip.destination = values.destination.trim();
    trip.startDate = values.startDate; trip.endDate = values.endDate;
    trip.travelers = values.travelers.split(/[，,、\n]/).map((person) => person.trim()).filter(Boolean);
    state.modal = null; persist(); render(); toast('旅程資料已更新');
  }
}

function exportTrips() {
  if (!state.trips.length) { toast('目前沒有可匯出的旅程'); return; }
  const blob = new Blob([JSON.stringify({ format: 'taban-backup', version: 1, exportedAt: new Date().toISOString(), trips: state.trips }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `taban-trips-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  toast('備份檔已下載');
}

async function importTrips(file) {
  try {
    const imported = parseTripsJson(await file.text()).map((trip) => ({ ...trip, id: createId(), name: `${trip.name}（匯入）` }));
    state.trips.push(...imported);
    state.activeTripId = imported[0].id;
    state.tab = 'itinerary'; state.categoryFilter = '全部'; state.personFilter = '全部';
    persist(); render(); toast(`已匯入 ${imported.length} 趟旅程`);
  } catch (error) {
    toast(error instanceof Error ? error.message : '匯入失敗，請確認備份檔。');
  } finally {
    importFile.value = '';
  }
}

document.addEventListener('click', onClick);
document.addEventListener('change', onChange);
document.addEventListener('submit', onSubmit);
importFile.addEventListener('change', () => { if (importFile.files?.[0]) importTrips(importFile.files[0]); });

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.modal) closeModal();
});

render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
