// Vendor area lock. Codes are never stored anywhere: vendor-lock.json in the repo holds only salted
// scrypt hashes (the owner's code plus one code per vendor). The app reads the newest lock from GitHub,
// so codes can be added or switched off by updating that one file (npm run vendor-codes), with the copy
// shipped in the app as a fallback. This computer remembers which code unlocked it; if that code is
// removed from the lock, the vendor area locks again at the next start.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { REPO_RAW } = require('./catalog');

async function getLock(appDir) {
  try {
    const res = await fetch(`${REPO_RAW}/app/vendor-lock.json?t=${Date.now()}`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const lock = await res.json();
      if (lock && (Array.isArray(lock.codes) || (lock.hash && lock.salt))) return lock;
    }
  } catch {}
  return JSON.parse(fs.readFileSync(path.join(appDir, 'vendor-lock.json'), 'utf8'));
}

function hashCode(code, lock) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(code).trim(), Buffer.from(lock.salt, 'base64'), lock.keylen,
      { N: lock.N, r: lock.r, p: lock.p, maxmem: 512 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)));
  });
}

const entries = lock => (Array.isArray(lock.codes) ? lock.codes : [{ ...lock, id: lock.id, label: 'owner' }]);

async function check(code, appDir) {
  const lock = await getLock(appDir);
  for (const e of entries(lock)) {
    const key = await hashCode(code, e);
    const want = Buffer.from(e.hash, 'base64');
    if (key.length === want.length && crypto.timingSafeEqual(key, want)) return { ok: true, lockId: e.id, label: e.label };
  }
  return { ok: false };
}

// Still unlocked only while the code that unlocked this computer is still in the lock.
async function stillValid(savedId, appDir) {
  if (!savedId) return false;
  try { const lock = await getLock(appDir); return entries(lock).some(e => e.id === savedId); } catch { return true; }
}

module.exports = { check, stillValid, getLock, hashCode };
