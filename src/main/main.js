const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, protocol, net, safeStorage, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { Store } = require('./store');
const catalogLib = require('./catalog');
const ai = require('./ai');
const vendor = require('./vendor');
const stripe = require('./stripe');

const APP_DIR = path.join(__dirname, '..', '..');
const TEST_MODE = process.env.BABYPROOF_TEST === '1';
if (process.env.BABYPROOF_USER_DIR) app.setPath('userData', process.env.BABYPROOF_USER_DIR);

protocol.registerSchemesAsPrivileged([{ scheme: 'bp-photo', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let win, store, amazonWin;
let vendorUnlocked = false;

function catalog() {
  const base = catalogLib.loadBase(APP_DIR, app.getPath('userData'));
  return catalogLib.effective(base, store.data.catalogEdits);
}

function planStatus() {
  const out = {};
  for (const [key, p] of Object.entries(ai.PLANS)) {
    out[key] = { label: p.label, found: !!ai.findBin(key), install: process.platform === 'win32' ? p.install : p.installMac, signIn: p.signIn, canDraw: p.canDraw };
  }
  return out;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 1040, minHeight: 700,
    title: 'TNet Baby Proof',
    icon: path.join(APP_DIR, 'assets', 'icon.png'),
    backgroundColor: '#f6f8ff',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(APP_DIR, 'src', 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); openSafe(url); } });
}

const SAFE_HOSTS = ['amazon.com', 'transformaiton.net', 'transformaiton.com', 'stripe.com', 'cpsc.gov', 'claude.ai', 'claude.com', 'chatgpt.com', 'openai.com', 'github.com', 'google.com', 'nodejs.org', 'saferproducts.gov'];
function openSafe(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return;
    if (!SAFE_HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h))) return;
    shell.openExternal(u.toString());
  } catch {}
}

// Installed-app self-check for CI: node --smoke-test prints a JSON report and exits.
async function smokeTest() {
  const report = {};
  try {
    const cat = catalog(); report.catalog = { products: cat.products.length, kinds: Object.keys(cat.kinds).length };
    const lock = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'vendor-lock.json'), 'utf8'));
    report.vendorLock = { codes: (lock.codes || [lock]).length, id: lock.id };
    const wrong = await vendor.check('definitely-not-the-code', APP_DIR); report.vendorRejectsWrongCode = !wrong.ok;
    report.plans = Object.fromEntries(Object.entries(planStatus()).map(([k, v]) => [k, v.found]));
    report.cartUrl = catalogLib.cartUrl([{ asin: 'B07KDYM2WL', qty: 2 }], '');
    report.safeStorage = safeStorage.isEncryptionAvailable();
    report.ok = report.catalog.products >= 50 && report.vendorRejectsWrongCode;
  } catch (e) { report.ok = false; report.error = e.message; }
  process.stdout.write('BABYPROOF_SMOKE ' + JSON.stringify(report) + '\n');
  try { fs.writeFileSync(path.join(app.getPath('userData'), 'smoke-test.json'), JSON.stringify(report, null, 2)); } catch {}
  app.exit(report.ok ? 0 : 1);
}

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'));
  if (process.argv.includes('--smoke-test')) return smokeTest();
  protocol.handle('bp-photo', req => {
    const file = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
    return net.fetch(pathToFileURL(store.photoPath(file)).toString());
  });
  vendorUnlocked = await vendor.stillValid(store.data.vendor.lockId, APP_DIR).catch(() => false);
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ---------- IPC ----------
const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
  try { return { ok: true, value: await fn(...args) }; } catch (err) { return { ok: false, error: err && err.message ? err.message : String(err) }; }
});

handle('app:init', () => ({
  data: store.data, catalog: catalog(), plans: planStatus(), vendorUnlocked,
  version: app.getVersion(), platform: process.platform, testMode: TEST_MODE,
  stripeKeySaved: !!stripe.loadKey(app.getPath('userData'), safeStorage),
}));

handle('data:save', data => {
  // Home owners keep one house; more need the vendor area.
  if (!vendorUnlocked && data.houses.filter(h => !h.customerId).length > 1) throw new Error('The free version is for one house. Vendors can add more.');
  store.data = data; store.save(); return true;
});

