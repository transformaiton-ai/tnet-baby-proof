// Local data: one JSON file plus a photos folder in the app's user-data folder.
// Nothing here is uploaded anywhere.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'babyproof-data.json');
    this.photoDir = path.join(dir, 'photos');
    fs.mkdirSync(this.photoDir, { recursive: true });
    this.data = this.load();
  }

  defaults() {
    return {
      version: 1,
      settings: {
        plan: 'claude',          // claude | chatgpt | gemini (set by the setup command on first start)
        installedWith: null,
        effort: 'max',           // low | medium | high | xhigh | max
        markup: 100,             // percent added on top of cost (100 = double)
        consultFee: 0,
        installFee: 0,           // the vendor's installation fee
        installFeePer: 'house',  // house | room
        aloMuted: false,         // no sounds and no random jokes from Alo
        businessName: '',
        businessEmail: '',
        businessPhone: '',
        taxNote: '',
        stripeFallbackLink: '',
        onboarded: false,
      },
      vendor: { lockId: null },
      houses: [],
      customers: [],
      catalogEdits: { added: [], edited: {}, deleted: [] },
    };
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const d = this.defaults();
      return { ...d, ...raw, settings: { ...d.settings, ...(raw.settings || {}) }, vendor: { ...d.vendor, ...(raw.vendor || {}) }, catalogEdits: { ...d.catalogEdits, ...(raw.catalogEdits || {}) } };
    } catch {
      return this.defaults();
    }
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  id(prefix) { return `${prefix}_${crypto.randomBytes(6).toString('hex')}`; }

  // Copies (and shrinks) a photo into the photos folder. Returns the stored file name.
  addPhoto(srcPath, nativeImage) {
    const id = this.id('ph');
    const out = path.join(this.photoDir, id + '.jpg');
    let img = nativeImage.createFromPath(srcPath);
    if (img.isEmpty()) throw new Error('That file is not a photo I can read (use JPG, PNG or WebP).');
    const { width, height } = img.getSize();
    const max = 2048;
    if (Math.max(width, height) > max) {
      img = width >= height ? img.resize({ width: max, quality: 'best' }) : img.resize({ height: max, quality: 'best' });
    }
    fs.writeFileSync(out, img.toJPEG(88));
    return { id, file: id + '.jpg' };
  }

  photoPath(file) {
    const p = path.join(this.photoDir, path.basename(file));
    return p;
  }

  removePhotoFile(file) {
    try { fs.unlinkSync(this.photoPath(file)); } catch {}
  }
}

module.exports = { Store };
