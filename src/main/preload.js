const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = async (name, ...args) => {
  const r = await ipcRenderer.invoke(name, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
contextBridge.exposeInMainWorld('bp', {
  call,
  filePath: file => webUtils.getPathForFile(file),
});
