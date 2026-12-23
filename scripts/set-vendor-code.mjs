// Sets the vendor code. Writes vendor-lock.json with a salted scrypt hash only; the code itself is never saved.
// Usage:  npm run set-vendor-code      (asks for the code; typing is hidden)
// Then commit and push vendor-lock.json. Apps read the new lock from GitHub at the next vendor login,
// and everyone who unlocked with the old code is locked out again.
import { scryptSync, randomBytes, createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import readline from 'node:readline';

const PARAMS = { N: 2 ** 17, r: 8, p: 1, keylen: 32 }; // about 0.3 s and 128 MB per try

function askHidden(q) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) rl.output.write(s); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const code = process.env.VENDOR_CODE || await askHidden('New vendor code: ');
if (!code || code.length < 4) { console.error('Code must be at least 4 characters.'); process.exit(1); }
if (!process.env.VENDOR_CODE) {
  const again = await askHidden('Type it again: ');
  if (again !== code) { console.error('The two codes are different. Nothing changed.'); process.exit(1); }
}
const salt = randomBytes(16);
const hash = scryptSync(code, salt, PARAMS.keylen, { N: PARAMS.N, r: PARAMS.r, p: PARAMS.p, maxmem: 512 * 1024 * 1024 });
const lock = {
  v: 1, algo: 'scrypt', ...PARAMS,
  salt: salt.toString('base64'), hash: hash.toString('base64'),
  id: createHash('sha256').update(salt).update(hash).digest('hex').slice(0, 16),
  set: new Date().toISOString().slice(0, 10),
  note: 'Vendor area lock. Only a salted scrypt hash of the code is stored here. Change it with: npm run set-vendor-code',
};
writeFileSync(new URL('../vendor-lock.json', import.meta.url), JSON.stringify(lock, null, 2) + '\n');
console.log(`vendor-lock.json written (lock id ${lock.id}). Commit and push it to apply the new code.`);
