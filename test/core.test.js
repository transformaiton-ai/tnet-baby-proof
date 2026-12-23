const test = require('node:test');
const assert = require('node:assert');
const cat = require('../src/main/catalog');
const ai = require('../src/main/ai');
const catalog = require('../catalog/catalog.json');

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
