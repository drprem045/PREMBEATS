const { app, BrowserWindow, dialog, ipcMain, safeStorage, screen, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

let mainWindow = null;
let floatingWindow = null;
let lastIslandState = null;
let serverProcess = null;
let serverUrl = null;

// Single-instance lock prevents duplicate PREMBEATS processes (8 GB RAM friendly)
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getBoundsFile() {
  return path.join(app.getPath('userData'), 'prem-island-bounds.json');
}

function loadFloatingPrefs() {
  try {
    const raw = fs.readFileSync(getBoundsFile(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      alwaysOnTop: typeof parsed.alwaysOnTop === 'boolean' ? parsed.alwaysOnTop : true,
    };
  } catch {
    return { x: undefined, y: undefined, alwaysOnTop: true };
  }
}

function saveFloatingPrefs(prefs) {
  try {
    fs.writeFileSync(getBoundsFile(), JSON.stringify(prefs, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function clampToDisplays(x, y, width, height) {
  const displays = screen.getAllDisplays();
  if (typeof x !== 'number' || typeof y !== 'number') {
    const primary = screen.getPrimaryDisplay().workArea;
    return {
      x: Math.round(primary.x + (primary.width - width) / 2),
      y: Math.round(primary.y + 24),
    };
  }
  const visible = displays.some((d) => {
    const wa = d.workArea;
    return (
      x + width > wa.x + 24 &&
      x < wa.x + wa.width - 24 &&
      y + height > wa.y + 24 &&
      y < wa.y + wa.height - 24
    );
  });
  if (visible) return { x, y };
  const primary = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.round(primary.x + (primary.width - width) / 2),
    y: Math.round(primary.y + 24),
  };
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 3000;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function waitForHealth(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve(`http://127.0.0.1:${port}`);
          return;
        }
        retry();
      });
      req.on('error', retry);
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - start >= timeoutMs) {
        reject(new Error('Local PREMBEATS backend failed to start in time.'));
      } else {
        setTimeout(poll, 200);
      }
    };
    poll();
  });
}

