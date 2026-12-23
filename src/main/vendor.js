// Vendor area lock. The code itself is never stored anywhere: vendor-lock.json in the repo holds
// only a salted, slow scrypt hash. The app reads the newest lock from GitHub, so the owner can change
// the code by updating that one file (scripts/set-vendor-code.mjs), with the copy shipped in the app as a fallback.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { REPO_RAW } = require('./catalog');

async function getLock(appDir) {
  try {
    const res = await fetch(`${REPO_RAW}/vendor-lock.json?t=${Date.now()}`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const lock = await res.json();
      if (lock && lock.hash && lock.salt) return lock;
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

async function check(code, appDir) {
  const lock = await getLock(appDir);
  const key = await hashCode(code, lock);
  const want = Buffer.from(lock.hash, 'base64');
  const ok = key.length === want.length && crypto.timingSafeEqual(key, want);
  return { ok, lockId: lock.id };
}

// Still unlocked only while the lock hasn't changed (a new code locks everyone out again).
async function stillValid(savedLockId, appDir) {
  if (!savedLockId) return false;
  try { const lock = await getLock(appDir); return lock.id === savedLockId; } catch { return true; }
}

module.exports = { check, stillValid, getLock, hashCode };
