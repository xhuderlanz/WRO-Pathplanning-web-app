// Preload intentionally minimal: the app is a pure frontend and does not
// need Node APIs exposed to the renderer.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('wroDesktop', {
  isDesktop: true,
});
