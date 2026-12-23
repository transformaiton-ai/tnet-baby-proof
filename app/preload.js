const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = async (name, ...args) => {
  const r = await ipcRenderer.invoke(name, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
contextBridge.exposeInMainWorld('bp', {
  call,
  filePath: file => webUtils.getPathForFile(file),
  onPhonePhoto: fn => ipcRenderer.on('phone:photo', (_e, d) => fn(d)),
});

// TNet footer button: UPDATE TO LATEST. This isolated preload owns the button; page scripts never
// supply a download URL (see updater.cjs).
window.addEventListener('DOMContentLoaded', () => {
  const footer = document.querySelector('footer.tnet')
  if (!footer || footer.querySelector('#tnet-update')) return
  const button = document.createElement('button')
  button.id = 'tnet-update'
  button.type = 'button'
  button.textContent = 'UPDATE TO LATEST'
  button.title = 'Check GitHub for a newer version'
  footer.insertBefore(button, footer.lastElementChild)
  let checking = false
  async function check(manual) {
    if (checking) return
    checking = true
    const previous = button.textContent
    if (manual) { button.disabled = true; button.textContent = 'Checking…' }
    try {
      const version = await ipcRenderer.invoke('tnet:update', manual)
      button.textContent = version ? '↑ UPDATE TO ' + version : 'UPDATE TO LATEST'
      button.classList.toggle('has-update', !!version)
    } catch {
      button.textContent = previous
    } finally {
      button.disabled = false
      checking = false
    }
  }
  button.addEventListener('click', () => check(true))
  setTimeout(() => check(false), 12000)
  setInterval(() => check(false), 86400000)
})
