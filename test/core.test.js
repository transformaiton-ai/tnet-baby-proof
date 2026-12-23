const test = require('node:test');
const assert = require('node:assert');
const cat = require('../app/catalog');
const ai = require('../app/ai');
const catalog = require('../app/catalog/catalog.json');

test('catalog has 50 products with valid ASINs and kinds', () => {
  assert.equal(catalog.products.length, 50);
  for (const p of catalog.products) { assert.match(p.asin, /^[A-Z0-9]{10}$/); assert.ok(catalog.kinds[p.kind], p.kind); assert.ok(p.price > 0); }
});
test('ASIN from links', () => {
  assert.equal(cat.asinFromUrl('https://www.amazon.com/Jool-Baby/dp/B071GWJX4D/ref=sr_1_3?th=1'), 'B071GWJX4D');
  assert.equal(cat.asinFromUrl('https://www.amazon.com/gp/product/B07KDYM2WL'), 'B07KDYM2WL');
  assert.equal(cat.asinFromUrl('https://example.com/x'), null);
});
test('cart link with quantities and optional tag', () => {
  const u = new URL(cat.cartUrl([{ asin: 'B07KDYM2WL', qty: 2 }, { asin: 'B071GWJX4D', qty: 1 }], 'abc-20'));
  assert.equal(u.searchParams.get('ASIN.2'), 'B071GWJX4D'); assert.equal(u.searchParams.get('Quantity.1'), '2'); assert.equal(u.searchParams.get('AssociateTag'), 'abc-20');
});
test('scan validation drops unknown products and forces a screw gate at the top of stairs', () => {
  const r = ai.validateScan({ hazards: [{ photo: 3, x: 2, y: -1, what: 'Top of stairs open', productId: 'regalo-easy-step', units: 1 }, { productId: 'nope', what: 'Pods' }] }, catalog, 2);
  assert.equal(r.hazards.length, 1); assert.equal(r.hazards[0].productId, 'cardinal-stairway-special');
  assert.equal(r.hazards[0].photo, 1); assert.equal(r.hazards[0].x, 1); assert.equal(r.hazards[0].y, 0);
  assert.ok(r.advice.some(a => a.includes('Pods')));
});
test('JSON is found inside code fences', () => { assert.deepEqual(ai.extractJson('```json\n{"a":1}\n```'), { a: 1 }); });
test('affiliate tag ships switched off', () => { assert.equal(catalog.amazon.tagEnabled, false); });

test('effort levels map to each tool', () => {
  assert.equal(ai.effortFor('claude', 'max'), 'max');
  assert.equal(ai.effortFor('chatgpt', 'max'), 'xhigh');
  assert.equal(ai.effortFor('chatgpt', 'low'), 'low');
  assert.equal(ai.effortFor('gemini', 'max'), null);
  assert.equal(ai.effortFor('claude', 'silly'), null);
});
test('errors are sorted so only a missing model or effort steps down', () => {
  assert.equal(ai.classify({ out: '', err: 'Error: model claude-opus-5-6 is not available on your plan' }), 'unsupported');
  assert.equal(ai.classify({ out: '', err: 'Please run /login' }), 'auth');
  assert.equal(ai.classify({ out: '', err: '429 rate limit reached' }), 'limit');
  assert.equal(ai.classify({ out: '', err: 'something else broke' }), 'other');
});
test('phone page needs the key and takes only JPEGs for known rooms', async t => {
  const { PhoneServer, lanAddress } = require('../app/phone');
  if (!lanAddress()) return t.skip('no network address on this machine');
  const got = [];
  const s = new PhoneServer({ pagePath: require('node:path').join(__dirname, '..', 'app', 'web', 'phone.html'), rooms: () => [{ id: 'r1', name: 'Kitchen', photos: [] }], onPhoto: async (id, buf) => { got.push([id, buf.length]); return 'Kitchen'; } });
  const info = await s.start();
  try {
    assert.equal((await fetch(info.url)).status, 200);
    assert.equal((await fetch(info.url.replace(/[^/]+$/, 'x'.repeat(24)))).status, 404);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);
    assert.equal((await fetch(info.url + '/upload?room=r1', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: jpeg })).status, 200);
    assert.equal((await fetch(info.url + '/upload?room=nope', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: jpeg })).status, 400);
    assert.equal((await fetch(info.url + '/upload?room=r1', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: Buffer.from('hello') })).status, 415);
    assert.deepEqual(got, [['r1', 104]]);
  } finally { s.stop(); }
});
test('versions match for the updater', () => {
  const m = require('../tnet.json'), pkg = require('../app/package.json');
  assert.equal(m.version, pkg.version); assert.equal(pkg.name, m.id); assert.equal(m.app, 'app');
});
