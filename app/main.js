// TNet Baby Proof: a free tool from Transformaiton.net. Runs on the shared TNet runtime that the
// setup command installs (see install.ps1 / install.sh); the AI runs on the user's own plan.
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage, protocol, net, safeStorage, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

// Work from the home folder, not the app folder: on Windows a program's working folder cannot be
// renamed, and UPDATE TO LATEST swaps the app folder.
try { process.chdir(os.homedir()); } catch {}

const tnet = require('./tnet').init({
  id: 'tnet-baby-proof',
  name: 'TNet Baby Proof',
  description: 'Baby-proof every room with your own AI plan',
  icon: { ico: path.join(__dirname, 'build', 'icon.ico'), png: path.join(__dirname, 'build', 'icon.png') },
});

const { Store } = require('./store');
const catalogLib = require('./catalog');
const ai = require('./ai');
const vendor = require('./vendor');
const stripe = require('./stripe');
const { PhoneServer } = require('./phone');
const mail = require('./mail');
const qrcode = require('./qrcode');

const APP_DIR = __dirname;
let busyCount = 0;
const busy = async fn => { busyCount++; try { return await fn(); } finally { busyCount--; } };

// The setup command records which AI assistant installed the app (claude, codex or gemini), so the app
// uses that plan from the first start. The file lives outside the app folder, so updates keep it.
function setupChoice() {
  try {
    const raw = fs.readFileSync(path.join(os.homedir(), '.transformaiton', 'config', 'tnet-baby-proof.json'), 'utf8').replace(/^\uFEFF/, '');
    const ai = String(JSON.parse(raw).ai || '').toLowerCase();
    return { claude: 'claude', codex: 'chatgpt', chatgpt: 'chatgpt', gpt: 'chatgpt', gemini: 'gemini' }[ai] || null;
  } catch { return null; }
}
const TEST_MODE = process.env.BABYPROOF_TEST === '1';
// The self-test must never open a browser or a mail program: it records what would have opened.
const opened = [];
const openExternal = url => (TEST_MODE ? void opened.push(url) : shell.openExternal(url));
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
    out[key] = { label: p.label, via: p.via, model: p.modelLabel, found: !!ai.findBin(key), install: process.platform === 'win32' ? p.install : p.installMac, signIn: p.signIn, canDraw: p.canDraw };
  }
  return out;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 1040, minHeight: 700,
    title: 'TNet Baby Proof',
    icon: path.join(APP_DIR, 'build', 'icon.png'),
    backgroundColor: '#f6f8ff',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(APP_DIR, 'web', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); openSafe(url); } });
}

const SAFE_HOSTS = ['amazon.com', 'transformaiton.net', 'transformaiton.com', 'stripe.com', 'cpsc.gov', 'claude.ai', 'claude.com', 'chatgpt.com', 'openai.com', 'github.com', 'google.com', 'nodejs.org', 'saferproducts.gov', 'healthychildren.org', 'aap.org', 'safekids.org', 'nhtsa.gov', 'cdc.gov'];
function openSafe(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return;
    if (!SAFE_HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h))) return;
    openExternal(u.toString());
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
    report.setupAi = setupChoice();
    report.version = require('./package.json').version;
    report.qr = qrDataUrl('http://192.168.1.2:5000/p/test').startsWith('data:image/gif');
    report.ok = report.catalog.products >= 50 && report.vendorRejectsWrongCode && report.qr;
  } catch (e) { report.ok = false; report.error = e.message; }
  process.stdout.write('BABYPROOF_SMOKE ' + JSON.stringify(report) + '\n');
  try { fs.writeFileSync(path.join(app.getPath('userData'), 'smoke-test.json'), JSON.stringify(report, null, 2)); } catch {}
  app.exit(report.ok ? 0 : 1);
}

