const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vibeAPI', {
  getInitialState: () => ipcRenderer.invoke('app:get-initial-state'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  mediaControl: (action) => ipcRenderer.send('media:control', action),
  getWindowBounds: () => ipcRenderer.invoke('window:get-bounds'),
  moveWindow: (x, y) => ipcRenderer.send('window:move', { x, y }),
  saveWindowPosition: () => ipcRenderer.send('window:save-position'),
  setIgnoreMouse: (ignore) => ipcRenderer.send('window:set-ignore-mouse', Boolean(ignore)),
  showContextMenu: () => ipcRenderer.send('window:show-context-menu'),
  notifyReady: () => ipcRenderer.send('app:ready'),

  onMediaUpdate: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('media:update', handler);
    return () => ipcRenderer.removeListener('media:update', handler);
  },
  onGenreUpdate: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('genre:update', handler);
    return () => ipcRenderer.removeListener('genre:update', handler);
  },
  onSettingsUpdate: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('settings:update', handler);
    return () => ipcRenderer.removeListener('settings:update', handler);
  },
});
