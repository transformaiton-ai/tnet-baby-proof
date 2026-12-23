// The AI bridge. Baby Proof never asks for an API key: it runs the command-line tool of the plan the
// user already pays for (Claude Code, Codex for ChatGPT, or Gemini CLI), signed in with that plan.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PLANS = {
  claude: { label: 'Claude plan', bin: 'claude', install: 'irm https://claude.ai/install.ps1 | iex', installMac: 'curl -fsSL https://claude.ai/install.sh | bash', signIn: 'claude', canDraw: false },
  chatgpt: { label: 'ChatGPT plan', bin: 'codex', install: 'npm install -g @openai/codex', installMac: 'npm install -g @openai/codex', signIn: 'codex login', canDraw: true },
  gemini: { label: 'Gemini (Google account)', bin: 'gemini', install: 'npm install -g @google/gemini-cli', installMac: 'npm install -g @google/gemini-cli', signIn: 'gemini', canDraw: false },
};

function candidates(bin) {
  const home = os.homedir();
  const list = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    list.push(path.join(home, '.local', 'bin', `${bin}.exe`));
    list.push(path.join(local, 'Microsoft', 'WinGet', 'Links', `${bin}.exe`));
    list.push(path.join(appData, 'npm', `${bin}.cmd`));
    list.push(path.join(appData, 'npm', `${bin}.exe`));
  } else {
    list.push(path.join(home, '.local', 'bin', bin), '/opt/homebrew/bin/' + bin, '/usr/local/bin/' + bin, '/usr/bin/' + bin);
    list.push(path.join(home, '.npm-global', 'bin', bin));
  }
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    if (process.platform === 'win32') {
      for (const ext of ['.exe', '.cmd']) list.push(path.join(dir, bin + ext));
    } else list.push(path.join(dir, bin));
  }
  return list;
}

function findBin(plan) {
  const bin = PLANS[plan] && PLANS[plan].bin;
  if (!bin) return null;
  const env = process.env[`BABYPROOF_${bin.toUpperCase()}_BIN`];
  if (env && fs.existsSync(env)) return env;
  for (const c of candidates(bin)) { try { if (fs.statSync(c).isFile()) return c; } catch {} }
  return null;
}

// Windows .cmd shims can't be spawned directly; run them through cmd.exe with careful quoting.
function spawnBin(file, args, opts) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(file)) {
    const q = s => (s === '' ? '""' : /[\s"&|<>^()%!]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s);
    const line = [q(file), ...args.map(q)].join(' ');
    return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { ...opts, windowsVerbatimArguments: true });
  }
  return spawn(file, args, opts);
}

function run(file, args, { input, cwd, timeoutMs = 300000, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnBin(file, args, { cwd, env: { ...process.env, ...(env || {}) }, windowsHide: true });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('The AI took too long (over ' + Math.round(timeoutMs / 60000) + ' min). Try fewer photos or try again.')); }, timeoutMs);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, out, err }); });
    if (input != null) child.stdin.end(input); else child.stdin.end();
  });
}

function cleanEnv() {
  // Make sure the CLI uses the user's plan sign-in, never a stray API key in the environment.
  return { ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '', CLAUDECODE: '' };
}

function explainFailure(plan, res) {
  const text = (res.err + '\n' + res.out).toLowerCase();
  const p = PLANS[plan];
  if (/log ?in|sign ?in|not authenticated|unauthori[sz]ed|auth|credential|\/login/.test(text)) {
    return `Your ${p.label} is not signed in on this computer. Open a terminal, type ${p.signIn} and sign in, then try again.`;
  }
  if (/rate limit|usage limit|quota|too many requests|limit reached/.test(text)) {
    return `Your ${p.label} hit its usage limit for now. Try again later, or pick another plan in Settings.`;
  }
  const last = (res.err || res.out).trim().split('\n').slice(-3).join(' ').slice(0, 300);
  return `The ${p.label} tool stopped with an error: ${last || 'no details'}`;
}

function tempDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'babyproof-')); }

// ---------- Ask: text + photos in, text out ----------
async function ask(plan, { prompt, photos = [], model }) {
  const file = findBin(plan);
  if (!file) throw new Error(`I can't find the ${PLANS[plan].label} tool on this computer. Open Settings and follow the 2 setup steps.`);
  const dir = tempDir();
  try {
    if (plan === 'claude') {
      const content = photos.map(p => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: fs.readFileSync(p).toString('base64') } }));
      content.push({ type: 'text', text: prompt });
      const msg = JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n';
      const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
        '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--model', model || 'sonnet'];
      const res = await run(file, args, { input: msg, cwd: dir, env: cleanEnv() });
      let result = null, isError = false;
      for (const line of res.out.split('\n')) {
        try { const j = JSON.parse(line); if (j.type === 'result') { result = j.result; isError = !!j.is_error; } } catch {}
      }
      if (result == null || isError) throw new Error(explainFailure(plan, { ...res, out: res.out + (result || '') }));
      return result;
    }
    if (plan === 'chatgpt') {
      const outFile = path.join(dir, 'answer.txt');
      const args = ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--color', 'never', '--ephemeral',
        '-C', dir, '-o', outFile];
      for (const p of photos) args.push(`--image=${p}`);
      args.push('-');
      const res = await run(file, args, { input: prompt, cwd: dir, env: cleanEnv() });
      let text = '';
      try { text = fs.readFileSync(outFile, 'utf8'); } catch {}
      if (!text.trim()) throw new Error(explainFailure(plan, res));
      return text;
    }
    if (plan === 'gemini') {
      const refs = [];
      photos.forEach((p, i) => { const name = `photo${i + 1}.jpg`; fs.copyFileSync(p, path.join(dir, name)); refs.push('@' + name); });
      fs.writeFileSync(path.join(dir, 'instructions.md'), prompt);
      const short = `Follow @instructions.md exactly. ${refs.length ? 'The photos are ' + refs.join(' ') + ' in that order (photo index 0 is the first).' : ''}`;
      const args = ['-p', short, '-o', 'json', '--approval-mode', 'plan', '--skip-trust'];
      if (model) args.push('-m', model);
      const res = await run(file, args, { cwd: dir, env: cleanEnv() });
      let text = res.out;
      try { const j = JSON.parse(res.out); if (j && typeof j.response === 'string') text = j.response; } catch {}
      if (!text.trim() || res.code !== 0 && !/\{/.test(text)) throw new Error(explainFailure(plan, res));
      return text;
    }
    throw new Error('Unknown AI plan.');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function test(plan, model) {
  const t = Date.now();
  const text = await ask(plan, { prompt: 'Reply with exactly the word READY and nothing else.', model });
  if (!/ready/i.test(text)) throw new Error(`The ${PLANS[plan].label} answered, but not as expected: ${text.slice(0, 120)}`);
  return { ok: true, seconds: Math.round((Date.now() - t) / 1000) };
}

// ---------- Room scan ----------
const ROOM_HINTS = {
  kitchen: 'Check: cabinets and drawers (cleaners under the sink, knives), stove knobs, oven, fridge, dishwasher, trash can, outlets, appliance cords, sharp corners.',
  bathroom: 'Check: toilet lid, cabinets with medicine or cleaners, outlets, bath water temperature, hair tools and cords.',
  nursery: 'Check: dresser and bookcase tip-over, outlets, blind cords near the crib, window, corners, cords of monitors and lamps.',
  bedroom: 'Check: dressers and TVs that can tip, outlets, blind cords, windows above ground floor, lamp cords, corners, nightstand drawers.',
  living: 'Check: TV and furniture tip-over, outlets and power strips, cords, coffee table edges and corners, fireplace, blind cords, plants on low surfaces.',
  dining: 'Check: table corners and edges, outlets, sideboard cabinets, blind cords.',
  stairs: 'Check: top and bottom of the stairs (gates), banister gaps, outlets.',
  hallway: 'Check: openings to stairs or rooms to block, outlets, smoke alarm, doors with knobs.',
  laundry: 'Check: detergent pods and chemicals in cabinets, washer and dryer doors, outlets, cords.',
  garage: 'Check: door into the house (knob cover or lever lock), chemicals, tools, outlets.',
  office: 'Check: power strips, cords, outlets, drawers, bookcase tip-over.',
  outdoor: 'Check: doors and gates that lead outside, pool or water, outlets.',
  other: 'Check every hazard a crawling baby or toddler can reach.',
};

function compactCatalog(catalog) {
  return catalog.products.map(p => {
    const k = catalog.kinds[p.kind] || {};
    return `${p.id} | ${p.name} | kind: ${k.label || p.kind} | fixes: ${k.hazard || ''} | one pack covers ${p.packCovers || 1} | rooms: ${(p.rooms || []).join(', ')}`;
  }).join('\n');
}

function scanPrompt({ room, catalog, photoCount }) {
  return `You are a certified child-safety (baby-proofing) inspector. A parent sent ${photoCount} photo(s) of one room so a baby or toddler can live there safely.

Room: ${room.name} (type: ${room.type})
Parent's notes: ${room.notes || 'none'}
${ROOM_HINTS[room.type] || ROOM_HINTS.other}

Find every hazard a crawling baby or a toddler could reach in these photos, and fix each one ONLY with a product from this catalog (use the exact id on the left):
${compactCatalog(catalog)}

Rules:
- The photos can show the same spot from different angles. Count each real spot once (one outlet seen in two photos is 1).
- Only use a "Gate, top of stairs (screw mount)" product at the top of stairs. Never a pressure gate there.
- Prefer one product per kind of hazard in a room so the list stays simple, unless two different hazards need two kinds.
- "units" is how many spots need that product in this room (for example 5 outlets = 5). Do not count packs.
- For each spot, give the photo index (0 = first photo) and where it is in that photo as x and y from 0 to 1 (0,0 = top-left, 1,1 = bottom-right), at the center of the thing to fix.
- If something risky has no product in the catalog, add it to "advice" in plain words.
- Do not invent hazards you cannot see. If a photo is too dark or blurry, say so in "advice".

Answer with ONLY this JSON, no other text:
{"summary":"one or two plain sentences about the room","hazards":[{"photo":0,"x":0.5,"y":0.5,"what":"short name of the hazard","productId":"catalog id","units":1,"why":"short reason"}],"advice":["plain tips"]}`;
}

function extractJson(text) {
  const t = String(text || '').replace(/```(?:json)?/g, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The AI did not answer in the expected format. Please scan again.');
  return JSON.parse(t.slice(start, end + 1));
}

function validateScan(raw, catalog, photoCount) {
  const ids = new Set(catalog.products.map(p => p.id));
  const byId = Object.fromEntries(catalog.products.map(p => [p.id, p]));
  const clamp = v => Math.min(1, Math.max(0, Number(v) || 0));
  const hazards = [];
  const dropped = [];
  for (const h of Array.isArray(raw.hazards) ? raw.hazards : []) {
    if (!ids.has(h.productId)) { dropped.push(h.what || 'an item'); continue; }
    const product = byId[h.productId];
    // Safety rule enforced in code too: no pressure or retractable gates for the top of stairs.
    if (/top of (the )?stairs/i.test(`${h.what} ${h.why}`) && product.kind !== 'gate_stairs_top') {
      const safe = catalog.products.find(p => p.kind === 'gate_stairs_top');
      if (safe) h.productId = safe.id;
    }
    hazards.push({
      photo: Math.min(Math.max(0, parseInt(h.photo, 10) || 0), Math.max(0, photoCount - 1)),
      x: clamp(h.x), y: clamp(h.y),
      what: String(h.what || '').slice(0, 120),
      productId: h.productId,
      units: Math.max(1, Math.min(200, parseInt(h.units, 10) || 1)),
      why: String(h.why || '').slice(0, 300),
    });
  }
  const advice = (Array.isArray(raw.advice) ? raw.advice : []).map(a => String(a).slice(0, 300));
  if (dropped.length) advice.push(`The AI also mentioned ${dropped.join(', ')}, which no catalog product fixes yet. You can add a product for it in Inventory.`);
  return { summary: String(raw.summary || '').slice(0, 600), hazards, advice };
}

async function scanRoom(plan, { room, catalog, photoPaths, model }) {
  const prompt = scanPrompt({ room, catalog, photoCount: photoPaths.length });
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await ask(plan, { prompt: attempt ? prompt + '\n\nYour last answer was not valid JSON. Answer with ONLY the JSON object.' : prompt, photos: photoPaths, model });
    try { return validateScan(extractJson(text), catalog, photoPaths.length); } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// ---------- After picture (ChatGPT plan only, through Codex's built-in image tool) ----------
function newestImage(dirs, since) {
  let best = null;
  const walk = (d, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 4) walk(p, depth + 1);
      else if (/\.(png|jpe?g|webp)$/i.test(e.name)) {
        const t = fs.statSync(p).mtimeMs;
        if (t >= since && (!best || t > best.t)) best = { p, t };
      }
    }
  };
  for (const d of dirs) walk(d, 0);
  return best && best.p;
}

async function makeover(plan, { photoPath, items, roomName }) {
  if (plan !== 'chatgpt') throw new Error('Only a ChatGPT plan can redraw a photo without an API key. The marked photo shows where everything goes.');
  const file = findBin(plan);
  if (!file) throw new Error('I can\'t find Codex (the ChatGPT plan tool) on this computer. Open Settings for the setup steps.');
  const dir = tempDir();
  const since = Date.now() - 1000;
  try {
    const list = items.map(i => `- ${i.name} (${i.units}): ${i.where}`).join('\n');
    const prompt = `Use your image generation tool to edit the attached photo of a ${roomName}.
Keep everything exactly the same: camera angle, walls, furniture, colors, light and objects. Do not move, add or remove anything else.
Only add these baby-proofing products, installed where described, looking realistic and correctly installed:
${list}
Save the edited image as after.png in the current folder. Then reply with the word DONE.`;
    const out = path.join(dir, 'answer.txt');
    const args = ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--color', 'never', '--ephemeral',
      '--enable', 'image_generation', '-C', dir, '-o', out, `--image=${photoPath}`, '-'];
    const res = await run(file, args, { input: prompt, cwd: dir, env: cleanEnv(), timeoutMs: 420000 });
    const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
    const img = newestImage([dir, path.join(codexHome, 'generated_images')], since);
    if (!img) {
      const msg = res.code !== 0 ? explainFailure(plan, res) : 'The ChatGPT plan finished but made no picture. Your plan\'s image allowance may be used up; try again later.';
      throw new Error(msg);
    }
    const buf = fs.readFileSync(img);
    return buf;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- Read a product page the user opened (Inventory > Add by link) ----------
function productPagePrompt(pageText, kinds) {
  return `Below is the text of an Amazon product page the user opened. Pull out the product facts.
Kinds you can pick from (use the key): ${Object.entries(kinds).map(([k, v]) => `${k} = ${v.label}`).join('; ')}

Answer with ONLY this JSON: {"name":"short product name with pack size","price":12.34,"kind":"kind key","packCovers":1,"rooms":["kitchen"],"guide":["install step 1","step 2"]}
packCovers = how many spots one pack covers (a 24-pack of outlet plugs = 24). rooms use: any, kitchen, bathroom, nursery, bedroom, living, dining, stairs, hallway, laundry, garage, office, outdoor.

PAGE TEXT:
${pageText.slice(0, 12000)}`;
}

module.exports = { PLANS, findBin, ask, test, scanRoom, makeover, extractJson, productPagePrompt, validateScan, scanPrompt };