function resolveAppResource(...segments) {
  if (app.isPackaged) {
    const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', ...segments);
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return path.join(__dirname, '..', ...segments);
}

async function startLocalBackend() {
  if (process.env.PREMBEATS_DEV_URL) return process.env.PREMBEATS_DEV_URL;
  if (serverUrl) return serverUrl;

  const serverEntry = resolveAppResource('dist-server', 'server.cjs');
  const distDir = resolveAppResource('dist');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Bundled backend not found at ${serverEntry}`);
  }

  const port = await findFreePort();
  serverProcess = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: String(port),
      PREMBEATS_DIST_DIR: distDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  serverProcess.on('exit', () => {
    serverProcess = null;
  });

  serverUrl = await waitForHealth(port);
  return serverUrl;
}

function stopLocalBackend() {
  if (serverProcess && !serverProcess.killed) {
    try {
      serverProcess.kill();
    } catch {
      // ignore exit race
    }
    serverProcess = null;
  }
}

function resolveAppIcon() {
  const candidates = [
    resolveAppResource('dist', 'pwa-512x512.png'),
    path.join(__dirname, '../public/pwa-512x512.png'),
    resolveAppResource('dist', 'assets', 'aistudio', 'Glossy_Neon_Music_Icon__1__b23eb758.png'),
    path.join(__dirname, '../public/assets/aistudio/Glossy_Neon_Music_Icon__1__b23eb758.png'),
    resolveAppResource('dist', 'src', 'assets', 'images', 'prembeats_app_icon_1798780828630.jpg'),
    path.join(__dirname, '../src/assets/images/prembeats_app_icon_1798780828630.jpg'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow(targetUrl) {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    transparent: false,
    backgroundColor: '#050508',
    title: 'PREMBEATS — Music Beyond Boundaries',
    icon: resolveAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Allows genuine local MP3/WAV/FLAC/M4A/OGG playback to continue smoothly when minimized
      backgroundThrottling: false,
    },
  });

  if (targetUrl) {
    mainWindow.loadURL(targetUrl);
  } else {
    mainWindow.loadFile(path.join(resolveAppResource('dist'), 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.close();
    }
    mainWindow = null;
  });
}

function createFloatingWindow() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.show();
    floatingWindow.focus();
    return floatingWindow;
  }

  const prefs = loadFloatingPrefs();
  const width = 372;
  const height = 112;
  const pos = clampToDisplays(prefs.x, prefs.y, width, height);

  floatingWindow = new BrowserWindow({
    width,
    height,
    x: pos.x,
    y: pos.y,
    minWidth: 320,
    minHeight: 82,
    maxWidth: 420,
    maxHeight: 520,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: true,
    alwaysOnTop: prefs.alwaysOnTop,
    backgroundColor: '#00000000',
    title: 'PREM ISLAND',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (prefs.alwaysOnTop) {
    floatingWindow.setAlwaysOnTop(true, 'floating');
  }

  floatingWindow.loadFile(path.join(__dirname, 'floating.html'));

  const persistBounds = () => {
    if (!floatingWindow || floatingWindow.isDestroyed()) return;
    const [x, y] = floatingWindow.getPosition();
    const currentPrefs = loadFloatingPrefs();
    saveFloatingPrefs({ ...currentPrefs, x, y });
  };

  let moveTimer = null;
  floatingWindow.on('move', () => {
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(persistBounds, 250);
  });

  floatingWindow.webContents.on('did-finish-load', () => {
    if (lastIslandState && floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.webContents.send('prembeats:island-state', lastIslandState);
    }
  });

  // Closing the floating window does NOT stop playback or close the main app
  floatingWindow.on('closed', () => {
    floatingWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('prembeats:floating-closed');
    }
  });

  return floatingWindow;
}

ipcMain.on('prembeats:minimize', () => mainWindow?.minimize());
ipcMain.on('prembeats:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('prembeats:close', () => mainWindow?.close());
ipcMain.on('prembeats:set-always-on-top', (_evt, flag) => {
  const on = Boolean(flag);
  const currentPrefs = loadFloatingPrefs();
  saveFloatingPrefs({ ...currentPrefs, alwaysOnTop: on });
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.setAlwaysOnTop(on, 'floating');
  } else {
    mainWindow?.setAlwaysOnTop(on, 'floating');
  }
});

// Floating PREM ISLAND window controls (single shared playback state — zero duplicate YouTube players!)
ipcMain.on('prembeats:open-floating', () => {
  createFloatingWindow();
});
ipcMain.on('prembeats:close-floating', () => {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.close();
  }
});
ipcMain.on('prembeats:minimize-to-island', () => {
  createFloatingWindow();
  mainWindow?.minimize();
});
ipcMain.on('prembeats:resize-floating', (_evt, height) => {
  if (!floatingWindow || floatingWindow.isDestroyed()) return;
  const clamped = Math.max(82, Math.min(500, Math.round(Number(height) || 112)));
  const [w] = floatingWindow.getSize();
  floatingWindow.setSize(w, clamped, true);
});
ipcMain.on('prembeats:focus-main', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

// Relay state snapshots from Main Window -> Floating Island
ipcMain.on('prembeats:sync-island-state', (_evt, state) => {
  if (!state || typeof state !== 'object') return;
  lastIslandState = state;
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.webContents.send('prembeats:island-state', state);
  }
});

// Relay user commands from Floating Island -> Main Window
ipcMain.on('prembeats:island-action', (_evt, payload) => {
  if (!payload || typeof payload !== 'object') return;
  const allowed = new Set([
    'toggle-play',
    'prev',
    'next',
    'seek',
    'volume',
    'toggle-mute',
    'toggle-shuffle',
    'cycle-repeat',
    'play-queue-item',
    'toggle-always-on-top',
    'focus-main',
    'open-fullscreen',
  ]);
  if (!allowed.has(payload.type)) return;
  if (payload.type === 'toggle-always-on-top') {
    const prefs = loadFloatingPrefs();
    const next = !prefs.alwaysOnTop;
    saveFloatingPrefs({ ...prefs, alwaysOnTop: next });
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.setAlwaysOnTop(next, 'floating');
    }
  }
  if (payload.type === 'focus-main' || payload.type === 'open-fullscreen') {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('prembeats:island-action', payload);
  }
});

// ---------- PREM DOWNLOAD MANAGER (SAFE DESKTOP DISK STORAGE) ----------

function getDownloadConfigFile() {
  return path.join(app.getPath('userData'), 'prem-downloads-config.json');
}

function getDefaultDownloadFolder() {
  return path.join(app.getPath('documents'), 'PREMBEATS', 'Music');
}

function getDownloadFolder() {
  try {
    const raw = fs.readFileSync(getDownloadConfigFile(), 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed.folderPath === 'string' && parsed.folderPath.trim()) {
      return path.resolve(parsed.folderPath.trim());
    }
  } catch {
    // use default folder
  }
  return path.resolve(getDefaultDownloadFolder());
}

function saveDownloadFolder(folderPath) {
  const resolved = path.resolve(folderPath);
  fs.mkdirSync(resolved, { recursive: true });
  fs.writeFileSync(
    getDownloadConfigFile(),
    JSON.stringify({ folderPath: resolved }, null, 2),
    'utf8'
  );
  return resolved;
}

function sanitizeSegment(raw, fallback = 'Unknown') {
  const cleaned = String(raw || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

function resolveInsideBase(baseDir, candidatePath) {
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, candidatePath);
  if (resolved !== normalizedBase && !resolved.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return resolved;
}

function computeDirStats(dirPath, depth = 0, acc = { bytes: 0, fileCount: 0 }) {
  if (depth > 5 || acc.fileCount > 5000) return acc;
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      computeDirStats(full, depth + 1, acc);
    } else if (entry.isFile()) {
      try {
        const st = fs.statSync(full);
        acc.bytes += st.size;
        acc.fileCount += 1;
      } catch {
        // ignore unreadable entry
      }
    }
  }
  return acc;
}

ipcMain.handle('prembeats:get-download-config', async () => {
  const defaultFolderPath = path.resolve(getDefaultDownloadFolder());
  const folderPath = getDownloadFolder();
  try {
    fs.mkdirSync(folderPath, { recursive: true });
  } catch {
    // ignore mkdir race
  }
  return { folderPath, defaultFolderPath };
});

ipcMain.handle('prembeats:select-download-folder', async () => {
  const current = getDownloadFolder();
  const result = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Select PREMBEATS Offline Music Folder',
    defaultPath: current,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths?.length) {
    return { canceled: true };
  }
  const saved = saveDownloadFolder(result.filePaths[0]);
  return { canceled: false, folderPath: saved };
});

ipcMain.handle('prembeats:open-download-folder', async (_evt, targetPath) => {
  try {
    const baseDir = getDownloadFolder();
    fs.mkdirSync(baseDir, { recursive: true });
    if (typeof targetPath === 'string' && targetPath.trim()) {
      const safeTarget = resolveInsideBase(baseDir, targetPath);
      if (safeTarget && fs.existsSync(safeTarget)) {
        const st = fs.statSync(safeTarget);
        if (st.isFile()) {
          shell.showItemInFolder(safeTarget);
          return { ok: true };
        }
        await shell.openPath(safeTarget);
        return { ok: true };
      }
    }
    const err = await shell.openPath(baseDir);
    return err ? { ok: false, error: err } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Unable to open folder' };
  }
});

ipcMain.handle('prembeats:save-downloaded-file', async (_evt, payload) => {
  try {
    if (!payload || typeof payload.relativePath !== 'string' || !payload.bytes) {
      return { ok: false, error: 'Invalid download payload' };
    }
    const baseDir = getDownloadFolder();
    const parts = payload.relativePath
      .split(/[\\/]+/)
      .filter(Boolean)
      .map((p, idx, arr) => {
        if (idx === arr.length - 1) {
          const ext = path.extname(p).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 8) || '.mp3';
          const stem = sanitizeSegment(p.slice(0, p.length - path.extname(p).length), 'track');
          return `${stem}${ext.startsWith('.') ? ext : `.${ext}`}`.replace(/[. ]+$/, '');
        }
        return sanitizeSegment(p, 'Unknown').replace(/[. ]+$/, '') || 'Unknown';
      });
    if (parts.length === 0) return { ok: false, error: 'Invalid target filename' };

    const finalPath = resolveInsideBase(baseDir, path.join(...parts));
    if (!finalPath || finalPath === path.resolve(baseDir)) {
      return { ok: false, error: 'Blocked unsafe target path' };
    }

    const rawBytes = payload.bytes;
    const buffer = Buffer.isBuffer(rawBytes)
      ? rawBytes
      : ArrayBuffer.isView(rawBytes)
      ? Buffer.from(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength)
      : Buffer.from(rawBytes);

    if (!buffer || buffer.byteLength === 0) {
      return { ok: false, error: 'Downloaded audio buffer was empty.' };
    }

    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    const tempPath = `${finalPath}.part`;
    fs.writeFileSync(tempPath, buffer);
    fs.renameSync(tempPath, finalPath);
    return { ok: true, localPath: finalPath, size: buffer.byteLength };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to write file' };
  }
});

ipcMain.handle('prembeats:delete-downloaded-file', async (_evt, localPath) => {
  try {
    if (typeof localPath !== 'string' || !localPath.trim()) return { ok: false };
    const baseDir = getDownloadFolder();
    const safePath = resolveInsideBase(baseDir, localPath);
    if (!safePath || safePath === path.resolve(baseDir)) return { ok: false };
    if (fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
      // Clean up empty Artist / Album directories safely inside baseDir
      let parent = path.dirname(safePath);
      const normalizedBase = path.resolve(baseDir);
      while (parent.startsWith(normalizedBase + path.sep)) {
        const remaining = fs.readdirSync(parent);
        if (remaining.length > 0) break;
        fs.rmdirSync(parent);
        parent = path.dirname(parent);
      }
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('prembeats:check-file-exists', async (_evt, localPath) => {
  try {
    if (typeof localPath !== 'string' || !localPath.trim()) return { exists: false };
    const baseDir = getDownloadFolder();
    const safePath = resolveInsideBase(baseDir, localPath);
    if (!safePath || !fs.existsSync(safePath)) return { exists: false };
    const st = fs.statSync(safePath);
    return { exists: st.isFile() && st.size > 0, size: st.size };
  } catch {
    return { exists: false };
  }
});

ipcMain.handle('prembeats:read-downloaded-file', async (_evt, localPath) => {
  try {
    if (typeof localPath !== 'string' || !localPath.trim()) return null;
    const baseDir = getDownloadFolder();
    const safePath = resolveInsideBase(baseDir, localPath);
    if (!safePath || !fs.existsSync(safePath)) return null;
    const buf = fs.readFileSync(safePath);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
});

ipcMain.handle('prembeats:get-folder-stats', async () => {
  const folderPath = getDownloadFolder();
  fs.mkdirSync(folderPath, { recursive: true });
  const stats = computeDirStats(folderPath);
  return { ...stats, folderPath };
});

// ---------- SECURE API KEY VAULT (WINDOWS DPAPI / ELECTRON safeStorage) ----------

function getVaultFile() {
  return path.join(app.getPath('userData'), 'prem-vault.bin');
}

const ALLOWED_VAULT_KEYS = [
  'youtubeApiKey',
  'jamendoClientId',
  'spotifyClientId',
  'spotifyClientSecret',
  'openRouterApiKey',
];

function readVaultObject() {
  try {
    if (!safeStorage.isEncryptionAvailable()) return {};
    const filePath = getVaultFile();
    if (!fs.existsSync(filePath)) return {};
    const encrypted = fs.readFileSync(filePath);
    const decrypted = safeStorage.decryptString(encrypted);
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVaultObject(obj) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS encryption (Windows DPAPI) is unavailable on this system.');
  }
  const clean = {};
  for (const k of ALLOWED_VAULT_KEYS) {
    if (typeof obj[k] === 'string' && obj[k].trim()) {
      clean[k] = obj[k].trim();
    }
  }
  const encrypted = safeStorage.encryptString(JSON.stringify(clean));
  fs.writeFileSync(getVaultFile(), encrypted);
}

ipcMain.handle('prembeats:vault-status', async () => {
  const available = safeStorage.isEncryptionAvailable();
  const data = available ? readVaultObject() : {};
  return {
    encryptionAvailable: available,
    hasYoutube: Boolean(data.youtubeApiKey),
    hasJamendo: Boolean(data.jamendoClientId),
    hasSpotify: Boolean(data.spotifyClientId && data.spotifyClientSecret),
    hasOpenRouter: Boolean(data.openRouterApiKey),
  };
});

ipcMain.handle('prembeats:vault-save', async (_evt, payload) => {
  try {
    if (!payload || typeof payload !== 'object') {
      return { ok: false, error: 'Invalid vault payload' };
    }
    const existing = readVaultObject();
    for (const k of ALLOWED_VAULT_KEYS) {
      if (typeof payload[k] === 'string' && payload[k].trim()) {
        existing[k] = payload[k].trim();
      }
    }
    writeVaultObject(existing);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Vault write failed' };
  }
});

ipcMain.handle('prembeats:vault-load', async () => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return {};
    return readVaultObject();
  } catch {
    return {};
  }
});

ipcMain.handle('prembeats:vault-clear', async (_evt, provider) => {
  try {
    const existing = readVaultObject();
    if (provider === 'youtube') delete existing.youtubeApiKey;
    else if (provider === 'jamendo') delete existing.jamendoClientId;
    else if (provider === 'spotify') {
      delete existing.spotifyClientId;
      delete existing.spotifyClientSecret;
    } else if (provider === 'openrouter') delete existing.openRouterApiKey;
    else return { ok: false, error: 'Unknown provider' };
    writeVaultObject(existing);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Vault clear failed' };
  }
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  try {
    const url = await startLocalBackend();
    createWindow(url);
  } catch (err) {
    dialog.showErrorBox(
      'PREMBEATS Startup Error',
      err instanceof Error ? err.message : 'Unable to start the PREMBEATS local audio engine.'
    );
    app.quit();
    return;
  }
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const url = await startLocalBackend();
      createWindow(url);
    }
  });
});

app.on('before-quit', () => {
  stopLocalBackend();
});

app.on('window-all-closed', () => {
  stopLocalBackend();
  if (process.platform !== 'darwin') app.quit();
});
