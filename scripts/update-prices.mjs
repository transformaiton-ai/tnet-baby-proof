// Weekly price update for catalog/catalog.json. Runs in GitHub Actions (see .github/workflows/update-prices.yml)
// or on any computer with Node 20+:  KEEPA_KEY=... npm run update-prices
//
// Price sources, used in this order when their secrets are set:
//   1. Keepa (paid data service, keepa.com):         KEEPA_KEY
//   2. Amazon Creators API (Associates account with qualifying sales):
//                                                    CREATORS_CLIENT_ID, CREATORS_CLIENT_SECRET, ASSOCIATE_TAG
// With neither set, nothing changes and the script says so.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../app/catalog/catalog.json', import.meta.url);
const catalog = JSON.parse(readFileSync(file, 'utf8'));
const asins = [...new Set(catalog.products.map(p => p.asin).filter(a => /^[A-Z0-9]{10}$/.test(a)))];
const today = new Date().toISOString().slice(0, 10);

async function keepa(key) {
  const prices = {};
  for (let i = 0; i < asins.length; i += 100) {
    const batch = asins.slice(i, i + 100);
    const url = `https://api.keepa.com/product?key=${encodeURIComponent(key)}&domain=1&stats=1&asin=${batch.join(',')}`;
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok || json.error) throw new Error(`Keepa: ${(json.error && json.error.message) || res.status}`);
    for (const p of json.products || []) {
      const cur = (p.stats && p.stats.current) || [];
      // current[18] = Buy Box price with shipping, [0] = Amazon's own price, [1] = lowest new; cents, -1 = none.
      const cents = [cur[18], cur[0], cur[1]].find(v => typeof v === 'number' && v > 0);
      if (cents) prices[p.asin] = { price: cents / 100, title: p.title };
    }
    console.log(`Keepa: ${Object.keys(prices).length} prices so far, tokens left ${json.tokensLeft}`);
  }
  return { prices, source: 'Keepa' };
}

async function creators(id, secret, tag) {
  const tok = await fetch('https://api.amazon.com/auth/o2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: id, client_secret: secret, scope: 'creatorsapi::default' }),
  }).then(r => r.json());
  if (!tok.access_token) throw new Error('Creators API sign-in failed: ' + JSON.stringify(tok).slice(0, 200));
  const prices = {};
  for (let i = 0; i < asins.length; i += 10) {
    const res = await fetch('https://creatorsapi.amazon/catalog/v1/getItems', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok.access_token}`, 'Content-Type': 'application/json', 'x-marketplace': 'www.amazon.com' },
      body: JSON.stringify({ itemIds: asins.slice(i, i + 10), itemIdType: 'ASIN', marketplace: 'www.amazon.com', partnerTag: tag, resources: ['itemInfo.title', 'offersV2.listings.price'] }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error('Creators API: ' + JSON.stringify(json).slice(0, 300));
    for (const it of (json.itemsResult && json.itemsResult.items) || []) {
      const l = it.offersV2 && it.offersV2.listings && it.offersV2.listings[0];
      const pr = l && l.price && ((l.price.money && l.price.money.amount) ?? l.price.amount);
      if (pr) prices[it.asin] = { price: Number(pr) };
    }
    await new Promise(r => setTimeout(r, 1100)); // 1 request per second limit
  }
  return { prices, source: 'Amazon Creators API' };
}

let result;
if (process.env.KEEPA_KEY) result = await keepa(process.env.KEEPA_KEY);
else if (process.env.CREATORS_CLIENT_ID && process.env.CREATORS_CLIENT_SECRET && process.env.ASSOCIATE_TAG) result = await creators(process.env.CREATORS_CLIENT_ID, process.env.CREATORS_CLIENT_SECRET, process.env.ASSOCIATE_TAG);
else { console.log('No price source set (KEEPA_KEY, or CREATORS_CLIENT_ID + CREATORS_CLIENT_SECRET + ASSOCIATE_TAG). Nothing changed.'); process.exit(0); }

let changed = 0; const missing = [];
for (const p of catalog.products) {
  const hit = result.prices[p.asin];
  if (!hit) { missing.push(`${p.asin} ${p.name}`); continue; }
  if (Math.abs(hit.price - p.price) >= 0.01) changed++;
  p.price = Math.round(hit.price * 100) / 100;
  p.priceUpdated = today;
  p.priceSeenOn = `${result.source}, ${today}`;
}
catalog.updated = today;
writeFileSync(file, JSON.stringify(catalog, null, 2) + '\n');
console.log(`${result.source}: ${catalog.products.length - missing.length} of ${catalog.products.length} prices refreshed, ${changed} changed.`);
if (missing.length) console.log('No price found (product may be gone or out of stock; check it):\n  ' + missing.join('\n  '));
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `### Baby Proof price update ${today}\n\n${result.source}: ${changed} prices changed, ${missing.length} not found.\n\n${missing.map(m => '- ' + m).join('\n')}\n`, { flag: 'a' });
