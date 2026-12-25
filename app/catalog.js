// Catalog: the starter list shipped with the app, an optional newer copy from GitHub (Sync),
// and the user's own changes on top.
const fs = require('node:fs');
const path = require('node:path');

const REPO_RAW = 'https://raw.githubusercontent.com/transformaiton-ai/tnet-baby-proof/main';

function loadBundled(appDir) {
  return JSON.parse(fs.readFileSync(path.join(appDir, 'catalog', 'catalog.json'), 'utf8'));
}

function loadBase(appDir, userDir) {
  const bundled = loadBundled(appDir);
  try {
    const synced = JSON.parse(fs.readFileSync(path.join(userDir, 'catalog-synced.json'), 'utf8'));
    if (synced && Array.isArray(synced.products) && (synced.updated || '') >= (bundled.updated || '')) return synced;
  } catch {}
  return bundled;
}

// What a vendor's customer reads instead of the product name: what it does, no brand, nothing to look up.
const CUSTOMER_NAMES = {
  gate_pressure: 'Safety gate for a doorway', gate_wide: 'Safety gate for a wide opening', gate_stairs_top: 'Safety gate for the top of the stairs',
  gate_retractable: 'Pull-out safety gate', fence: 'Safety fence', fireplace_lock: 'Fireplace door lock', outlet_plug: 'Outlet covers',
  outlet_plate: 'Self-closing outlet covers', outlet_box: 'Outlet and plug cover', power_strip: 'Power strip cover', cord_cover: 'Cord cover',
  cord_shortener: 'Cord organizer', blind_cord: 'Window blind cord protection', cabinet_magnetic: 'Hidden cabinet locks', cabinet_sliding: 'Cabinet handle locks',
  cabinet_latch: 'Cabinet and drawer locks', strap_lock: 'Appliance and door strap locks', stove_knob: 'Stove knob covers', anchor: 'Furniture and TV anchoring',
  corner: 'Corner protection', edge: 'Edge protection', knob_cover: 'Door knob covers', lever_lock: 'Door handle lock', pinch_guard: 'Door finger protection',
  hinge_guard: 'Door hinge finger protection', window_guard: 'Window fall protection', toilet_lock: 'Toilet lid lock', medicine_box: 'Locked medicine storage',
  bath_thermo: 'Bath water temperature check', smoke_co: 'Smoke and carbon monoxide alarm', kit: 'Assorted safety pieces',
};
function customerName(p, kinds) {
  return String(p.customerName || '').trim() || CUSTOMER_NAMES[p.kind] || (kinds && kinds[p.kind] && kinds[p.kind].label) || 'Safety product';
}

// Base catalog + user's added, edited and deleted products.
function effective(base, edits) {
  const deleted = new Set(edits.deleted || []);
  const products = base.products
    .filter(p => !deleted.has(p.id))
    .map(p => (edits.edited && edits.edited[p.id]) ? { ...p, ...edits.edited[p.id], edited: true } : p);
  for (const p of edits.added || []) if (!deleted.has(p.id)) products.push(p);
  return { ...base, products: products.map(p => ({ ...p, customerName: customerName(p, base.kinds) })), customerNames: CUSTOMER_NAMES };
}

async function sync(userDir) {
  const res = await fetch(`${REPO_RAW}/app/catalog/catalog.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}. Try again in a minute.`);
  const cat = await res.json();
  if (!cat || !Array.isArray(cat.products) || !cat.kinds) throw new Error('The catalog on GitHub looks broken, so I kept yours.');
  fs.writeFileSync(path.join(userDir, 'catalog-synced.json'), JSON.stringify(cat, null, 2));
  return cat;
}

function asinFromUrl(url) {
  const m = String(url || '').match(/(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|[?&]asin=|\/ASIN\/)([A-Z0-9]{10})/i);
  return m ? m[1].toUpperCase() : null;
}

function withTag(url, tag) {
  if (!tag) return url;
  const u = new URL(url);
  u.searchParams.set('tag', tag);
  return u.toString();
}

// Amazon's add-to-cart link: one link fills the cart with many items at set quantities.
// Amazon only adds the items when the link has a tag; without one it opens the cart with nothing added.
// With the affiliate tag switched off we send the neutral tag 0, which belongs to nobody and earns nothing.
function cartUrl(lines, tag) {
  const u = new URL('https://www.amazon.com/gp/aws/cart/add.html');
  lines.forEach((l, i) => {
    u.searchParams.set(`ASIN.${i + 1}`, l.asin);
    u.searchParams.set(`Quantity.${i + 1}`, String(l.qty));
  });
  if (tag) u.searchParams.set('AssociateTag', tag);
  u.searchParams.set('tag', tag || '0');
  return u.toString();
}

module.exports = { loadBase, effective, sync, asinFromUrl, withTag, cartUrl, customerName, CUSTOMER_NAMES, REPO_RAW };
