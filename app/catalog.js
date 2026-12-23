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

// Base catalog + user's added, edited and deleted products.
function effective(base, edits) {
  const deleted = new Set(edits.deleted || []);
  const products = base.products
    .filter(p => !deleted.has(p.id))
    .map(p => (edits.edited && edits.edited[p.id]) ? { ...p, ...edits.edited[p.id], edited: true } : p);
  for (const p of edits.added || []) if (!deleted.has(p.id)) products.push(p);
  return { ...base, products };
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
function cartUrl(lines, tag) {
  const u = new URL('https://www.amazon.com/gp/aws/cart/add.html');
  lines.forEach((l, i) => {
    u.searchParams.set(`ASIN.${i + 1}`, l.asin);
    u.searchParams.set(`Quantity.${i + 1}`, String(l.qty));
  });
  if (tag) u.searchParams.set('AssociateTag', tag);
  return u.toString();
}

module.exports = { loadBase, effective, sync, asinFromUrl, withTag, cartUrl, REPO_RAW };