handle('plans:status', () => planStatus());
handle('ai:test', (plan, model) => ai.test(plan, model));

handle('photos:add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Add room photos', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Photos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'heic'] }] });
  if (r.canceled) return [];
  const added = [];
  for (const f of r.filePaths.slice(0, 12)) {
    try { added.push(store.addPhoto(f, nativeImage)); } catch (e) { added.push({ error: `${path.basename(f)}: ${e.message}` }); }
  }
  return added;
});
handle('photos:addPaths', paths => paths.slice(0, 12).map(f => { try { return store.addPhoto(f, nativeImage); } catch (e) { return { error: `${path.basename(f)}: ${e.message}` }; } }));
handle('photos:remove', file => { store.removePhotoFile(file); return true; });

handle('room:scan', async (houseId, roomId) => {
  const house = store.data.houses.find(h => h.id === houseId);
  const room = house && house.rooms.find(r => r.id === roomId);
  if (!room) throw new Error('Room not found.');
  if (!room.photos.length) throw new Error('Add at least one photo of the room first.');
  const plan = store.data.settings.plan;
  const model = plan === 'claude' ? store.data.settings.claudeModel : undefined;
  const result = await ai.scanRoom(plan, { room, catalog: catalog(), photoPaths: room.photos.map(p => store.photoPath(p.file)), model });
  return { ...result, at: new Date().toISOString(), plan };
});

handle('room:makeover', async (houseId, roomId, photoId) => {
  const house = store.data.houses.find(h => h.id === houseId);
  const room = house && house.rooms.find(r => r.id === roomId);
  const photo = room && room.photos.find(p => p.id === photoId);
  if (!photo) throw new Error('Photo not found.');
  const cat = catalog();
  const byId = Object.fromEntries(cat.products.map(p => [p.id, p]));
  const idx = room.photos.indexOf(photo);
  const items = ((room.scan && room.scan.hazards) || []).filter(h => h.photo === idx && byId[h.productId])
    .map(h => ({ name: byId[h.productId].name, units: h.units, where: `${h.what}, at about ${Math.round(h.x * 100)}% from the left and ${Math.round(h.y * 100)}% from the top` }));
  if (!items.length) throw new Error('This photo has no marked items yet. Scan the room first.');
  const buf = await ai.makeover(store.data.settings.plan, { photoPath: store.photoPath(photo.file), items, roomName: room.name });
  const tmp = path.join(app.getPath('temp'), `bp-after-${Date.now()}.png`);
  fs.writeFileSync(tmp, buf);
  const saved = store.addPhoto(tmp, nativeImage);
  fs.rmSync(tmp, { force: true });
  return saved;
});

// Catalog
handle('catalog:sync', async () => { await catalogLib.sync(app.getPath('userData')); return catalog(); });
handle('catalog:get', () => catalog());

handle('amazon:open', url => {
  const asin = catalogLib.asinFromUrl(url);
  if (!asin) throw new Error('I could not find a product ID in that link. Copy the link from the product page on amazon.com.');
  const clean = `https://www.amazon.com/dp/${asin}`;
  if (amazonWin && !amazonWin.isDestroyed()) amazonWin.close();
  amazonWin = new BrowserWindow({ width: 1100, height: 850, title: 'Amazon product page', parent: win, webPreferences: { partition: 'persist:amazon', contextIsolation: true, sandbox: true } });
  amazonWin.setMenuBarVisibility(false);
  amazonWin.loadURL(clean);
  return { asin, url: clean };
});

handle('amazon:read', async () => {
  if (!amazonWin || amazonWin.isDestroyed()) throw new Error('Open the product page first.');
  const page = await amazonWin.webContents.executeJavaScript(`(() => {
    const t = s => (document.querySelector(s) || {}).textContent || '';
    const img = document.querySelector('#landingImage, #imgBlkFront');
    return {
      url: location.href,
      title: t('#productTitle').trim(),
      price: (t('#corePrice_feature_div .a-offscreen') || t('#corePriceDisplay_desktop_feature_div .a-offscreen') || t('.a-price .a-offscreen')).trim(),
      image: img ? (img.getAttribute('data-old-hires') || img.src) : '',
      text: (document.querySelector('#centerCol, #ppd') || document.body).innerText.slice(0, 15000),
    };
  })()`);
  if (!page.title) throw new Error('I could not read a product on that page. If Amazon shows a check or sign-in, finish it in the window, then press Read again.');
  const asin = catalogLib.asinFromUrl(page.url) || null;
  let facts = {};
  try {
    const text = await ai.ask(store.data.settings.plan, { prompt: ai.productPagePrompt(`TITLE: ${page.title}\nPRICE: ${page.price}\n${page.text}`, catalog().kinds), model: store.data.settings.claudeModel });
    facts = ai.extractJson(text);
  } catch (e) { facts = { aiError: e.message }; }
  const priceNum = parseFloat(String(page.price).replace(/[^0-9.]/g, '')) || facts.price || null;
  return { asin, title: page.title, price: priceNum, image: page.image, facts };
});

