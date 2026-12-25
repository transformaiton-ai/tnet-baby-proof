// Email drafts for proposals. Baby Proof never sends anything: it opens a finished draft, with the PDF
// attached, in the vendor's own mail program, and the vendor presses Send there.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const EMAIL = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;
const oneLine = s => String(s || '').replace(/[\r\n\t]+/g, ' ').trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function clean({ to, subject, text }) {
  to = oneLine(to); subject = oneLine(subject).slice(0, 200); text = String(text || '').replace(/\r\n?/g, '\n').slice(0, 20000);
  if (!EMAIL.test(to)) throw new Error('Please type the customer\'s email address, like name@example.com.');
  if (!subject) throw new Error('Please type a subject.');
  if (!text.trim()) throw new Error('The message is empty.');
  return { to, subject, text };
}

function safeFileName(name) {
  const n = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 100);
  return n || 'Proposal';
}

function toHtml(text) {
  const body = esc(text).replace(/https:\/\/[^\s<]+/g, u => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>');
  return `<html><body style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1d1d1f">${body}</body></html>`;
}

const b64 = data => Buffer.from(data).toString('base64').replace(/.{76}/g, '$&\r\n');
// Non-English letters in headers, split so no encoded word is too long (RFC 2047).
function header(s) {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const words = []; let cur = '';
  for (const ch of s) { if (Buffer.byteLength(cur + ch) > 42) { words.push(cur); cur = ''; } cur += ch; }
  words.push(cur);
  return words.map(w => `=?UTF-8?B?${Buffer.from(w).toString('base64')}?=`).join('\r\n ');
}

// An .eml file marked as unsent: mail programs open it as a draft that is ready to send.
function buildEml(mail, pdf, fileName) {
  const { to, subject, text } = clean(mail);
  const mix = 'mix_' + crypto.randomBytes(12).toString('hex'); const alt = 'alt_' + crypto.randomBytes(12).toString('hex');
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return [
    'X-Unsent: 1', `To: ${to}`, `Subject: ${header(subject)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${mix}"`, '',
    `--${mix}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '',
    `--${alt}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text),
    `--${alt}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(toHtml(text)),
    `--${alt}--`, '',
    `--${mix}`, `Content-Type: application/pdf; name="${ascii}"`, 'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`, '', b64(pdf),
    `--${mix}--`, '',
  ].join('\r\n');
}

function gmailUrl(mail) {
  const { to, subject, text } = clean(mail);
  const u = new URL('https://mail.google.com/mail/');
  for (const [k, v] of [['view', 'cm'], ['fs', '1'], ['to', to], ['su', subject], ['body', text]]) u.searchParams.set(k, v);
  return u.toString();
}

// Windows with the classic Outlook program: ask Outlook itself for a new message window. The script is
// fixed; the texts travel in a file, so nothing the vendor types is ever run as a command.
const OUTLOOK_PS = `
$ErrorActionPreference = 'Stop'
$m = Get-Content -LiteralPath $env:BABYPROOF_MAIL -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not (Test-Path 'Registry::HKEY_CLASSES_ROOT\\Outlook.Application\\CLSID')) { exit 3 }
$profiles = Get-ChildItem 'HKCU:\\Software\\Microsoft\\Office\\*\\Outlook\\Profiles' -ErrorAction SilentlyContinue
if (-not $profiles) { exit 4 }
$o = New-Object -ComObject Outlook.Application
$i = $o.CreateItem(0)
$i.To = $m.to
$i.Subject = $m.subject
$i.HTMLBody = $m.html
[void]$i.Attachments.Add($m.pdf)
if ($m.saveAs) { $i.SaveAs($m.saveAs, 3); $i.Close(1) } else { $i.Display() }
`;
function outlookDraft(mail, pdfPath, dir, saveAs) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const m = clean(mail);
  const file = path.join(dir, `mail-${crypto.randomBytes(6).toString('hex')}.json`);
  fs.writeFileSync(file, JSON.stringify({ to: m.to, subject: m.subject, html: toHtml(m.text), pdf: pdfPath, saveAs: saveAs || '' }));
  return new Promise(resolve => {
    const done = ok => { clearTimeout(timer); fs.rmSync(file, { force: true }); resolve(ok); };
    const ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(OUTLOOK_PS, 'utf16le').toString('base64')],
      { windowsHide: true, stdio: 'ignore', env: { ...process.env, BABYPROOF_MAIL: file } });
    const timer = setTimeout(() => { child.kill(); done(false); }, 45000);
    child.on('error', () => done(false));
    child.on('exit', code => done(code === 0));
  });
}

module.exports = { clean, safeFileName, toHtml, buildEml, gmailUrl, outlookDraft };
