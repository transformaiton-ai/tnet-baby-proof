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
test('cart link always has a tag, a neutral one when the affiliate tag is off', () => {
  const u = new URL(cat.cartUrl([{ asin: 'B07KDYM2WL', qty: 2 }], ''));
  assert.equal(u.searchParams.get('tag'), '0'); assert.equal(u.searchParams.get('AssociateTag'), null);
  assert.equal(new URL(cat.cartUrl([{ asin: 'B07KDYM2WL', qty: 2 }], 'abc-20')).searchParams.get('tag'), 'abc-20');
});
test('customers get a general name for every product, with no brand, size or number', () => {
  const list = cat.effective(catalog, { edited: { 'tuut-lever-lock': { customerName: 'My own words' } } }).products;
  for (const p of list) {
    assert.ok(p.customerName, p.id);
    if (p.id === 'tuut-lever-lock') { assert.equal(p.customerName, 'My own words'); continue; }
    assert.notEqual(p.customerName, p.name); assert.doesNotMatch(p.customerName, /\d/);
    const brand = /^(Safety Innovations|Safety 1st|Door Monkey|\S+)/i.exec(p.name)[1];
    assert.ok(!p.customerName.toLowerCase().includes(brand.toLowerCase()), p.name + ' -> ' + p.customerName);
  }
  for (const k of Object.keys(catalog.kinds)) assert.ok(cat.CUSTOMER_NAMES[k], k);
});
test('email drafts: PDF attached, unsent, and no way to add extra headers', () => {
  const mail = require('../app/mail');
  const eml = mail.buildEml({ to: 'dana@example.com', subject: 'Plan\r\nBcc: x@evil.com', text: 'Hi <b>\nhttps://buy.stripe.com/abc' }, Buffer.from('%PDF-1.4 test'), 'Oak St - proposal.pdf');
  assert.match(eml, /^X-Unsent: 1\r\n/); assert.doesNotMatch(eml, /^Bcc:/m);
  assert.match(eml, /filename="Oak St - proposal\.pdf"/); assert.ok(eml.includes(Buffer.from('%PDF-1.4 test').toString('base64')));
  assert.match(mail.toHtml('<b> https://buy.stripe.com/abc'), /&lt;b&gt; <a href="https:\/\/buy\.stripe\.com\/abc">/);
  assert.throws(() => mail.clean({ to: 'a@b.com, c@d.com', subject: 's', text: 't' }), /email address/);
  assert.throws(() => mail.clean({ to: '', subject: 's', text: 't' }), /email address/);
  assert.equal(mail.safeFileName('12 Oak St: "A/B" - proposal'), '12 Oak St A B - proposal');
  assert.equal(new URL(mail.gmailUrl({ to: 'dana@example.com', subject: 'A & B', text: 'x\ny' })).searchParams.get('body'), 'x\ny');
});
test('Alo sounds are real audio, and the yawn is long', () => {
  const s = require('../app/web/sounds.js');
  for (const n of s.names) { const a = s.samples(n); let peak = 0, sum = 0; for (const x of a) { assert.ok(Number.isFinite(x)); peak = Math.max(peak, Math.abs(x)); sum += x * x; } assert.ok(peak > 0.2 && peak <= 0.7, n + ' peak ' + peak); assert.ok(Math.sqrt(sum / a.length) > 0.01, n + ' too quiet'); }
  assert.ok(s.samples('yawn').length / s.rate > 3); assert.ok(s.samples('burp').length / s.rate < 1.5);
});
