// CI only: runs an installed copy's own updater (discover + stage with its real fetch), then hands off
// to its replace helper exactly as the UPDATE TO LATEST button does. Usage (ELECTRON_RUN_AS_NODE=1):
//   electron update-harness.cjs <installed app dir> <app pid> [old|new]
// old: the helper is the installed copy's updater (what v2.1.1 and earlier do); new: the staged one (v2.1.2+).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { spawn } = require('node:child_process')
const [appDir, pid, helper = 'new'] = process.argv.slice(2)
const u = require(path.join(appDir, 'updater.cjs'))
const local = JSON.parse(fs.readFileSync(path.join(appDir, 'tnet.json'), 'utf8'))
;(async () => {
  const offer = await u.discover(local)
  console.log('installed', local.version, 'offered', offer && offer.version)
  if (!offer) throw Error('No update offered')
  const root = path.join(os.homedir(), '.transformaiton', 'updates')
  fs.mkdirSync(root, { recursive: true })
  const temp = fs.mkdtempSync(path.join(root, local.id + '-'))
  fs.mkdirSync(path.join(temp, 'new'))
  await u.stage(local, offer, path.join(temp, 'new'))
  console.log('staged', temp)
  fs.copyFileSync(path.join(helper === 'old' ? appDir : path.join(temp, 'new'), 'updater.cjs'), path.join(temp, 'replace.cjs'))
  const child = spawn(process.execPath, [path.join(temp, 'replace.cjs'), '--replace', local.id, String(pid)], {
    cwd: temp, detached: true, windowsHide: true, stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  child.unref()
  fs.writeFileSync(path.join(os.tmpdir(), 'tnet-update-temp.txt'), temp)
})().catch((e) => { console.error('HARNESS FAILED:', e.message); process.exit(1) })
