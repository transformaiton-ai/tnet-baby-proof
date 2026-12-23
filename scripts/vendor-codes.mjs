// Manage vendor codes. vendor-lock.json stores only salted scrypt hashes; plain codes are never written to any file.
//   npm run vendor-codes -- set-owner        set or change the owner's code (asks, typing hidden)
//   npm run vendor-codes -- add 10           make 10 new one-per-vendor codes, print them once
//   npm run vendor-codes -- list             show code ids, labels and dates (no codes)
//   npm run vendor-codes -- remove <id>      switch one vendor's code off (they are locked out at next start)
// After any change: git add app/vendor-lock.json && git commit -m "Vendor codes" && git push
import { scryptSync, randomBytes, randomInt, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import readline from 'node:readline';

const FILE = new URL('../app/vendor-lock.json', import.meta.url);
const OWNER = { N: 2 ** 17, r: 8, p: 1, keylen: 32 };  // short code: slow hash, about 0.3 s per try
const VENDOR = { N: 2 ** 14, r: 8, p: 1, keylen: 32 }; // long random code: guessing is hopeless, so a fast hash is fine
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O, 1/I/L

const load = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { v: 2, codes: [] });
const save = lock => {
  lock.v = 2; lock.note = 'Vendor area lock. Only salted scrypt hashes are stored here, never the codes. Manage with: npm run vendor-codes';
  lock.id = createHash('sha256').update(JSON.stringify(lock.codes.map(c => c.id))).digest('hex').slice(0, 16);
  writeFileSync(FILE, JSON.stringify(lock, null, 2) + '\n');
};
const entry = (code, params, label) => {
  const salt = randomBytes(16);
  const hash = scryptSync(code, salt, params.keylen, { N: params.N, r: params.r, p: params.p, maxmem: 512 * 1024 * 1024 });
  return { id: createHash('sha256').update(salt).update(hash).digest('hex').slice(0, 12), label, ...params, salt: salt.toString('base64'), hash: hash.toString('base64'), created: new Date().toISOString().slice(0, 10) };
};
const newCode = () => 'BP-' + [0, 1, 2].map(() => Array.from({ length: 4 }, () => ALPHA[randomInt(ALPHA.length)]).join('')).join('-');
function askHidden(q) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) rl.output.write(s); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const [cmd, arg] = process.argv.slice(2);
const lock = load();
if (cmd === 'set-owner') {
  const code = process.env.VENDOR_CODE || await askHidden('Owner vendor code: ');
  if (!code || code.length < 4) { console.error('At least 4 characters.'); process.exit(1); }
  if (!process.env.VENDOR_CODE && (await askHidden('Type it again: ')) !== code) { console.error('Different codes. Nothing changed.'); process.exit(1); }
  lock.codes = lock.codes.filter(c => c.label !== 'owner');
  lock.codes.unshift(entry(code, OWNER, 'owner'));
  save(lock); console.log('Owner code set. Commit and push app/vendor-lock.json.');
} else if (cmd === 'add') {
  const n = Math.min(100, Math.max(1, parseInt(arg, 10) || 1));
  const start = lock.codes.filter(c => c.label.startsWith('vendor-')).length;
  const out = [];
  for (let i = 0; i < n; i++) { const code = newCode(); const e = entry(code, VENDOR, `vendor-${String(start + i + 1).padStart(2, '0')}`); lock.codes.push(e); out.push(`${e.label}  ${code}  (id ${e.id})`); }
  save(lock);
  console.log('New vendor codes. They are shown only now; save them somewhere safe:\n' + out.join('\n'));
} else if (cmd === 'list') {
  for (const c of lock.codes) console.log(`${c.label.padEnd(10)} id ${c.id}  created ${c.created}`);
} else if (cmd === 'remove') {
  const before = lock.codes.length; lock.codes = lock.codes.filter(c => c.id !== arg && c.label !== arg);
  if (lock.codes.length === before) { console.error('No code with that id or label.'); process.exit(1); }
  save(lock); console.log('Removed. Commit and push app/vendor-lock.json.');
} else {
  console.log('Commands: set-owner | add <n> | list | remove <id or label>');
}