if (!tnet.uninstalling && !process.argv.includes('--smoke-test') && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function qrDataUrl(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createDataURL(8, 16);
}

if (!tnet.uninstalling) app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'));
  if (process.argv.includes('--smoke-test')) return smokeTest();
  // First start after setup: use the plan of the assistant that installed the app.
  const chosen = setupChoice();
  if (chosen && store.data.settings.installedWith !== chosen) {
    store.data.settings.installedWith = chosen;
    store.data.settings.plan = chosen;
    store.save();
  }
  tnet.ensureShortcut();
  require('./updater.cjs').install(() => win, () => busyCount > 0);
  protocol.handle('bp-photo', req => {
    const file = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
    return net.fetch(pathToFileURL(store.photoPath(file)).toString());
  });
  vendorUnlocked = await vendor.stillValid(store.data.vendor.lockId, APP_DIR).catch(() => false);
  createWindow();
});
app.on('window-all-closed', () => { phone.stop(); app.quit(); });

// ---------- IPC ----------
const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => {
  try { return { ok: true, value: await fn(...args) }; } catch (err) { return { ok: false, error: err && err.message ? err.message : String(err) }; }
});

handle('app:init', () => ({
  data: store.data, catalog: catalog(), plans: planStatus(), vendorUnlocked,
  version: require('./package.json').version, platform: process.platform, testMode: TEST_MODE,
  efforts: ai.EFFORTS, installedWith: setupChoice(),
  stripeKeySaved: !!stripe.loadKey(app.getPath('userData'), safeStorage),
}));

handle('data:save', data => {
  // Home owners keep one house; more need the vendor area.
  if (!vendorUnlocked && data.houses.filter(h => !h.customerId).length > 1) throw new Error('The free version is for one house. Vendors can add more.');
  store.data = data; store.save(); return true;
});

handle('plans:status', () => planStatus());
handle('ai:test', plan => ai.test(plan));
handle('alo:chat', (history, context) => ai.chat(store.data.settings.plan, { history: Array.isArray(history) ? history : [], context: String(context || '').slice(0, 4000), effort: store.data.settings.effort }));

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
  const result = await busy(() => ai.scanRoom(plan, { room, catalog: catalog(), photoPaths: room.photos.map(p => store.photoPath(p.file)), effort: store.data.settings.effort }));
  return { ...result, at: new Date().toISOString(), plan, effort: store.data.settings.effort };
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
  const buf = await busy(() => ai.makeover(store.data.settings.plan, { photoPath: store.photoPath(photo.file), items, roomName: room.name, effort: store.data.settings.effort }));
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
    const r = await ai.askBest(store.data.settings.plan, { prompt: ai.productPagePrompt(`TITLE: ${page.title}\nPRICE: ${page.price}\n${page.text}`, catalog().kinds), effort: 'medium' });
    facts = ai.extractJson(r.text);
  } catch (e) { facts = { aiError: e.message }; }
  const priceNum = parseFloat(String(page.price).replace(/[^0-9.]/g, '')) || facts.price || null;
  return { asin, title: page.title, price: priceNum, image: page.image, facts };
});

handle('cart:open', lines => {
  const cat = catalog();
  if (!Array.isArray(lines) || !lines.length) throw new Error('There is nothing to buy yet. Scan a room first.');
  const tag = (cat.amazon && cat.amazon.tagEnabled && cat.amazon.associateTag) || '';
  const url = catalogLib.cartUrl(lines.filter(l => /^[A-Z0-9]{10}$/.test(l.asin) && l.qty > 0), tag);
  openExternal(url);
  return url;
});
handle('link:open', url => { openSafe(url); return true; });
// The PRO purchase address is fixed here; the page can't choose another one.
handle('link:mail', () => { openExternal('mailto:purchase@transformaiton.com?subject=' + encodeURIComponent('TNet Baby Proof PRO')); return true; });
handle('link:product', asin => {
  const cat = catalog();
  const tag = (cat.amazon && cat.amazon.tagEnabled && cat.amazon.associateTag) || '';
  openSafe(catalogLib.withTag(`https://www.amazon.com/dp/${asin}`, tag));
  return true;
});

