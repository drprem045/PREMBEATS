const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('prembeatsElectron', {
  isDesktop: true,
  minimize: () => ipcRenderer.send('prembeats:minimize'),
  maximize: () => ipcRenderer.send('prembeats:maximize'),
  close: () => ipcRenderer.send('prembeats:close'),
  setAlwaysOnTop: (flag) => ipcRenderer.send('prembeats:set-always-on-top', Boolean(flag)),
  openFloatingWindow: () => ipcRenderer.send('prembeats:open-floating'),
  closeFloatingWindow: () => ipcRenderer.send('prembeats:close-floating'),
  minimizeToIsland: () => ipcRenderer.send('prembeats:minimize-to-island'),
  resizeFloatingWindow: (height) => ipcRenderer.send('prembeats:resize-floating', Number(height)),
  focusMain: () => ipcRenderer.send('prembeats:focus-main'),
  syncIslandState: (state) => ipcRenderer.send('prembeats:sync-island-state', state),
  sendIslandAction: (payload) => ipcRenderer.send('prembeats:island-action', payload),
  onIslandState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_evt, state) => callback(state);
    ipcRenderer.on('prembeats:island-state', handler);
    return () => ipcRenderer.removeListener('prembeats:island-state', handler);
  },
  onIslandAction: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('prembeats:island-action', handler);
    return () => ipcRenderer.removeListener('prembeats:island-action', handler);
  },
  onFloatingClosed: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = () => callback();
    ipcRenderer.on('prembeats:floating-closed', handler);
    return () => ipcRenderer.removeListener('prembeats:floating-closed', handler);
  },
  // PREM DOWNLOAD MANAGER secure filesystem bridge
  getDownloadConfig: () => ipcRenderer.invoke('prembeats:get-download-config'),
  selectDownloadFolder: () => ipcRenderer.invoke('prembeats:select-download-folder'),
  openDownloadFolder: (targetPath) => ipcRenderer.invoke('prembeats:open-download-folder', targetPath),
  saveDownloadedFile: (payload) => ipcRenderer.invoke('prembeats:save-downloaded-file', payload),
  deleteDownloadedFile: (localPath) => ipcRenderer.invoke('prembeats:delete-downloaded-file', localPath),
  checkFileExists: (localPath) => ipcRenderer.invoke('prembeats:check-file-exists', localPath),
  readDownloadedFile: (localPath) => ipcRenderer.invoke('prembeats:read-downloaded-file', localPath),
  getFolderStats: () => ipcRenderer.invoke('prembeats:get-folder-stats'),
  // Secure API Key Vault (Windows DPAPI via Electron safeStorage)
  vaultStatus: () => ipcRenderer.invoke('prembeats:vault-status'),
  vaultSave: (payload) => ipcRenderer.invoke('prembeats:vault-save', payload),
  vaultLoad: () => ipcRenderer.invoke('prembeats:vault-load'),
  vaultClear: (provider) => ipcRenderer.invoke('prembeats:vault-clear', provider),
});