handle('cart:open', lines => {
  const cat = catalog();
  const tag = (cat.amazon && cat.amazon.tagEnabled && cat.amazon.associateTag) || '';
  const url = catalogLib.cartUrl(lines.filter(l => /^[A-Z0-9]{10}$/.test(l.asin) && l.qty > 0), tag);
  shell.openExternal(url);
  return url;
});
handle('link:open', url => { openSafe(url); return true; });
handle('link:product', asin => {
  const cat = catalog();
  const tag = (cat.amazon && cat.amazon.tagEnabled && cat.amazon.associateTag) || '';
  openSafe(catalogLib.withTag(`https://www.amazon.com/dp/${asin}`, tag));
  return true;
});

// Vendor
handle('vendor:unlock', async code => {
  if (!code || String(code).trim().length < 4) throw new Error('Please type your vendor code.');
  const r = await vendor.check(code, APP_DIR);
  if (!r.ok) { await new Promise(res => setTimeout(res, 1500)); throw new Error('That code is not right.'); }
  vendorUnlocked = true; store.data.vendor.lockId = r.lockId; store.save();
  return true;
});
handle('vendor:lock', () => { vendorUnlocked = false; store.data.vendor.lockId = null; store.save(); return true; });

// Stripe
const ud = () => app.getPath('userData');
handle('stripe:saveKey', async key => { await stripe.test(String(key).trim()); stripe.saveKey(ud(), safeStorage, key); return true; });
handle('stripe:removeKey', () => { stripe.removeKey(ud()); return true; });
handle('stripe:createLink', async args => {
  if (!vendorUnlocked) throw new Error('Vendor area is locked.');
  const key = stripe.loadKey(ud(), safeStorage);
  if (!key) throw new Error('Add your Stripe key in Vendor settings first, or use the payment link option.');
  return stripe.createLink(key, args);
});
handle('stripe:isPaid', async linkId => {
  const key = stripe.loadKey(ud(), safeStorage);
  if (!key) throw new Error('No Stripe key saved.');
  return stripe.isPaid(key, linkId);
});

// PDF export: the renderer builds the HTML; we print it to PDF in a hidden window.
handle('pdf:save', async (html, defaultName) => {
  const r = await dialog.showSaveDialog(win, { title: 'Save PDF', defaultPath: defaultName, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const tmp = path.join(app.getPath('temp'), `bp-print-${Date.now()}.html`);
  fs.writeFileSync(tmp, html);
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await pw.loadFile(tmp);
    const pdf = await pw.webContents.printToPDF({ printBackground: true, pageSize: 'Letter', margins: { marginType: 'default' } });
    fs.writeFileSync(r.filePath, pdf);
    shell.openPath(r.filePath);
    return r.filePath;
  } finally { pw.destroy(); fs.rmSync(tmp, { force: true }); }
});
handle('html:save', async (html, defaultName) => {
  const r = await dialog.showSaveDialog(win, { title: 'Save proposal page', defaultPath: defaultName, filters: [{ name: 'Web page', extensions: ['html'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, html);
  shell.showItemInFolder(r.filePath);
  return r.filePath;
});
handle('photo:dataUrl', file => 'data:image/jpeg;base64,' + fs.readFileSync(store.photoPath(file)).toString('base64'));

// Test hook (only when BABYPROOF_TEST=1): lets the self-test inject a scan result without an AI plan.
if (TEST_MODE) {
  handle('test:setVendor', v => { vendorUnlocked = !!v; return true; });
}