// Phone photos by QR code (see phone.js)
const phone = new PhoneServer({
  pagePath: path.join(APP_DIR, 'web', 'phone.html'),
  rooms: () => {
    const h = store.data.houses.find(x => x.id === store.data.currentHouseId) || store.data.houses[0];
    return h ? h.rooms.map(r => ({ id: r.id, name: r.name, photos: r.photos.length })) : [];
  },
  onPhoto: async (roomId, buf) => {
    const h = store.data.houses.find(x => x.id === store.data.currentHouseId) || store.data.houses[0];
    const room = h && h.rooms.find(r => r.id === roomId);
    if (!room) throw new Error('Unknown room');
    if (room.photos.length >= 12) throw new Error('This room already has 12 photos.');
    const tmp = path.join(app.getPath('temp'), `bp-phone-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
    fs.writeFileSync(tmp, buf);
    let saved;
    try { saved = store.addPhoto(tmp, nativeImage); } finally { fs.rmSync(tmp, { force: true }); }
    room.photos.push(saved);
    store.save();
    if (win && !win.isDestroyed()) win.webContents.send('phone:photo', { houseId: h.id, roomId, photo: saved });
    return room.name;
  },
});
handle('phone:start', async () => { const info = await phone.start(); return { ...info, qr: qrDataUrl(info.url) }; });
handle('phone:stop', () => { phone.stop(); return true; });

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
async function htmlToPdf(html) {
  const tmp = path.join(app.getPath('temp'), `bp-print-${Date.now()}.html`);
  fs.writeFileSync(tmp, html);
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await pw.loadFile(tmp);
    return await pw.webContents.printToPDF({ printBackground: true, pageSize: 'Letter', margins: { marginType: 'default' } });
  } finally { pw.destroy(); fs.rmSync(tmp, { force: true }); }
}
handle('pdf:save', async (html, defaultName) => {
  const r = await dialog.showSaveDialog(win, { title: 'Save PDF', defaultPath: defaultName, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, await htmlToPdf(html));
  shell.openPath(r.filePath);
  return r.filePath;
});

// Email the proposal (vendors): the AI plan writes the text, the PDF is made here, and the vendor's own
// mail program opens with a finished draft. Nothing is sent by Baby Proof.
handle('email:write', async facts => {
  if (!vendorUnlocked) throw new Error('Vendor area is locked.');
  const r = await busy(() => ai.writeEmail(store.data.settings.plan, facts || {}));
  return r;
});
handle('email:draft', async ({ to, subject, text, html, fileName, via }) => {
  if (!vendorUnlocked) throw new Error('Vendor area is locked.');
  const m = mail.clean({ to, subject, text });
  const dir = path.join(app.getPath('userData'), 'proposals');
  fs.mkdirSync(dir, { recursive: true });
  const base = mail.safeFileName(fileName);
  const pdfPath = path.join(dir, base + '.pdf');
  const pdf = await busy(() => htmlToPdf(html));
  try { fs.writeFileSync(pdfPath, pdf); } catch { throw new Error('The old proposal PDF is open in another program. Close it and try again.'); }
  if (via === 'gmail') {
    openExternal(mail.gmailUrl(m));
    if (!TEST_MODE) shell.showItemInFolder(pdfPath);
    return { via: 'gmail', pdfPath };
  }
  if (!TEST_MODE && await mail.outlookDraft(m, pdfPath, app.getPath('temp'))) return { via: 'outlook', pdfPath };
  const eml = path.join(dir, base + '.eml');
  fs.writeFileSync(eml, mail.buildEml(m, pdf, base + '.pdf'));
  if (!TEST_MODE) { const err = await shell.openPath(eml); if (err) throw new Error('No mail program opened. Use the Gmail button, or set up a mail program on this computer.'); }
  return { via: 'eml', pdfPath, eml };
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
  handle('test:opened', () => opened);
  handle('test:pdf', async html => (await htmlToPdf(html)).length);
}
