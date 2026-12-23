// Stripe for vendors: the vendor's own restricted key, kept encrypted on this computer only
// (Electron safeStorage) and sent only to api.stripe.com. Used to make a payment link for the exact proposal total.
const fs = require('node:fs');
const path = require('node:path');

function keyFile(userDir) { return path.join(userDir, 'stripe-key.bin'); }

function saveKey(userDir, safeStorage, key) {
  key = String(key || '').trim();
  if (!/^(rk|sk)_(live|test)_[A-Za-z0-9]+$/.test(key)) throw new Error('That does not look like a Stripe key. It starts with rk_live_ or rk_test_.');
  if (key.startsWith('sk_')) throw new Error('Please use a restricted key (rk_...), not your full secret key, so the app can only make payment links.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot encrypt the key safely, so I did not save it. Use the payment link option instead.');
  fs.writeFileSync(keyFile(userDir), safeStorage.encryptString(key));
}

function loadKey(userDir, safeStorage) {
  try { return safeStorage.decryptString(fs.readFileSync(keyFile(userDir))); } catch { return null; }
}

function removeKey(userDir) { try { fs.unlinkSync(keyFile(userDir)); } catch {} }

async function call(key, method, pathName, params) {
  const body = params ? new URLSearchParams(params).toString() : undefined;
  const res = await fetch(`https://api.stripe.com/v1/${pathName}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json.error && json.error.message ? json.error.message : `Stripe answered ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

async function test(key) {
  // Needs Payment Links read; harmless list call.
  await call(key, 'GET', 'payment_links?limit=1');
  return true;
}

async function createLink(key, { name, amountCents, currency = 'usd', proposalId }) {
  const product = await call(key, 'POST', 'products', { name: name.slice(0, 240), 'metadata[proposal]': proposalId });
  const price = await call(key, 'POST', 'prices', { product: product.id, unit_amount: String(amountCents), currency });
  const link = await call(key, 'POST', 'payment_links', {
    'line_items[0][price]': price.id, 'line_items[0][quantity]': '1', 'metadata[proposal]': proposalId,
  });
  return { id: link.id, url: link.url };
}

async function isPaid(key, linkId) {
  const list = await call(key, 'GET', `checkout/sessions?payment_link=${encodeURIComponent(linkId)}&status=complete&limit=1`);
  return Array.isArray(list.data) && list.data.length > 0;
}

module.exports = { saveKey, loadKey, removeKey, test, createLink, isPaid };
