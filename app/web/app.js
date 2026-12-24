/* TNet Baby Proof — renderer. Plain JS, no framework. */
'use strict';
const S = { data: null, catalog: null, plans: {}, vendor: false, view: 'house', roomId: null, photoIdx: 0, stageMode: null, baPos: 50, showMarks: true, busy: {}, invTab: 'all', invSearch: '', vendorTab: 'customers', stripeKeySaved: false, platform: 'win32' };

const ROOM_TYPES = [
  ['kitchen', 'Kitchen', '🍳'], ['nursery', 'Nursery', '🍼'], ['living', 'Living room', '🛋️'], ['bathroom', 'Bathroom', '🛁'],
  ['bedroom', 'Bedroom', '🛏️'], ['stairs', 'Stairs', '🪜'], ['hallway', 'Hallway', '🚪'], ['dining', 'Dining room', '🍽️'],
  ['laundry', 'Laundry', '🧺'], ['office', 'Office', '💻'], ['garage', 'Garage', '🚗'], ['outdoor', 'Patio / outdoor', '🌳'], ['other', 'Other', '🏠'],
];
const typeInfo = t => ROOM_TYPES.find(r => r[0] === t) || ROOM_TYPES[ROOM_TYPES.length - 1];

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// AI text can carry **bold** and [label](https://link). Show them as bold and safe links; everything else stays plain text.
function richText(t) {
  let h = esc(String(t || '').trim());
  h = h.replace(/\[([^\]]{1,120})\]\((https:\/\/[^\s)]{1,400})\)/g, (m, label, url) => `<a href="#" data-link="${url}">${label}</a>`);
  h = h.replace(/(^|[\s(])(https:\/\/[^\s<)]{4,400})/g, (m, pre, url) => `${pre}<a href="#" data-link="${url}">${url.replace(/^https:\/\/(www\.)?/, '').split('/')[0]}</a>`);
  h = h.replace(/\*\*([^*]{1,200})\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*\n]{1,200})\*(?=\s|$|[.,!?])/g, '$1<i>$2</i>');
  h = h.replace(/^\s*[-•]\s+/gm, '• ').replace(/\n/g, '<br>');
  return h;
}
const money = n => '$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = p => p + '_' + Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4);
const EFFORT_LABELS = [['max', 'Max (most careful, default)'], ['xhigh', 'Extra high'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low (fastest)']];
const effortLabel = k => ({ max: 'Max', xhigh: 'Extra high', high: 'High', medium: 'Medium', low: 'Low' }[k] || 'Max');
const photoUrl = file => 'bp-photo://p/' + encodeURIComponent(file);
async function call(name, ...args) { return window.bp.call(name, ...args); }

function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast hidden', err ? 7000 : 3500);
}

async function save() {
  try { await call('data:save', S.data); } catch (e) { toast(e.message, true); }
}

// ---------- Alo ----------
const ALO = {
  hello: ['Hi! I\'m Alo. Let\'s make this house tiny-human proof.', 'Babies are tiny ninjas. Let\'s out-ninja them.'],
  addRoom: ['Snap a few photos from different corners. I see more that way.', 'Pro tip: get low. A baby sees the world from knee height.'],
  scanning: ['Hmm, crawling around in your photos like a baby would...', 'Looking for every outlet a tiny finger could find...', 'Checking for things that tip, pinch and poke...'],
  scanned: ['Done! Red dots show where each fix goes.', 'Found them. Babies: 0, You: 1.'],
  empty: ['Nothing here yet. Add a room and I\'ll get to work.'],
  report: ['Here\'s everything for the whole house. One click puts it in your Amazon cart.'],
  install: ['Tick each item as you install it. I\'ll do a little dance when a room is done.'],
  roomDone: ['Room done! *does the diaper dance*', 'Another room baby-proofed. You\'re on fire (safely, behind a fire gate).'],
  vendor: ['Vendor mode on. Let\'s make some money, boss.'],
  poke: ['Hey! I\'m working here.', '*burp* Sorry. Baby food.', 'Need a nap? Me too.', 'I tried the outlet plugs on myself. Very secure.', 'Fun fact: toddlers can open more than you think. That\'s why I\'m here.'],
};
function alo(kind, mode) {
  const lines = ALO[kind] || [kind];
  const b = $('#aloBubble'); b.textContent = lines[Math.floor(Math.random() * lines.length)];
  b.className = 'alo-bubble show';
  const a = $('#alo'); a.classList.remove('dance', 'busy'); if (mode) a.classList.add(mode);
  clearTimeout(alo.t); if (mode !== 'busy') alo.t = setTimeout(() => { b.className = 'alo-bubble'; a.classList.remove('dance'); }, 6500);
}

// ---------- data access ----------
function prodById(id) { return S.catalog.products.find(p => p.id === id); }
function kindOf(p) { return (p && S.catalog.kinds[p.kind]) || { label: p ? p.kind : '', icon: '📦', guide: [] }; }
function guideFor(p) { return (p && p.guide && p.guide.length) ? p.guide : kindOf(p).guide || []; }
function packsFor(p, units) { return Math.max(1, Math.ceil((Number(units) || 0) / Math.max(1, p.packCovers || 1))); }
function houses() { return S.data.houses.filter(h => S.vendor ? true : !h.customerId); }
function currentHouse() {
  let h = S.data.houses.find(x => x.id === S.data.currentHouseId);
  if (!h || (!S.vendor && h.customerId)) h = houses()[0];
  if (h) S.data.currentHouseId = h.id;
  return h;
}
function room() { const h = currentHouse(); return h && h.rooms.find(r => r.id === S.roomId); }
function markupFactor() { return S.vendor ? 1 + (Number(S.data.settings.markup) || 0) / 100 : 1; }

function roomLines(r) {
  // Combine items by product: units add up, packs computed from the total.
  const map = new Map();
  for (const it of r.items || []) {
    const p = prodById(it.productId); if (!p) continue;
    const cur = map.get(p.id) || { product: p, units: 0, notes: [], installed: true, items: [] };
    cur.units += Number(it.units) || 0; if (it.note) cur.notes.push(it.note);
    cur.installed = cur.installed && !!it.installed; cur.items.push(it);
    map.set(p.id, cur);
  }
  return [...map.values()].map(l => ({ ...l, packs: packsFor(l.product, l.units), cost: packsFor(l.product, l.units) * (Number(l.product.price) || 0) }));
}
function roomCost(r) { return roomLines(r).reduce((s, l) => s + l.cost, 0); }
function houseLines(h) {
  const map = new Map();
  for (const r of h.rooms) for (const l of roomLines(r)) {
    const cur = map.get(l.product.id) || { product: l.product, units: 0, rooms: [] };
    cur.units += l.units; cur.rooms.push(`${r.name} (${l.units})`); map.set(l.product.id, cur);
  }
  return [...map.values()].map(l => ({ ...l, packs: packsFor(l.product, l.units), cost: packsFor(l.product, l.units) * (Number(l.product.price) || 0) }))
    .sort((a, b) => (a.product.kind > b.product.kind ? 1 : -1));
}
function priceDate() {
  const ds = S.catalog.products.map(p => p.priceUpdated).filter(Boolean).sort();
  return ds.length ? ds[ds.length - 1] : S.catalog.updated;
}


// Simple line icons (drawn for Baby Proof), so the sidebar looks clean on every computer.
const svg = d => `<svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  house: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  report: svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>'),
  install: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
  inventory: svg('<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  people: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.4.2 4 1.8 4.5 4.3"/>'),
  doc: svg('<path d="M6 3h9l3 3v15H6z"/><path d="M9 9h6M9 13h6M9 17h4"/>'),
  card: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
};

// ---------- layout ----------
function renderTop() {
  const plan = S.plans[S.data.settings.plan] || {};
  const pill = $('#planPill');
  pill.innerHTML = `<span class="dot"></span>${esc(plan.label || 'No AI plan')}${plan.found ? '' : ' · set up'}`;
  pill.className = 'pill' + (plan.found ? '' : ' warn');
  pill.onclick = () => go('settings');
  const vb = $('#vendorBtn');
  vb.textContent = S.vendor ? 'VENDOR ✓' : 'VENDOR LOGIN';
  vb.className = 'btn vendor-btn' + (S.vendor ? ' on' : '');
  vb.onclick = () => S.vendor ? go('vendor') : vendorLogin();
  const hs = $('#houseSwitch');
  if (S.vendor && S.data.houses.length) {
    hs.innerHTML = `<select id="houseSel">${S.data.houses.map(h => {
      const c = S.data.customers.find(x => x.id === h.customerId);
      return `<option value="${h.id}" ${h.id === S.data.currentHouseId ? 'selected' : ''}>${esc(h.name)}${c ? ' · ' + esc(c.name) : ' · my house'}</option>`;
    }).join('')}</select>`;
    $('#houseSel').onchange = e => { S.data.currentHouseId = e.target.value; S.roomId = null; save(); go('house'); };
  } else hs.innerHTML = '';
}

function renderNav() {
  const h = currentHouse();
  const items = [
    ['house', ICON.house, 'My house', h ? h.rooms.length : 0],
    ['report', ICON.report, 'House report'],
    ['install', ICON.install, 'Installation'],
    ['inventory', ICON.inventory, 'Inventory', S.catalog.products.length],
    ['settings', ICON.settings, 'Settings'],
  ];
  let html = items.map(([v, i, l, c]) => `<button class="${S.view === v || (v === 'house' && S.view === 'room') ? 'active' : ''}" data-go="${v}">${i} ${l}${c != null ? `<span class="count">${c}</span>` : ''}</button>`).join('');
  html += `<h4>PRO</h4>`;
  html += S.vendor
    ? [['vendor', ICON.people, 'Customers'], ['proposal', ICON.doc, 'Proposal'], ['vsettings', ICON.card, 'Pricing & Stripe']].map(([v, i, l]) => `<button class="${S.view === v ? 'active' : ''}" data-go="${v}">${i} ${l}</button>`).join('')
    : `<button data-go="vendorlock">${ICON.lock} PRO for vendors</button>`;
  html += `<div class="foot">Free tool by <span class="tf">Transform<b style="color:var(--red)">ai</b>ton</span>.<br><a href="#" data-link="https://transformaiton.net/tools/tnet-baby-proof">Help</a> · <a href="#" data-link="https://transformaiton.net">More free tools</a></div>`;
  $('#nav').innerHTML = html;
}

function go(view, extra) {
  S.view = view; Object.assign(S, extra || {});
  render();
}

function render() {
  renderTop(); renderNav();
  const v = $('#view');
  const views = { house: viewHouse, room: viewRoom, report: viewReport, install: viewInstall, inventory: viewInventory, settings: viewSettings, vendor: viewVendor, proposal: viewProposal, vsettings: viewVendorSettings, vendorlock: viewVendorLock };
  if (!S.vendor && ['vendor', 'proposal', 'vsettings'].includes(S.view)) S.view = 'vendorlock';
  v.innerHTML = (views[S.view] || viewHouse)();
  afterRender();
}

// ---------- views ----------
function viewHouse() {
  const h = currentHouse();
  if (!h) return `<div class="empty"><div class="big">🏠</div><h2>No house yet</h2><button class="btn primary big" data-act="newHouse">Start my house</button></div>`;
  const scanned = h.rooms.filter(r => r.scan).length;
  const pct = h.rooms.length ? Math.round(scanned / h.rooms.length * 100) : 0;
  const cust = S.data.customers.find(c => c.id === h.customerId);
  return `
  <div class="row"><div><h1>${esc(h.name)}</h1><p class="sub">${cust ? 'Customer: ' + esc(cust.name) + ' · ' : ''}${h.rooms.length} room${h.rooms.length === 1 ? '' : 's'}, ${scanned} scanned · Amazon total ${money(houseLines(h).reduce((s, l) => s + l.cost, 0))} for the whole house</p></div>
  <div class="spacer"></div><button class="btn" data-act="renameHouse">Rename</button><button class="btn primary" data-go="report">See house report</button></div>
  <div class="progress" style="max-width:480px"><div style="width:${pct}%"></div></div>
  <h2>Rooms</h2>
  <div class="grid">
    ${h.rooms.map(r => {
      const t = typeInfo(r.type); const lines = roomLines(r);
      const bg = r.photos[0] ? `style="background-image:url('${photoUrl(r.photos[0].file)}')"` : '';
      return `<div class="card room-card" data-room="${r.id}"><div class="thumb" ${bg}>${r.photos[0] ? '' : t[2]}</div>
      <div class="body"><div class="row"><b>${esc(r.name)}</b><div class="spacer"></div>${r.scan ? '<span class="badge green">Scanned</span>' : r.photos.length ? '<span class="badge amber">Ready to scan</span>' : '<span class="badge gray">Needs photos</span>'}</div>
      <div class="meta">${r.photos.length} photo${r.photos.length === 1 ? '' : 's'} · ${lines.length} product${lines.length === 1 ? '' : 's'} · ${money(roomCost(r))}</div></div></div>`;
    }).join('')}
    <div class="add-card" data-act="addRoom"><div style="font-size:34px">＋</div>Add a room</div>
  </div>`;
}

function stageMode(after) { return !after ? 'marked' : (S.stageMode || 'compare'); }
function stageHtml(r, photo, after) {
  const idx = r.photos.indexOf(photo);
  const mode = stageMode(after);
  const marks = (mode === 'marked' || S.showMarks !== false) ? `<div class="pinlayer">${pinsHtml(r, idx)}</div>` : '';
  const ratio = photo.w && photo.h ? `${photo.w} / ${photo.h}` : '4 / 3';
  const box = `aspect-ratio:${ratio};width:min(100%, calc(68vh * ${ratio}))`;
  if (mode === 'marked') return `<div class="stage" style="${box}"><img src="${photoUrl(photo.file)}" alt="" data-measure="${esc(photo.id)}">${marks}</div>`;
  if (mode === 'after') return `<div class="stage" style="${box}"><img src="${photoUrl(after.file)}" alt="">${marks}<span class="ba-tag r">After</span></div>`;
  const pos = S.baPos == null ? 50 : S.baPos;
  return `<div class="stage ba" id="ba" style="${box};--pos:${pos}%">
    <img src="${photoUrl(after.file)}" alt="After">
    <img class="ba-before" src="${photoUrl(photo.file)}" alt="Before" data-measure="${esc(photo.id)}">
    ${marks}
    <div class="ba-line"><div class="ba-knob"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 6l-5 6 5 6M15 6l5 6-5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>
    <span class="ba-tag l">Before</span><span class="ba-tag r">After</span>
  </div>`;
}

function pinsHtml(r, idx) {
  const hz = ((r.scan && r.scan.hazards) || []).map((h, i) => ({ ...h, n: i + 1 })).filter(h => h.photo === idx);
  return hz.map(h => { const p = prodById(h.productId); return `<div class="pin" style="left:${h.x * 100}%;top:${h.y * 100}%">${h.n}<div class="tip"><b>${esc(h.what)}</b><br>${p ? kindOf(p).icon + ' ' + esc(p.name) : ''} × ${h.units}<br><span class="small">${esc(h.why)}</span></div></div>`; }).join('');
}

function viewRoom() {
  const h = currentHouse(); const r = room();
  if (!r) return viewHouse();
  const photo = r.photos[S.photoIdx] || r.photos[0];
  const after = photo && r.makeovers && r.makeovers[photo.id];
  const plan = S.plans[S.data.settings.plan] || {};
  const lines = roomLines(r);
  const f = markupFactor();
  return `
  <div class="row"><button class="btn ghost" data-go="house">← All rooms</button></div>
  <div class="row" style="margin-top:6px"><h1>${typeInfo(r.type)[2]} ${esc(r.name)}</h1><div class="spacer"></div><button class="btn danger" data-act="deleteRoom">Delete room</button></div>
  <div class="two" style="margin-top:14px">
    <div class="field"><label>Room name</label><input id="roomName" value="${esc(r.name)}"></div>
    <div class="field"><label>Room type</label><select id="roomType">${ROOM_TYPES.map(t => `<option value="${t[0]}" ${t[0] === r.type ? 'selected' : ''}>${t[2]} ${t[1]}</option>`).join('')}</select></div>
  </div>
  <div class="field"><label>Description and notes</label><textarea id="roomNotes" placeholder="For example: baby is 9 months and crawling, the TV stand is not anchored, we keep cleaners under the sink.">${esc(r.notes || '')}</textarea></div>
  <h2>Photos <span class="small">(take a few from different corners; up to 12)</span></h2>
  <div class="photos">
    ${r.photos.map((p, i) => `<div class="photo-thumb ${p === photo ? 'sel' : ''}" style="background-image:url('${photoUrl(p.file)}')" data-photo="${i}"><span class="n">${i + 1}</span><button class="x" data-delphoto="${i}" title="Remove photo">✕</button></div>`).join('')}
    <div class="drop" id="drop" data-act="addPhotos">＋ Add photos<br>or drop here</div>
    <div class="drop phone" data-act="phonePhotos">📱 Phone photos<br><span class="small">scan a QR code</span></div>
  </div>
  <div class="row" style="margin-top:16px">
    <button class="btn primary big" data-act="scan" ${r.photos.length && !S.busy.scan ? '' : 'disabled'}>${S.busy.scan ? '<span class="spinner"></span> Scanning' + (S.data.settings.effort === 'max' || S.data.settings.effort === 'xhigh' ? ' carefully (a few minutes)...' : '...') : (r.scan ? '🔁 Scan again' : '🔍 Scan this room')}</button>
    <span class="small">${plan.found ? `Uses your ${esc(plan.label)} (${esc(plan.model)}) at ${esc(effortLabel(S.data.settings.effort))} effort. Photos go only to your AI plan.` : '⚠️ Set up your AI plan in Settings first.'}</span>
  </div>
  ${r.scan && r.scan.note ? `<p class="note">${esc(r.scan.note)}</p>` : ''}
  ${photo && r.scan ? `
  <h2>${after ? 'Before and after' : 'Where each fix goes'}</h2>
  <div class="row" style="margin-bottom:12px">
    <div class="segmented">
      <button class="${stageMode(after) === 'marked' ? 'on' : ''}" data-act="modeMarked">Marked</button>
      <button class="${stageMode(after) === 'compare' ? 'on' : ''}" data-act="modeCompare" ${after ? '' : 'disabled'}>Before / After</button>
      <button class="${stageMode(after) === 'after' ? 'on' : ''}" data-act="modeAfter" ${after ? '' : 'disabled'}>After</button>
    </div>
    ${after ? `<label class="switch"><input type="checkbox" id="showMarks" ${S.showMarks !== false ? 'checked' : ''}><span>Show marks</span></label>` : ''}
    <div class="spacer"></div>
    ${plan.canDraw ? `<button class="btn" data-act="makeover" ${S.busy.makeover ? 'disabled' : ''}>${S.busy.makeover ? '<span class="spinner dark"></span> Drawing the after picture (a few minutes)...' : (after ? 'Redraw after picture' : '✨ Draw the after picture')}</button>` : `<span class="small">A ChatGPT plan can also draw the room with every product installed. The marked photo works on every plan.</span>`}
  </div>
  ${stageHtml(r, photo, after)}
  ${after ? `<p class="note">${stageMode(after) === 'compare' ? 'Drag the handle to compare. ' : ''}The after picture is an AI illustration of the room with the products installed. It can move small things, so use the numbered marks for the exact spots.</p>` : ''}
  <p style="max-width:900px">${esc(r.scan.summary)}</p>
  ${r.scan.advice && r.scan.advice.length ? `<div class="advice"><b>Alo's extra advice</b><ul>${r.scan.advice.map(a => `<li>${richText(a)}</li>`).join('')}</ul></div>` : ''}` : ''}
  <div class="row" style="margin-top:26px"><h2 style="margin:0">Shopping list for this room</h2><div class="spacer"></div><button class="btn" data-act="addProduct">＋ Add product</button></div>
  ${lines.length ? itemsTable(r, 1) : `<div class="card empty">No products yet. Scan the room, or press + Add product.</div>`}
  ${lines.length && S.vendor ? `<p class="note vendor-note">Your customer's price for this room, with your ${esc(S.data.settings.markup)}% markup: <b>${money(roomCost(r) * f)}</b>. It shows in the Proposal.</p>` : ''}
  <div class="row" style="margin-top:18px"><button class="btn primary" data-act="nextRoom">＋ Add the next room</button><button class="btn" data-go="report">House report</button></div>`;
}

function itemsTable(r, f) {
  const items = r.items || [];
  const hz = (r.scan && r.scan.hazards) || [];
  const rows = items.map((it, i) => {
    const p = prodById(it.productId); if (!p) return '';
    const k = kindOf(p);
    const nums = hz.map((h, n) => (h.productId === it.productId ? n + 1 : null)).filter(Boolean);
    return `<tr><td><span class="kicon">${k.icon}</span></td>
      <td><div class="pname"><a href="#" data-asin="${esc(p.asin)}">${esc(p.name)}</a></div><div class="small">${esc(k.label)}${it.source === 'manual' ? ' · added by you' : ''}${nums.length && it.source !== 'manual' ? ' · marks ' + nums.join(', ') : ''}</div>
      ${it.note ? `<div class="small">📝 ${esc(it.note)}</div>` : ''}
      <details><summary class="small">Install guide</summary><ol class="guide">${guideFor(p).map(s => `<li>${esc(s)}</li>`).join('')}</ol></details></td>
      <td class="num"><input class="qty" type="number" min="1" value="${it.units}" data-units="${i}"><div class="small">spots</div></td>
      <td class="num">${packsFor(p, it.units)}<div class="small">${p.packCovers > 1 ? 'pack of ' + p.packCovers : 'to buy'}</div></td>
      <td class="num">${money(p.price * f)}</td>
      <td class="num"><b>${money(packsFor(p, it.units) * p.price * f)}</b></td>
      <td><button class="btn ghost" data-delitem="${i}" title="Remove">✕</button></td></tr>`;
  }).join('');
  const total = items.reduce((s, it) => { const p = prodById(it.productId); return s + (p ? packsFor(p, it.units) * p.price : 0); }, 0);
  return `<table><thead><tr><th></th><th>Product</th><th class="num">Needed</th><th class="num">Buy</th><th class="num">Price</th><th class="num">Total</th><th></th></tr></thead>
  <tbody>${rows}<tr class="total"><td></td><td>Room total</td><td></td><td></td><td></td><td class="num">${money(total * f)}</td><td></td></tr></tbody></table>
  <p class="note">Amazon prices as of ${esc(priceDate())}. Product prices and availability are subject to change. Check each product for recalls at <a href="#" data-link="https://www.cpsc.gov/Recalls">cpsc.gov</a> before you install it.</p>`;
}

function viewReport() {
  const h = currentHouse(); if (!h) return viewHouse();
  const lines = houseLines(h); const f = 1; const fv = markupFactor();
  const total = lines.reduce((s, l) => s + l.cost, 0);
  const units = lines.reduce((s, l) => s + l.packs, 0);
  if (!lines.length) return `<h1>House report</h1><div class="card empty"><div class="big">🧾</div>No products yet. Scan your rooms first.</div>`;
  return `
  <div class="row"><div><h1>House report</h1><p class="sub">${esc(h.name)} · everything to buy for the whole house</p></div><div class="spacer"></div>
  <button class="btn" data-act="reportPdf">Save PDF</button><button class="btn amazon big" data-act="cart">🛒 Add all to Amazon cart</button></div>
  <div class="kpis"><div class="kpi"><div class="v">${h.rooms.length}</div><div class="l">rooms</div></div><div class="kpi"><div class="v">${lines.length}</div><div class="l">different products</div></div><div class="kpi"><div class="v">${units}</div><div class="l">items to buy</div></div><div class="kpi"><div class="v">${money(total * f)}</div><div class="l">house total</div></div></div>
  <h2>Cost per room</h2>
  <table><thead><tr><th>Room</th><th class="num">Products</th><th class="num">Cost</th></tr></thead><tbody>
  ${h.rooms.map(r => `<tr><td>${typeInfo(r.type)[2]} ${esc(r.name)}</td><td class="num">${roomLines(r).length}</td><td class="num">${money(roomCost(r) * f)}</td></tr>`).join('')}
  ${(() => { const sum = h.rooms.reduce((a, r) => a + roomCost(r), 0); const save = sum - total; return save > 0.005 ? `<tr><td>Packs shared between rooms</td><td></td><td class="num save">−${money(save * f)}</td></tr>` : ''; })()}
  <tr class="total"><td>Whole house</td><td></td><td class="num">${money(total * f)}</td></tr></tbody></table>
  <p class="note">Each room's cost counts full packs. For the whole house, one pack covers spots in more than one room, so you buy less.</p>
  <h2>Everything to buy</h2>
  <table><thead><tr><th>Product</th><th>Where</th><th class="num">Spots</th><th class="num">Buy</th><th class="num">Price</th><th class="num">Total</th></tr></thead><tbody>
  ${lines.map(l => `<tr><td><span class="kicon">${kindOf(l.product).icon}</span><a href="#" data-asin="${esc(l.product.asin)}" class="pname">${esc(l.product.name)}</a></td><td class="small">${esc(l.rooms.join(', '))}</td><td class="num">${l.units}</td><td class="num">${l.packs}</td><td class="num">${money(l.product.price * f)}</td><td class="num"><b>${money(l.cost * f)}</b></td></tr>`).join('')}
  <tr class="total"><td>Total</td><td></td><td></td><td class="num">${units}</td><td></td><td class="num">${money(total * f)}</td></tr></tbody></table>
  <p class="note">Amazon prices as of ${esc(priceDate())}. Product prices and availability are subject to change; Amazon shows today's price in your cart. The cart button opens Amazon in your browser, where you sign in and check out yourself.</p>
  ${S.vendor ? `<p class="note vendor-note">Your customer's price for the whole house, with your ${esc(S.data.settings.markup)}% markup${Number(S.data.settings.consultFee) ? ' and consultation fee' : ''}: <b>${money(total * fv + (Number(S.data.settings.consultFee) || 0))}</b>. It shows in the Proposal.</p>` : ''}
  ${beforeAfterGallery(h)}
  <div class="row" style="margin-top:16px"><button class="btn primary" data-go="install">Next: installation →</button></div>`;
}

function viewInstall() {
  const h = currentHouse(); if (!h) return viewHouse();
  const all = h.rooms.flatMap(r => r.items || []); const done = all.filter(i => i.installed).length;
  if (!all.length) return `<h1>Installation</h1><div class="card empty"><div class="big">🛠️</div>Nothing to install yet. Scan your rooms first.</div>`;
  return `<h1>Installation</h1><p class="sub">${done} of ${all.length} installed. Go room by room; the marked photo shows where each item goes.</p>
  <div class="progress" style="max-width:480px;margin-bottom:10px"><div style="width:${Math.round(done / all.length * 100)}%"></div></div>
  ${h.rooms.filter(r => (r.items || []).length).map(r => {
    const d = r.items.filter(i => i.installed).length;
    return `<div class="card" style="margin-top:16px"><div class="row"><h3 style="margin:0">${typeInfo(r.type)[2]} ${esc(r.name)}</h3><span class="badge ${d === r.items.length ? 'green' : 'gray'}">${d}/${r.items.length}</span><div class="spacer"></div>${r.photos.length ? `<button class="btn" data-openroom="${r.id}">Open marked photos</button>` : ''}</div>
    <table style="margin-top:10px"><tbody>${r.items.map((it, i) => { const p = prodById(it.productId); if (!p) return ''; const where = ((r.scan && r.scan.hazards) || []).map((hz, n) => ({ ...hz, n: n + 1 })).filter(hz => hz.productId === it.productId);
      return `<tr class="${it.installed ? 'done-row' : ''}"><td style="width:40px"><input type="checkbox" class="check" data-inst="${r.id}:${i}" ${it.installed ? 'checked' : ''}></td>
      <td><div class="pname"><span class="kicon">${kindOf(p).icon}</span>${esc(p.name)} × ${it.units}</div>
      ${where.length ? `<div class="small">Where: ${where.map(w => `#${w.n} ${esc(w.what)} (photo ${w.photo + 1})`).join('; ')}</div>` : it.note ? `<div class="small">Where: ${esc(it.note)}</div>` : ''}
      <ol class="guide">${guideFor(p).map(s => `<li>${esc(s)}</li>`).join('')}</ol></td></tr>`; }).join('')}</tbody></table></div>`;
  }).join('')}
  <p class="note">These are general steps. Always follow the maker's instructions in the box, and check recalls at <a href="#" data-link="https://www.cpsc.gov/Recalls">cpsc.gov</a>.</p>`;
}

function viewInventory() {
  const kinds = S.catalog.kinds;
  const q = S.invSearch.toLowerCase();
  const list = S.catalog.products.filter(p => (S.invTab === 'all' || p.kind === S.invTab) && (!q || (p.name + ' ' + kindOf(p).label).toLowerCase().includes(q)));
  const used = Object.keys(kinds).filter(k => S.catalog.products.some(p => p.kind === k));
  return `<div class="row"><div><h1>Inventory</h1><p class="sub">${S.catalog.products.length} products the AI can pick from. Catalog updated ${esc(S.catalog.updated)}.</p></div><div class="spacer"></div>
  <button class="btn" data-act="sync" ${S.busy.sync ? 'disabled' : ''}>${S.busy.sync ? '<span class="spinner dark"></span> Syncing...' : '🔄 Sync prices'}</button><button class="btn primary" data-act="addByLink">＋ Add by Amazon link</button></div>
  <div class="row"><input id="invSearch" placeholder="Search products" value="${esc(S.invSearch)}" style="max-width:320px"></div>
  <div class="tabs"><button class="${S.invTab === 'all' ? 'on' : ''}" data-tab="all">All</button>${used.map(k => `<button class="${S.invTab === k ? 'on' : ''}" data-tab="${k}">${kinds[k].icon} ${esc(kinds[k].label)}</button>`).join('')}</div>
  <table><thead><tr><th></th><th>Product</th><th>Rooms</th><th class="num">Covers</th><th class="num">Price</th><th>Price from</th><th></th></tr></thead><tbody>
  ${list.map(p => `<tr><td><span class="kicon">${kindOf(p).icon}</span></td><td><a href="#" data-asin="${esc(p.asin)}" class="pname">${esc(p.name)}</a><div class="small">${esc(kindOf(p).label)} · ${esc(p.asin)}${p.source === 'user' ? ' · <span class="badge">added by you</span>' : ''}${p.edited ? ' · <span class="badge amber">edited</span>' : ''}</div></td>
  <td class="small">${esc((p.rooms || []).join(', '))}</td><td class="num">${p.packCovers || 1}${p.packConfirmed === false ? '<div class="small" title="Pack size not confirmed yet. Check it on Amazon and edit if needed.">check</div>' : ''}</td><td class="num">${money(p.price)}</td><td class="small">${esc(p.priceUpdated || p.priceSeenOn || '')}</td>
  <td style="white-space:nowrap"><button class="btn ghost" data-edit="${esc(p.id)}">Edit</button><button class="btn ghost danger" data-delprod="${esc(p.id)}">Delete</button></td></tr>`).join('')}
  </tbody></table>
  <p class="note">Sync downloads the newest product list and prices from the Baby Proof GitHub page. Your own products and edits stay as they are.</p>`;
}

function planBox(key) {
  const p = S.plans[key]; const on = S.data.settings.plan === key;
  return `<div class="plan-opt ${on ? 'on' : ''}" data-plan="${key}"><input type="radio" ${on ? 'checked' : ''}><div style="flex:1"><div class="t">${esc(p.label)} <span class="small">via ${esc(p.via)} · ${esc(p.model)}</span> ${p.canDraw ? '<span class="badge">can draw makeovers</span>' : ''} ${S.installedWith === key ? '<span class="badge amber">installed with this</span>' : ''}</div>
  <div class="status"><span class="dot ${p.found ? 'ok' : 'bad'}"></span>${p.found ? 'Installed on this computer' : 'Not installed yet'}</div>
  ${on ? `<div class="small" style="margin-top:8px">Step 1, install (one time) in ${S.platform === 'win32' ? 'PowerShell' : 'Terminal'}:</div><div class="code-box"><span>${esc(p.install)}</span><button data-copy="${esc(p.install)}">Copy</button></div>
  <div class="small">Step 2, sign in with your plan: type this, then follow the browser steps:</div><div class="code-box"><span>${esc(p.signIn)}</span><button data-copy="${esc(p.signIn)}">Copy</button></div>
  ${key === 'chatgpt' || key === 'gemini' ? '<div class="small">Needs Node.js from nodejs.org for the install line.</div>' : ''}
  <div class="row" style="margin-top:8px"><button class="btn" data-act="testPlan" ${S.busy.test ? 'disabled' : ''}>${S.busy.test ? '<span class="spinner dark"></span> Testing...' : 'Test my plan'}</button><button class="btn ghost" data-act="recheck">Check again</button></div>` : ''}
  </div></div>`;
}

function viewSettings() {
  const s = S.data.settings;
  return `<h1>Settings</h1><p class="sub">Baby Proof uses the AI plan you already pay for. No API key, nothing to buy from us.</p>
  <div class="card" style="max-width:760px"><h3>Your AI plan</h3>${['claude', 'chatgpt', 'gemini'].map(planBox).join('')}
  <div class="field"><label>Effort</label><select id="effort">${EFFORT_LABELS.map(([k, l]) => `<option value="${k}" ${s.effort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <div class="small">Max is the most careful scan and uses the strongest model your plan has. Lower effort is faster and uses less of your plan.</div></div>
  <p class="note">Baby Proof asks for ${esc(S.plans[s.plan] ? S.plans[s.plan].model : '')} first. If your plan doesn't offer it, it uses the best model your plan has and tells you. Room photos stay on this computer and go only to the AI plan you pick. Only a ChatGPT plan can also draw the "after" picture; on Claude and Gemini plans the marked photo shows where each fix goes.</p></div>
  <div class="card" style="max-width:760px;margin-top:16px"><h3>About</h3><p class="small">TNet Baby Proof v${esc(S.version)} · Free and open source (MIT) · <a href="#" data-link="https://github.com/transformaiton-ai/tnet-baby-proof">GitHub</a> · <a href="#" data-link="https://transformaiton.net/tools/tnet-baby-proof">Help page</a></p>
  <p class="small">Baby Proof suggests products; it is not a professional safety inspection, and a photo scan can miss hazards. Always follow each maker's instructions and supervise your child.</p></div>`;
}

function viewVendorLock() {
  return `<div class="card lock-card"><div class="pro-badge">PRO</div><h1>Baby Proof PRO</h1><p class="sub">For baby-proofing businesses and distributors who do it for clients.</p>
  <ul class="pro-list"><li>Many customers, each with their own house and rooms</li><li>Your markup and a consultation fee</li><li>Branded proposals with the price per room and the total, as PDF or web page</li><li>Stripe payment links for the exact total, from your own Stripe account</li></ul>
  <div class="pro-price"><b>$99</b><span>To get a PRO code, email <a href="#" data-mail="purchase@transformaiton.com">purchase@transformaiton.com</a></span></div>
  <button class="btn primary big" data-act="vendorLogin">I have a PRO code</button></div>`;
}

function viewVendor() {
  const cs = S.data.customers;
  return `<div class="row"><div><h1>Customers</h1><p class="sub">${cs.length} customer${cs.length === 1 ? '' : 's'} · ${S.data.houses.filter(h => h.customerId).length} houses</p></div><div class="spacer"></div><button class="btn" data-act="lockVendor">Lock vendor area</button><button class="btn primary" data-act="newCustomer">＋ New customer</button></div>
  ${cs.length ? `<div class="grid">${cs.map(c => { const hs = S.data.houses.filter(h => h.customerId === c.id);
    return `<div class="card"><div class="row"><h3 style="margin:0">${esc(c.name)}</h3><div class="spacer"></div><button class="btn ghost" data-editcust="${c.id}">Edit</button></div>
    <div class="small">${esc([c.email, c.phone].filter(Boolean).join(' · '))}</div>
    ${hs.map(h => `<div class="row" style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><div><b>${esc(h.name)}</b><div class="small">${h.rooms.length} rooms · ${money(h.rooms.reduce((s, r) => s + roomCost(r), 0) * markupFactor())} · ${statusBadge(h)}</div></div><div class="spacer"></div><button class="btn" data-openhouse="${h.id}">Open</button></div>`).join('')}
    <button class="btn ghost" style="margin-top:8px" data-newhouse="${c.id}">＋ Add house</button></div>`; }).join('')}</div>`
    : `<div class="card empty"><div class="big">👥</div>No customers yet. Add your first one.</div>`}`;
}

function statusBadge(h) {
  const st = (h.proposal && h.proposal.status) || 'draft';
  const cls = { draft: 'gray', sent: 'amber', accepted: 'amber', paid: 'green' }[st] || 'gray';
  return `<span class="badge ${cls}">${st}</span>`;
}

function proposalNumbers(h) {
  const f = 1 + (Number(S.data.settings.markup) || 0) / 100;
  const rooms = h.rooms.map(r => ({ r, lines: roomLines(r), total: roomCost(r) * f })).filter(x => x.lines.length);
  const items = rooms.reduce((s, x) => s + x.total, 0);
  const fee = Number(S.data.settings.consultFee) || 0;
  const cost = h.rooms.reduce((s, r) => s + roomCost(r), 0);
  return { f, rooms, items, fee, total: items + fee, cost, profit: items + fee - cost };
}

function viewProposal() {
  const h = currentHouse(); if (!h) return viewVendor();
  const c = S.data.customers.find(x => x.id === h.customerId);
  const n = proposalNumbers(h); const pr = h.proposal || {};
  return `<div class="row"><div><h1>Proposal</h1><p class="sub">${esc(h.name)}${c ? ' · ' + esc(c.name) : ''} · ${statusBadge(h)}</p></div><div class="spacer"></div>
  <button class="btn" data-act="propHtml">Save web page</button><button class="btn" data-act="propPdf">Save PDF</button></div>
  <div class="kpis"><div class="kpi"><div class="v">${money(n.cost)}</div><div class="l">your cost on Amazon</div></div><div class="kpi"><div class="v">${Number(S.data.settings.markup) || 0}%</div><div class="l">markup (${money(10)} item sells for ${money(10 * n.f)})</div></div><div class="kpi"><div class="v">${money(n.fee)}</div><div class="l">consultation fee</div></div><div class="kpi"><div class="v" style="color:var(--green)">${money(n.profit)}</div><div class="l">your profit · customer pays ${money(n.total)}</div></div></div>
  <p class="small">Change markup and fee in <a href="#" data-go="vsettings">Pricing & Stripe</a>. The customer never sees your cost or markup.</p>
  <h2>What the customer sees</h2>
  <div class="card" style="max-width:900px">${proposalBody(h, false)}</div>
  <h2>Get paid</h2>
  <div class="card" style="max-width:900px">
    <div class="row"><button class="btn primary" data-act="payLink" ${S.busy.pay ? 'disabled' : ''}>${S.busy.pay ? '<span class="spinner"></span> Creating...' : '💳 Create Stripe payment link for ' + money(n.total)}</button>
    ${pr.payUrl ? `<button class="btn" data-link="${esc(pr.payUrl)}">Open pay page</button><button class="btn" data-copy="${esc(pr.payUrl)}">Copy link</button><button class="btn" data-act="checkPaid">Check if paid</button>` : ''}</div>
    ${pr.payUrl ? `<p class="small">Payment link for ${money(pr.payAmount || 0)} made ${esc((pr.payCreated || '').slice(0, 10))}. ${pr.payAmount && Math.round(pr.payAmount * 100) !== Math.round(n.total * 100) ? '<b>The total changed since; create a new link.</b>' : ''}</p>` : ''}
    ${!S.stripeKeySaved && S.data.settings.stripeFallbackLink ? `<p class="small">No Stripe key saved, so the proposal uses your pay-what-you-want link; the customer types ${money(n.total)}.</p>` : ''}
    <div class="row" style="margin-top:10px"><span class="small">Status:</span>${['draft', 'sent', 'accepted', 'paid'].map(s => `<button class="btn ${pr.status === s || (!pr.status && s === 'draft') ? 'primary' : ''}" data-status="${s}">${s}</button>`).join('')}</div>
  </div>`;
}

function proposalBody(h, forExport, photoMap) {
  const s = S.data.settings; const c = S.data.customers.find(x => x.id === h.customerId);
  const n = proposalNumbers(h);
  const pay = (h.proposal && h.proposal.payUrl) || s.stripeFallbackLink;
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<div style="font-family:inherit">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:20px"><div><div style="font-size:22px;font-weight:800">${esc(s.businessName || 'Baby-proofing proposal')}</div><div style="color:#5b6070;font-size:13px">${esc([s.businessEmail, s.businessPhone].filter(Boolean).join(' · '))}</div></div>
  <div style="text-align:right;font-size:13px;color:#5b6070">Proposal for <b style="color:#0b1020">${esc(c ? c.name : '')}</b><br>${esc(h.address || h.name)}<br>${today}</div></div>
  <h2 style="margin-top:22px">Your home safety plan</h2>
  <p style="color:#344054">We looked at every room and picked the products that keep a baby or toddler away from outlets, cords, sharp corners, falls, tip-overs and anything that can pinch, burn or be swallowed. Here is the plan, room by room.</p>
  ${n.rooms.map(({ r, lines, total }) => `<div style="border:1px solid #e3e8f5;border-radius:14px;padding:14px;margin:12px 0;page-break-inside:avoid">
    <div style="display:flex;justify-content:space-between;font-weight:800;font-size:16px"><span>${typeInfo(r.type)[2]} ${esc(r.name)}</span><span>${money(total)}</span></div>
    ${photoMap && photoMap[r.id] ? photoMap[r.id].map(src => `<img src="${src}" style="width:48%;margin:8px 1% 0 0;border-radius:10px">`).join('') : ''}
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:13px">${lines.map(l => `<tr><td style="padding:6px 0;border-bottom:1px solid #eef0f6">${kindOf(l.product).icon} ${esc(l.product.name)}<div style="color:#5b6070;font-size:12px">${esc(kindOf(l.product).hazard || '')}</div></td><td style="text-align:right;border-bottom:1px solid #eef0f6;white-space:nowrap">${l.packs} × ${money(l.product.price * n.f)}</td><td style="text-align:right;border-bottom:1px solid #eef0f6;white-space:nowrap;font-weight:700">${money(l.cost * n.f)}</td></tr>`).join('')}</table></div>`).join('')}
  <table style="width:100%;max-width:420px;margin-left:auto;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:6px 0">Products and installation plan</td><td style="text-align:right">${money(n.items)}</td></tr>
    ${n.fee ? `<tr><td style="padding:6px 0">Consultation</td><td style="text-align:right">${money(n.fee)}</td></tr>` : ''}
    <tr><td style="padding:10px 0;font-weight:800;font-size:18px;border-top:2px solid #0b1020">Total</td><td style="text-align:right;font-weight:800;font-size:18px;border-top:2px solid #0b1020">${money(n.total)}</td></tr></table>
  ${s.taxNote ? `<p style="color:#5b6070;font-size:12px;text-align:right">${esc(s.taxNote)}</p>` : ''}
  ${pay ? `<div style="text-align:center;margin:24px 0"><a href="${esc(pay)}" style="display:inline-block;background:#2563eb;color:#fff;padding:14px 28px;border-radius:12px;font-weight:800;text-decoration:none;font-size:16px">Accept and pay ${money(n.total)}</a></div>` : ''}
  <p style="color:#5b6070;font-size:11.5px">Product prices are based on current retail prices and can change before purchase. Made with TNet Baby Proof by Transformaiton.</p></div>`;
}

function viewVendorSettings() {
  const s = S.data.settings;
  return `<h1>Pricing & Stripe</h1><p class="sub">These apply to every proposal.</p>
  <div class="card" style="max-width:760px"><h3>Your prices</h3>
  <div class="two"><div class="field"><label>Markup %</label><input type="number" min="0" id="markup" value="${esc(s.markup)}"><div class="hint" id="markupHint">100% = double. A $10.00 item sells for ${money(10 * (1 + (Number(s.markup) || 0) / 100))}.</div></div>
  <div class="field"><label>Consultation fee ($)</label><input type="number" min="0" id="consultFee" value="${esc(s.consultFee)}"><div class="hint">Added once per house, outside the products.</div></div></div>
  <div class="field"><label>Tax or terms note (optional)</label><input id="taxNote" value="${esc(s.taxNote)}" placeholder="For example: Sales tax not included. Installation scheduled within 7 days."></div>
  <h3 style="margin-top:20px">Your business on proposals</h3>
  <div class="three"><div class="field"><label>Business name</label><input id="businessName" value="${esc(s.businessName)}"></div><div class="field"><label>Email</label><input id="businessEmail" value="${esc(s.businessEmail)}"></div><div class="field"><label>Phone</label><input id="businessPhone" value="${esc(s.businessPhone)}"></div></div>
  <button class="btn primary" data-act="saveVendorSettings">Save</button></div>
  <div class="card" style="max-width:760px;margin-top:16px"><h3>Stripe (your own account)</h3>
  <p class="small">Best way: a restricted key that can only make payment links. It stays encrypted on this computer and goes only to Stripe.</p>
  <ol class="guide"><li>Open <a href="#" data-link="https://dashboard.stripe.com/apikeys">dashboard.stripe.com/apikeys</a> and press <b>Create restricted key</b>.</li><li>Name it Baby Proof. Set <b>Products: Write</b>, <b>Prices: Write</b>, <b>Payment Links: Write</b>, <b>Checkout Sessions: Read</b>. Leave everything else None.</li><li>Press Create key, copy the key that starts with <code>rk_live_</code>, paste it below.</li></ol>
  ${S.stripeKeySaved ? `<div class="row" style="margin-top:10px"><span class="status"><span class="dot ok"></span>Stripe key saved on this computer</span><button class="btn danger" data-act="removeStripe">Remove key</button></div>`
    : `<div class="row" style="margin-top:10px"><input id="stripeKey" type="password" placeholder="rk_live_..." style="max-width:380px"><button class="btn primary" data-act="saveStripe" ${S.busy.stripe ? 'disabled' : ''}>${S.busy.stripe ? 'Checking...' : 'Check and save'}</button></div>`}
  <div class="field" style="margin-top:16px"><label>Backup: your pay-what-you-want link (optional)</label><input id="fallbackLink" value="${esc(s.stripeFallbackLink)}" placeholder="https://buy.stripe.com/..."><div class="hint">In Stripe, Payment Links > New > "Customers choose what to pay". Used when no key is saved; the customer types the total.</div></div>
  <button class="btn" data-act="saveVendorSettings">Save</button></div>`;
}

// ---------- modals ----------
function modal(html, wide) { $('#modalCard').className = 'modal-card' + (wide ? ' wide' : ''); $('#modalCard').innerHTML = html; $('#modal').className = 'modal'; }
function closeModal() { $('#modal').className = 'modal hidden'; }

function vendorLogin() {
  modal(`<h2 style="margin-top:0">Vendor login</h2><p class="sub">Enter your PRO code to open customers, proposals, markup and Stripe. No code yet? PRO is $99 from purchase@transformaiton.com.</p>
  <div class="field"><input id="vcode" type="password" placeholder="Vendor code" autofocus></div><div id="verr" class="small" style="color:#b42318"></div>
  <div class="row" style="margin-top:12px"><div class="spacer"></div><button class="btn" data-act="close">Cancel</button><button class="btn primary" id="vgo">Unlock</button></div>`);
  const go2 = async () => {
    $('#vgo').disabled = true; $('#vgo').innerHTML = '<span class="spinner"></span> Checking';
    try { await call('vendor:unlock', $('#vcode').value); S.vendor = true; closeModal(); alo('vendor', 'dance'); go('vendor'); }
    catch (e) { $('#verr').textContent = e.message; $('#vgo').disabled = false; $('#vgo').textContent = 'Unlock'; }
  };
  $('#vgo').onclick = go2; $('#vcode').onkeydown = e => { if (e.key === 'Enter') go2(); };
  setTimeout(() => $('#vcode') && $('#vcode').focus(), 50);
}

function addRoomModal() {
  modal(`<h2 style="margin-top:0">Add a room</h2><div class="grid" style="grid-template-columns:repeat(4,1fr);gap:10px">${ROOM_TYPES.map(t => `<button class="btn" style="flex-direction:column;padding:14px" data-newroom="${t[0]}"><span style="font-size:26px">${t[2]}</span>${t[1]}</button>`).join('')}</div>
  <div class="row" style="margin-top:14px"><div class="spacer"></div><button class="btn" data-act="close">Cancel</button></div>`);
}

function productPicker() {
  const r = room();
  const draw = q => S.catalog.products.filter(p => !q || (p.name + ' ' + kindOf(p).label).toLowerCase().includes(q.toLowerCase()))
    .map(p => `<div class="pick-item" data-pick="${esc(p.id)}"><span class="kicon">${kindOf(p).icon}</span><div style="flex:1"><b>${esc(p.name)}</b><div class="small">${esc(kindOf(p).label)}${(p.rooms || []).includes(r.type) ? ' · fits this room' : ''}</div></div><b>${money(p.price)}</b></div>`).join('');
  modal(`<h2 style="margin-top:0">Add a product to ${esc(r.name)}</h2><input id="pq" placeholder="Search, for example: outlet, gate, corner"><div class="pick-list" id="plist" style="margin-top:10px">${draw('')}</div>
  <div class="two" style="margin-top:12px"><div class="field"><label>How many spots</label><input id="punits" type="number" min="1" value="1"></div><div class="field"><label>Where and how (instructions)</label><input id="pnote" placeholder="For example: under the sink, left door"></div></div>
  <div class="row"><div class="spacer"></div><button class="btn" data-act="close">Cancel</button><button class="btn primary" id="padd" disabled>Add to room</button></div>`, true);
  let picked = null;
  $('#pq').oninput = e => { $('#plist').innerHTML = draw(e.target.value); };
  $('#plist').onclick = e => { const it = e.target.closest('[data-pick]'); if (!it) return; picked = it.dataset.pick; document.querySelectorAll('.pick-item').forEach(x => x.classList.toggle('on', x === it)); $('#padd').disabled = false; };
  $('#padd').onclick = () => {
    r.items = r.items || []; r.items.push({ id: uid('it'), productId: picked, units: Math.max(1, parseInt($('#punits').value, 10) || 1), note: $('#pnote').value.trim(), source: 'manual', installed: false });
    save(); closeModal(); render(); toast('Added to ' + r.name);
  };
}

function productForm(p, isNew) {
  const kinds = S.catalog.kinds;
  modal(`<h2 style="margin-top:0">${isNew ? 'New product' : 'Edit product'}</h2>
  ${p.image ? `<img src="${esc(p.image)}" style="max-height:120px;border-radius:10px">` : ''}
  <div class="field"><label>Name</label><input id="fname" value="${esc(p.name || '')}"></div>
  <div class="three"><div class="field"><label>Amazon product ID (ASIN)</label><input id="fasin" value="${esc(p.asin || '')}"></div><div class="field"><label>Price ($)</label><input id="fprice" type="number" step="0.01" value="${esc(p.price || '')}"></div><div class="field"><label>One pack covers (spots)</label><input id="fcovers" type="number" min="1" value="${esc(p.packCovers || 1)}"></div></div>
  <div class="two"><div class="field"><label>Kind</label><select id="fkind">${Object.entries(kinds).map(([k, v]) => `<option value="${k}" ${k === p.kind ? 'selected' : ''}>${v.icon} ${esc(v.label)}</option>`).join('')}</select></div>
  <div class="field"><label>Rooms (comma separated)</label><input id="frooms" value="${esc((p.rooms || ['any']).join(', '))}"></div></div>
  <div class="field"><label>Install guide, one step per line (leave empty to use the guide for its kind)</label><textarea id="fguide" rows="5">${esc((p.guide || []).join('\n'))}</textarea></div>
  <div class="row"><div class="spacer"></div><button class="btn" data-act="close">Cancel</button><button class="btn primary" id="fsave">Save</button></div>`, true);
  $('#fsave').onclick = () => {
    const asin = $('#fasin').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(asin)) return toast('The Amazon product ID is 10 letters and numbers, like B07KDYM2WL.', true);
    const prod = {
      packConfirmed: true,
      name: $('#fname').value.trim() || 'Product', asin, price: parseFloat($('#fprice').value) || 0, packCovers: Math.max(1, parseInt($('#fcovers').value, 10) || 1),
      kind: $('#fkind').value, rooms: $('#frooms').value.split(',').map(x => x.trim()).filter(Boolean),
      guide: $('#fguide').value.split('\n').map(x => x.trim()).filter(Boolean), priceUpdated: new Date().toISOString().slice(0, 10), url: `https://www.amazon.com/dp/${asin}`,
    };
    const ed = S.data.catalogEdits;
    if (isNew) ed.added.push({ ...prod, id: 'user-' + asin.toLowerCase() + '-' + Date.now().toString(36), source: 'user', currency: 'USD' });
    else if (p.source === 'user') Object.assign(ed.added.find(x => x.id === p.id) || {}, prod);
    else ed.edited[p.id] = prod;
    save().then(refreshCatalog).then(() => { closeModal(); render(); toast('Product saved'); });
  };
}

function addByLinkModal() {
  modal(`<h2 style="margin-top:0">Add a product from Amazon</h2>
  <ol class="guide"><li>Paste the product link from amazon.com and press <b>Open page</b>. The page opens in a window so you can see it.</li><li>Press <b>Read this page</b>. Your AI plan fills in the name, price, kind and install steps for you to check.</li></ol>
  <div class="row" style="margin-top:10px"><input id="alink" placeholder="https://www.amazon.com/dp/..." style="flex:1"><button class="btn" id="aopen">Open page</button><button class="btn primary" id="aread" disabled>Read this page</button></div>
  <div id="amsg" class="small" style="margin-top:8px"></div>
  <div class="row" style="margin-top:14px"><button class="btn ghost" id="amanual">Type it in myself</button><div class="spacer"></div><button class="btn" data-act="close">Cancel</button></div>`, true);
  let asin = null;
  $('#aopen').onclick = async () => { try { const r = await call('amazon:open', $('#alink').value); asin = r.asin; $('#aread').disabled = false; $('#amsg').textContent = 'Product page opened (' + r.asin + '). If Amazon asks for a check, finish it there, then press Read this page.'; } catch (e) { $('#amsg').textContent = e.message; } };
  $('#aread').onclick = async () => {
    $('#aread').disabled = true; $('#amsg').innerHTML = '<span class="spinner dark"></span> Reading the page with your AI plan...';
    try {
      const r = await call('amazon:read'); const f = r.facts || {};
      productForm({ name: f.name || r.title.slice(0, 120), asin: r.asin || asin, price: r.price || f.price, kind: S.catalog.kinds[f.kind] ? f.kind : 'kit', packCovers: f.packCovers || 1, rooms: f.rooms || ['any'], guide: f.guide || [], image: r.image }, true);
      if (f.aiError) toast('I filled what I could read; your AI plan could not help: ' + f.aiError, true);
    } catch (e) { $('#amsg').textContent = e.message; $('#aread').disabled = false; }
  };
  $('#amanual').onclick = () => productForm({ asin: asin || '', kind: 'outlet_plug', packCovers: 1, rooms: ['any'] }, true);
}

function customerForm(c, isNew) {
  modal(`<h2 style="margin-top:0">${isNew ? 'New customer' : 'Edit customer'}</h2>
  <div class="field"><label>Name</label><input id="cname" value="${esc(c.name || '')}"></div>
  <div class="two"><div class="field"><label>Email</label><input id="cemail" value="${esc(c.email || '')}"></div><div class="field"><label>Phone</label><input id="cphone" value="${esc(c.phone || '')}"></div></div>
  ${isNew ? `<div class="field"><label>House name or address</label><input id="caddr" placeholder="For example: 12 Oak St, Irvine"></div>` : ''}
  <div class="row">${isNew ? '' : '<button class="btn danger" id="cdel">Delete customer</button>'}<div class="spacer"></div><button class="btn" data-act="close">Cancel</button><button class="btn primary" id="csave">Save</button></div>`);
  $('#csave').onclick = () => {
    const name = $('#cname').value.trim(); if (!name) return toast('Please type a name.', true);
    Object.assign(c, { name, email: $('#cemail').value.trim(), phone: $('#cphone').value.trim() });
    if (isNew) {
      c.id = uid('cu'); S.data.customers.push(c);
      const addr = $('#caddr').value.trim() || name + "'s house";
      const h = { id: uid('ho'), name: addr, address: addr, customerId: c.id, rooms: [], created: new Date().toISOString() };
      S.data.houses.push(h); S.data.currentHouseId = h.id;
    }
    save(); closeModal(); render();
  };
  if (!isNew) $('#cdel').onclick = () => {
    if (!confirm(`Delete ${c.name} and all their houses?`)) return;
    S.data.houses.filter(h => h.customerId === c.id).forEach(h => h.rooms.forEach(r => r.photos.forEach(p => call('photos:remove', p.file))));
    S.data.houses = S.data.houses.filter(h => h.customerId !== c.id); S.data.customers = S.data.customers.filter(x => x !== c);
    save(); closeModal(); render();
  };
}

function onboarding() {
  modal(`<div style="text-align:center"><img src="assets/alo.png" style="width:90px"><h1>Welcome to Baby Proof</h1><p class="sub">Take photos of each room. Your own AI plan finds what a baby could get into, marks where each fix goes, and makes your shopping list with install steps.</p></div>
  <div class="field"><label>Name your house</label><input id="obHouse" value="My home"></div>
  ${S.installedWith ? `<p class="note">You installed Baby Proof with ${esc(S.plans[S.data.settings.plan].via)}, so it uses your ${esc(S.plans[S.data.settings.plan].label)}. You can change this in Settings.</p>` : `<h3>Which AI plan do you have?</h3><div id="obPlans">${['claude', 'chatgpt', 'gemini'].map(planBox).join('')}</div>`}
  <div class="row" style="margin-top:14px"><div class="spacer"></div><button class="btn primary big" id="obGo">Let's go</button></div>`, true);
  $('#obGo').onclick = () => {
    const h = { id: uid('ho'), name: $('#obHouse').value.trim() || 'My home', customerId: null, rooms: [], created: new Date().toISOString() };
    S.data.houses.push(h); S.data.currentHouseId = h.id; S.data.settings.onboarded = true;
    save(); closeModal(); render(); alo('hello', 'dance');
  };
}

// ---------- marked photos for PDFs ----------
async function markedPhoto(r, idx) {
  const p = r.photos[idx]; if (!p) return null;
  const src = await call('photo:dataUrl', p.file);
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); const scale = Math.min(1, 1200 / img.width);
  c.width = img.width * scale; c.height = img.height * scale;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const rad = Math.max(14, c.width / 45);
  ((r.scan && r.scan.hazards) || []).forEach((h, n) => {
    if (h.photo !== idx) return;
    const x = h.x * c.width, y = h.y * c.height;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fillStyle = '#ef4444'; g.fill(); g.lineWidth = rad / 4; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.font = `bold ${rad}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), x, y + 1);
  });
  return c.toDataURL('image/jpeg', 0.85);
}
async function photoMapFor(h, max = 2) {
  const map = {};
  for (const r of h.rooms) { if (!r.scan) continue; map[r.id] = []; for (let i = 0; i < Math.min(max, r.photos.length); i++) map[r.id].push(await markedPhoto(r, i)); }
  return map;
}
function printDoc(title, body) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:"Plus Jakarta Sans","Segoe UI",system-ui,sans-serif;color:#0b1020;margin:28px;font-size:13px}h1{font-size:24px}h2{font-size:17px}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid #e3e8f5;text-align:left}th{color:#5b6070;font-size:11px}.num{text-align:right}</style></head><body>${body}</body></html>`;
}

// ---------- actions ----------
async function refreshCatalog() { S.catalog = await call('catalog:get'); }

const ACTS = {
  close: closeModal,
  newHouse: () => onboarding(),
  renameHouse: () => { const h = currentHouse(); const n = prompt('House name', h.name); if (n) { h.name = n.trim(); save(); render(); } },
  addRoom: () => addRoomModal(),
  nextRoom: () => addRoomModal(),
  deleteRoom: () => { const h = currentHouse(); const r = room(); if (!confirm(`Delete ${r.name} and its photos?`)) return; r.photos.forEach(p => call('photos:remove', p.file)); h.rooms = h.rooms.filter(x => x !== r); save(); go('house'); },
  addPhotos: async () => { const r = room(); const added = await call('photos:add'); addPhotos(r, added); },
  scan: async () => {
    const h = currentHouse(); const r = room(); S.busy.scan = true; render(); alo('scanning', 'busy');
    try {
      const res = await call('room:scan', h.id, r.id);
      r.scan = res; r.makeovers = {};
      const manual = (r.items || []).filter(i => i.source === 'manual');
      const byProd = new Map();
      for (const hz of res.hazards) { const cur = byProd.get(hz.productId) || { units: 0, whats: [] }; cur.units += hz.units; cur.whats.push(hz.what); byProd.set(hz.productId, cur); }
      r.items = [...byProd.entries()].map(([pid, v]) => ({ id: uid('it'), productId: pid, units: v.units, note: v.whats.join('; '), source: 'ai', installed: false })).concat(manual);
      S.photoIdx = 0; S.stageMode = null; await save(); alo('scanned', 'dance');
    } catch (e) { toast(e.message, true); alo('Hmm, that didn\'t work. Check the message at the bottom.'); }
    S.busy.scan = false; render();
  },
  makeover: async () => {
    const h = currentHouse(); const r = room(); const photo = r.photos[S.photoIdx] || r.photos[0];
    S.busy.makeover = true; render(); alo('Drawing your room with everything installed. This takes a few minutes.', 'busy');
    try { const saved = await call('room:makeover', h.id, r.id, photo.id); r.makeovers = r.makeovers || {}; if (r.makeovers[photo.id]) call('photos:remove', r.makeovers[photo.id].file); r.makeovers[photo.id] = saved; S.stageMode = 'compare'; S.baPos = 50; await save(); alo('Ta-da! Same room, zero baby hazards.', 'dance'); }
    catch (e) { toast(e.message, true); alo('The drawing didn\'t work this time. The marked photo still shows every spot.'); }
    S.busy.makeover = false; render();
  },
  modeMarked: () => { S.stageMode = 'marked'; render(); },
  modeCompare: () => { S.stageMode = 'compare'; render(); },
  modeAfter: () => { S.stageMode = 'after'; render(); },
  addProduct: () => productPicker(),
  cart: async () => {
    const lines = houseLines(currentHouse()).map(l => ({ asin: l.product.asin, qty: l.packs }));
    try { await call('cart:open', lines); toast('Amazon opened in your browser with ' + lines.length + ' products. Sign in there and check out.'); } catch (e) { toast(e.message, true); }
  },
  reportPdf: async () => {
    const h = currentHouse(); toast('Making your PDF...');
    const html = printDoc('House report', `<h1>Baby Proof house report</h1><p>${esc(h.name)} · ${new Date().toLocaleDateString()}</p>` + $('#view').innerHTML.replace(/<button[\s\S]*?<\/button>/g, ''));
    try { await call('pdf:save', html, `${h.name} - Baby Proof report.pdf`); } catch (e) { toast(e.message, true); }
  },
  sync: async () => { S.busy.sync = true; render(); try { S.catalog = await call('catalog:sync'); toast('Catalog synced: ' + S.catalog.products.length + ' products, updated ' + S.catalog.updated); } catch (e) { toast(e.message, true); } S.busy.sync = false; render(); },
  addByLink: () => addByLinkModal(),
  testPlan: async () => {
    S.busy.test = true; render();
    try { const r = await call('ai:test', S.data.settings.plan); toast(`Your ${S.plans[S.data.settings.plan].label} works (answered in ${r.seconds} s).${r.note ? ' ' + r.note : ''}`); alo('My brain works! Let\'s scan some rooms.', 'dance'); }
    catch (e) { toast(e.message, true); }
    S.plans = await call('plans:status'); S.busy.test = false; render();
  },
  recheck: async () => { S.plans = await call('plans:status'); render(); },
  phonePhotos: () => phoneModal(),
  aloChat: () => toggleChat(),
  vendorLogin: () => vendorLogin(),
  lockVendor: async () => { await call('vendor:lock'); S.vendor = false; S.data.currentHouseId = null; go('house'); },
  newCustomer: () => customerForm({}, true),
  saveVendorSettings: () => {
    const s = S.data.settings; const v = id => $('#' + id) ? $('#' + id).value : null;
    if (v('markup') != null) s.markup = Math.max(0, parseFloat(v('markup')) || 0);
    if (v('consultFee') != null) s.consultFee = Math.max(0, parseFloat(v('consultFee')) || 0);
    for (const k of ['taxNote', 'businessName', 'businessEmail', 'businessPhone']) if (v(k) != null) s[k] = v(k).trim();
    if (v('fallbackLink') != null) { const l = v('fallbackLink').trim(); if (l && !/^https:\/\/(buy\.stripe\.com|checkout\.stripe\.com)\//.test(l)) return toast('The backup link should start with https://buy.stripe.com/', true); s.stripeFallbackLink = l; }
    save(); render(); toast('Saved');
  },
  saveStripe: async () => { S.busy.stripe = true; render(); try { await call('stripe:saveKey', $('#stripeKey') ? $('#stripeKey').value : ''); S.stripeKeySaved = true; toast('Stripe key checked and saved on this computer.'); } catch (e) { toast(e.message, true); } S.busy.stripe = false; render(); },
  removeStripe: async () => { await call('stripe:removeKey'); S.stripeKeySaved = false; render(); },
  payLink: async () => {
    const h = currentHouse(); const n = proposalNumbers(h); if (n.total <= 0) return toast('The proposal total is $0. Scan rooms first.', true);
    if (!S.stripeKeySaved) return toast(S.data.settings.stripeFallbackLink ? 'No Stripe key saved; the proposal already uses your backup link.' : 'Add your Stripe key in Pricing & Stripe first.', true);
    S.busy.pay = true; render();
    try {
      const c = S.data.customers.find(x => x.id === h.customerId);
      const link = await call('stripe:createLink', { name: `Baby-proofing: ${h.name}${c ? ' (' + c.name + ')' : ''}`, amountCents: Math.round(n.total * 100), proposalId: h.id });
      h.proposal = { ...(h.proposal || {}), payUrl: link.url, payId: link.id, payAmount: n.total, payCreated: new Date().toISOString() };
      await save(); toast('Payment link ready. It is also on the proposal page and PDF.');
    } catch (e) { toast('Stripe: ' + e.message, true); }
    S.busy.pay = false; render();
  },
  checkPaid: async () => { const h = currentHouse(); try { const paid = await call('stripe:isPaid', h.proposal.payId); if (paid) { h.proposal.status = 'paid'; save(); alo('Cha-ching! The customer paid.', 'dance'); } else toast('Not paid yet.'); render(); } catch (e) { toast(e.message, true); } },
  propPdf: async () => { const h = currentHouse(); toast('Making the proposal PDF...'); const map = await photoMapFor(h); try { await call('pdf:save', printDoc('Proposal', proposalBody(h, true, map)), `${h.name} - proposal.pdf`); } catch (e) { toast(e.message, true); } },
  propHtml: async () => { const h = currentHouse(); const map = await photoMapFor(h); try { await call('html:save', printDoc('Proposal', proposalBody(h, true, map)), `${h.name} - proposal.html`); } catch (e) { toast(e.message, true); } },
};

function addPhotos(r, added) {
  const errs = added.filter(a => a.error).map(a => a.error);
  const ok = added.filter(a => a.file);
  const room = r.photos.length;
  r.photos.push(...ok.slice(0, Math.max(0, 12 - room)));
  if (errs.length) toast(errs.join(' · '), true);
  if (ok.length) { save(); alo('addRoom'); }
  render();
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const m = e.target.closest('[data-mail]'); if (m) { e.preventDefault(); call('link:mail'); return; }
  const t = e.target.closest('[data-go],[data-act],[data-room],[data-photo],[data-delphoto],[data-delitem],[data-newroom],[data-asin],[data-link],[data-copy],[data-plan],[data-tab],[data-edit],[data-delprod],[data-openroom],[data-editcust],[data-openhouse],[data-newhouse],[data-status]');
  if (!t) { if (e.target.id === 'modal') closeModal(); return; }
  const d = t.dataset;
  if (t.tagName === 'A') e.preventDefault();
  if (d.go) return go(d.go);
  if (d.act && ACTS[d.act]) return ACTS[d.act]();
  if (d.room) { S.roomId = d.room; S.photoIdx = 0; S.stageMode = null; S.baPos = 50; return go('room'); }
  if (d.delphoto != null) { e.stopPropagation(); const r = room(); const [p] = r.photos.splice(+d.delphoto, 1); call('photos:remove', p.file); if (r.scan) { r.scan.hazards = r.scan.hazards.filter(h => h.photo !== +d.delphoto).map(h => ({ ...h, photo: h.photo > +d.delphoto ? h.photo - 1 : h.photo })); } S.photoIdx = 0; save(); return render(); }
  if (d.photo != null) { S.photoIdx = +d.photo; S.baPos = 50; return render(); }
  if (d.delitem != null) { const r = room(); r.items.splice(+d.delitem, 1); save(); return render(); }
  if (d.newroom) { const h = currentHouse(); const t2 = typeInfo(d.newroom); const same = h.rooms.filter(r => r.type === d.newroom).length; const r = { id: uid('ro'), name: t2[1] + (same ? ' ' + (same + 1) : ''), type: d.newroom, notes: '', photos: [], items: [], scan: null }; h.rooms.push(r); save(); closeModal(); S.roomId = r.id; S.photoIdx = 0; alo('addRoom'); return go('room'); }
  if (d.asin) return call('link:product', d.asin);
  if (d.link) return call('link:open', d.link);
  if (d.copy) { navigator.clipboard.writeText(d.copy); return toast('Copied'); }
  if (d.plan) { S.data.settings.plan = d.plan; save(); if ($('#obPlans')) { $('#obPlans').innerHTML = ['claude', 'chatgpt', 'gemini'].map(planBox).join(''); renderTop(); return; } return render(); }
  if (d.tab) { S.invTab = d.tab; return render(); }
  if (d.edit) return productForm(prodById(d.edit), false);
  if (d.delprod) { const p = prodById(d.delprod); const inUse = S.data.houses.some(h => h.rooms.some(r => (r.items || []).some(i => i.productId === p.id))); if (!confirm(inUse ? `${p.name} is on a room list. Delete it from the catalog and from those lists?` : `Delete ${p.name}?`)) return; const ed = S.data.catalogEdits; if (p.source === 'user') ed.added = ed.added.filter(x => x.id !== p.id); else ed.deleted.push(p.id); if (inUse) S.data.houses.forEach(h => h.rooms.forEach(r => { r.items = (r.items || []).filter(i => i.productId !== p.id); })); await save(); await refreshCatalog(); return render(); }
  if (d.openroom) { S.roomId = d.openroom; S.photoIdx = 0; return go('room'); }
  if (d.editcust) return customerForm(S.data.customers.find(c => c.id === d.editcust), false);
  if (d.openhouse) { S.data.currentHouseId = d.openhouse; save(); return go('house'); }
  if (d.newhouse) { const n = prompt('House name or address'); if (!n) return; const h = { id: uid('ho'), name: n.trim(), address: n.trim(), customerId: d.newhouse, rooms: [], created: new Date().toISOString() }; S.data.houses.push(h); S.data.currentHouseId = h.id; save(); return go('house'); }
  if (d.status) { const h = currentHouse(); h.proposal = { ...(h.proposal || {}), status: d.status }; save(); return render(); }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.units != null) { const r = room(); r.items[+t.dataset.units].units = Math.max(1, parseInt(t.value, 10) || 1); save(); return render(); }
  if (t.dataset.inst) { const [rid, i] = t.dataset.inst.split(':'); const r = currentHouse().rooms.find(x => x.id === rid); r.items[+i].installed = t.checked; save(); if (r.items.every(x => x.installed)) alo('roomDone', 'dance'); return render(); }
  if (t.id === 'roomName' || t.id === 'roomType' || t.id === 'roomNotes') { const r = room(); r.name = $('#roomName').value.trim() || r.name; r.type = $('#roomType').value; r.notes = $('#roomNotes').value; save(); if (t.id !== 'roomNotes') render(); }
  if (t.id === 'effort') { S.data.settings.effort = t.value; save(); render(); }
  if (t.id === 'markup') { const m = Math.max(0, parseFloat(t.value) || 0); $('#markupHint').textContent = `100% = double. A $10.00 item sells for ${money(10 * (1 + m / 100))}.`; }
});
document.addEventListener('input', e => { if (e.target.id === 'invSearch') { S.invSearch = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#invSearch'); el.focus(); el.setSelectionRange(pos, pos); } });

function afterRender() {
  const ba = $('#ba');
  if (ba) {
    const set = e => { const b = ba.getBoundingClientRect(); S.baPos = Math.max(0, Math.min(100, (e.clientX - b.left) / b.width * 100)); ba.style.setProperty('--pos', S.baPos + '%'); };
    ba.onpointerdown = e => { if (e.target.closest('.pin')) return; ba.setPointerCapture(e.pointerId); ba.classList.add('drag'); set(e); };
    ba.onpointermove = e => { if (ba.classList.contains('drag')) set(e); };
    ba.onpointerup = ba.onpointercancel = () => ba.classList.remove('drag');
  }
  // remember each photo's shape so the stage, the marks and the after picture line up exactly
  document.querySelectorAll('img[data-measure]').forEach(img => {
    const fix = () => { const r = room(); const ph = r && r.photos.find(p => p.id === img.dataset.measure); if (ph && img.naturalWidth && (ph.w !== img.naturalWidth || ph.h !== img.naturalHeight)) { ph.w = img.naturalWidth; ph.h = img.naturalHeight; save(); render(); } };
    if (img.complete) fix(); else img.onload = fix;
  });
  const sm = $('#showMarks'); if (sm) sm.onchange = () => { S.showMarks = sm.checked; render(); };
  const drop = $('#drop');
  if (drop) {
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = async e => { e.preventDefault(); drop.classList.remove('over'); const paths = [...e.dataTransfer.files].map(f => window.bp.filePath(f)).filter(Boolean); if (paths.length) addPhotos(room(), await call('photos:addPaths', paths)); };
  }
}
$('#aloImg').onclick = () => alo('poke', 'dance');

// ---------- start ----------
(async () => {
  const init = await call('app:init');
  Object.assign(S, { data: init.data, catalog: init.catalog, plans: init.plans, vendor: init.vendorUnlocked, version: init.version, platform: init.platform, stripeKeySaved: init.stripeKeySaved, installedWith: init.installedWith });
  window.bp.onPhonePhoto(d => {
    const h = S.data.houses.find(x => x.id === d.houseId); const r = h && h.rooms.find(x => x.id === d.roomId);
    if (r && !r.photos.some(p => p.id === d.photo.id)) r.photos.push(d.photo);
    const c = $('#phoneCount'); if (c) { S.phoneCount = (S.phoneCount || 0) + 1; c.textContent = `${S.phoneCount} photo${S.phoneCount === 1 ? '' : 's'} received`; }
    if (!$('#modal').classList.contains('hidden') && $('#phoneCount')) return;
    render();
  });
  window.__bp = S; // for the self-test
  render();
  if (!S.data.houses.filter(h => !h.customerId).length && !S.vendor) onboarding(); else alo('hello');
})();


// ---------- Phone photos (QR code) ----------
async function phoneModal() {
  const h = currentHouse();
  if (!h || !h.rooms.length) return toast('Add a room first, then take its photos with your phone.', true);
  modal(`<h2>Take room photos with your phone</h2><p class="sub" id="phoneMsg"><span class="spinner dark"></span> Getting ready...</p>`, true);
  try {
    const info = await call('phone:start');
    S.phoneCount = 0;
    modal(`<div class="phone-modal"><img class="qr" src="${esc(info.qr)}" alt="QR code">
      <div><h2>Scan with your phone or iPad</h2>
      <ol class="guide"><li>Open the camera on your phone and point it at the code.</li><li>Tap the link, pick the room, then press <b>Take photos</b>.</li><li>Photos show up here right away. Then press <b>Scan room</b>.</li></ol>
      <p class="small">Your phone has to be on the same Wi-Fi as this computer. If Windows asks about the network, choose <b>Allow</b> for private networks.</p>
      <p class="small">Or type this on the phone: <span class="mono">${esc(info.url)}</span></p>
      <p><b id="phoneCount">Waiting for photos...</b></p>
      <div class="row"><div class="spacer"></div><button class="btn primary" id="phoneDone">Done</button></div></div></div>`, true);
    $('#phoneDone').onclick = () => { call('phone:stop'); closeModal(); render(); };
  } catch (e) {
    modal(`<h2>Phone photos</h2><p>${esc(e.message)}</p><div class="row"><div class="spacer"></div><button class="btn" id="phoneDone">Close</button></div>`, true);
    $('#phoneDone').onclick = () => closeModal();
  }
}

// ---------- Alo chat ----------
S.chat = [];
function houseContext() {
  const h = currentHouse();
  if (!h) return 'No house yet.';
  const rooms = h.rooms.map(r => {
    const items = (r.items || []).map(i => { const p = prodById(i.productId); return p ? `${p.name} x${i.units}${i.installed ? ' (installed)' : ''}` : ''; }).filter(Boolean);
    return `- ${r.name} (${r.type}): ${r.photos.length} photos, ${r.scan ? 'scanned' : 'not scanned yet'}${items.length ? '; list: ' + items.join(', ') : ''}`;
  });
  return `House: ${h.name}${S.vendor ? ' (PRO vendor area is unlocked)' : ' (free version, PRO is locked)'}\nHouses saved: ${S.data.houses.length}\n${rooms.join('\n') || 'No rooms yet.'}`;
}
function toggleChat() {
  let box = $('#chat');
  if (box) { box.remove(); return; }
  box = document.createElement('div'); box.id = 'chat'; box.className = 'chat';
  box.innerHTML = `<div class="chat-head"><img src="assets/alo.png" alt=""><b>Ask Alo</b><div class="spacer"></div><button class="btn ghost" id="chatX" title="Close">✕</button></div>
    <div class="chat-log" id="chatLog"></div>
    <form class="chat-form" id="chatForm"><input id="chatIn" placeholder="Ask about baby-proofing or the app" autocomplete="off"><button class="btn primary" id="chatGo">Send</button></form>`;
  document.body.appendChild(box);
  $('#chatX').onclick = () => box.remove();
  drawChat();
  if (!S.chat.length) addMsg('alo', 'Hi! Ask me anything about baby-proofing, your list, or how to install something.');
  $('#chatForm').onsubmit = async e => {
    e.preventDefault();
    const text = $('#chatIn').value.trim(); if (!text || S.busy.chat) return;
    $('#chatIn').value = ''; addMsg('user', text);
    S.busy.chat = true; $('#chatGo').disabled = true; addMsg('alo', '…', true);
    try {
      const r = await call('alo:chat', S.chat.filter(m => !m.pending).map(m => ({ role: m.role, text: m.text })), houseContext());
      S.chat = S.chat.filter(m => !m.pending); addMsg('alo', r.text || 'Hmm, I lost my words. Try again?');
    } catch (err) { S.chat = S.chat.filter(m => !m.pending); addMsg('alo', err.message); }
    S.busy.chat = false; if ($('#chatGo')) $('#chatGo').disabled = false;
  };
  $('#chatIn').focus();
}
function addMsg(role, text, pending) { S.chat.push({ role, text, pending: !!pending }); drawChat(); }
function drawChat() {
  const log = $('#chatLog'); if (!log) return;
  log.textContent = '';
  for (const m of S.chat) { const d = document.createElement('div'); d.className = 'msg ' + (m.role === 'user' ? 'me' : 'bot') + (m.pending ? ' pending' : ''); if (m.role === 'user') d.textContent = m.text; else d.innerHTML = richText(m.text); log.appendChild(d); }
  log.scrollTop = log.scrollHeight;
}


// ---------- before & after gallery (house report) ----------
function beforeAfterGallery(h) {
  const pairs = [];
  for (const r of h.rooms) for (const p of r.photos) { const a = r.makeovers && r.makeovers[p.id]; if (a) pairs.push({ r, p, a }); }
  if (!pairs.length) return '';
  return `<h2>Before and after</h2><div class="ba-grid">${pairs.map(({ r, p, a }) => `<div class="card ba-card" data-openroom="${r.id}"><div class="ba-mini"><img src="${photoUrl(p.file)}" alt="Before"><img src="${photoUrl(a.file)}" alt="After"></div><div class="row" style="padding:10px 4px 0"><b>${esc(r.name)}</b><div class="spacer"></div><span class="small">Before · After</span></div></div>`).join('')}</div>`;
}
