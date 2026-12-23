// Phone photos: the desktop app opens a small web page on the home Wi-Fi only while the QR window is
// open. The parent scans the QR code with a phone or iPad, picks a room, takes photos with the camera,
// and the photos land in that room on the computer. The AI still runs on the computer, on the plan
// the app was installed with.
//
// Safety: the page answers only on this computer's local network address, only with the long random
// key that is inside the QR code, takes only JPEG photos up to 15 MB each, and closes itself after
// 30 minutes or when the QR window closes. Nothing goes to the internet.
const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 15 * 1024 * 1024;
const IDLE_MS = 30 * 60 * 1000;

function lanAddress() {
  const all = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      if (/^169\.254\./.test(a.address)) continue;
      all.push({ name, address: a.address });
    }
  }
  const rank = a => (/^192\.168\./.test(a.address) ? 0 : /^10\./.test(a.address) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 2 : 3)
    + (/vethernet|virtual|vmware|vbox|docker|wsl|tailscale|zerotier|hamachi/i.test(a.name) ? 10 : 0);
  all.sort((a, b) => rank(a) - rank(b));
  return all[0] ? all[0].address : null;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

class PhoneServer {
  // rooms(): [{id, name}] for the current house. onPhoto(roomId, jpegBuffer) saves it and returns the room name.
  constructor({ rooms, onPhoto, pagePath }) {
    this.rooms = rooms;
    this.onPhoto = onPhoto;
    this.pagePath = pagePath;
    this.server = null;
    this.key = null;
    this.timer = null;
  }

  get running() { return !!this.server; }

  async start() {
    if (this.server) return this.info();
    const host = lanAddress();
    if (!host) throw new Error('This computer is not on a Wi-Fi or home network, so the phone can\'t reach it. Connect to your home Wi-Fi and try again.');
    this.key = crypto.randomBytes(18).toString('base64url');
    this.host = host;
    this.server = http.createServer((req, res) => this.handle(req, res).catch(() => { try { res.writeHead(500); res.end(); } catch {} }));
    this.server.requestTimeout = 120000;
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, host, resolve);
    });
    this.port = this.server.address().port;
    this.touch();
    return this.info();
  }

  info() { return { url: `http://${this.host}:${this.port}/p/${this.key}`, host: this.host, port: this.port }; }

  touch() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.stop(), IDLE_MS);
  }

  stop() {
    clearTimeout(this.timer);
    if (this.server) { try { this.server.close(); this.server.closeAllConnections?.(); } catch {} }
    this.server = null; this.key = null;
  }

  async handle(req, res) {
    const u = new URL(req.url, 'http://x');
    const parts = u.pathname.split('/').filter(Boolean);
    const ok = parts[0] === 'p' && parts[1] && this.key && parts[1].length === this.key.length
      && crypto.timingSafeEqual(Buffer.from(parts[1]), Buffer.from(this.key));
    if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    this.touch();
    const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    if (req.method === 'GET' && parts.length === 2) {
      const html = fs.readFileSync(this.pagePath, 'utf8');
      res.writeHead(200, { ...head, 'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; img-src 'self' blob: data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" });
      return res.end(html);
    }
    if (req.method === 'GET' && parts[2] === 'rooms') {
      res.writeHead(200, { ...head, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(this.rooms().map(r => ({ id: r.id, name: r.name, photos: r.photos || 0 }))));
    }
    if (req.method === 'GET' && parts[2] === 'alo.png') {
      res.writeHead(200, { ...head, 'Content-Type': 'image/png' });
      return res.end(fs.readFileSync(path.join(path.dirname(this.pagePath), 'assets', 'alo.png')));
    }
    if (req.method === 'POST' && parts[2] === 'upload') {
      const roomId = u.searchParams.get('room');
      if (!this.rooms().some(r => r.id === roomId)) { res.writeHead(400, head); return res.end('Unknown room'); }
      if (!/^image\/jpeg$/i.test(req.headers['content-type'] || '')) { res.writeHead(415, head); return res.end('JPEG only'); }
      const chunks = []; let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > MAX_BYTES) { res.writeHead(413, head); res.end('Too big'); req.destroy(); return; }
        chunks.push(c);
      }
      const buf = Buffer.concat(chunks);
      if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) { res.writeHead(415, head); return res.end('Not a JPEG'); }
      const name = await this.onPhoto(roomId, buf);
      res.writeHead(200, { ...head, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, room: esc(name || '') }));
    }
    res.writeHead(404, head); res.end('Not found');
  }
}

module.exports = { PhoneServer, lanAddress };
