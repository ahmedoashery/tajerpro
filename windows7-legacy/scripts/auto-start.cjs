'use strict';

const cp = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const cliArgs = process.argv.slice(2);
const setupOnly = cliArgs.indexOf('--setup-only') !== -1 || process.env.TAJIRPRO_SETUP_ONLY === '1';
const forceDev = cliArgs.indexOf('--dev') !== -1 || process.env.TAJIRPRO_DEV === '1';
const noBrowser = setupOnly || cliArgs.indexOf('--server-only') !== -1 || cliArgs.indexOf('--no-browser') !== -1 || process.env.TAJIRPRO_NO_BROWSER === '1';
const preferredPort = Number(process.env.PORT || 3000);
let activePort = preferredPort;
let appUrl = 'http://127.0.0.1:' + activePort;
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const lockPath = path.join(rootDir, 'data', '.tajirpro-launcher.lock');
const serverLockPath = path.join(rootDir, 'data', '.tajirpro-server.lock');

function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

function probeHealth(targetUrl) {
  return new Promise(function (resolve) {
    const req = http.get(targetUrl + '/api/health', function (res) {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(false);
        return;
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', function (chunk) {
        if (raw.length < 4096) raw += chunk;
      });
      res.on('end', function () {
        try {
          const parsed = JSON.parse(raw);
          resolve(Boolean(parsed && parsed.healthy === true && typeof parsed.storeName === 'string'));
        } catch (e) {
          resolve(false);
        }
      });
    });
    req.on('error', function () {
      resolve(false);
    });
    req.setTimeout(1400, function () {
      req.destroy();
      resolve(false);
    });
  });
}

function probeRootHtml(targetUrl) {
  return new Promise(function (resolve) {
    const req = http.get(targetUrl + '/', function (res) {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', function () {
      resolve(false);
    });
    req.setTimeout(15000, function () {
      req.destroy();
      resolve(false);
    });
  });
}

function isPortAvailable(portToTest) {
  return new Promise(function (resolve) {
    const srv = net.createServer();
    srv.once('error', function () {
      resolve(false);
    });
    srv.once('listening', function () {
      srv.close(function () {
        resolve(true);
      });
    });
    srv.listen(portToTest, '127.0.0.1');
  });
}

function readServerLockPort() {
  try {
    if (!fs.existsSync(serverLockPath)) return 0;
    const parsed = JSON.parse(fs.readFileSync(serverLockPath, 'utf8'));
    if (parsed && typeof parsed.port === 'number' && parsed.pid && isPidAlive(parsed.pid)) {
      return parsed.port;
    }
  } catch (e) {}
  return 0;
}

async function resolvePortOrRunning() {
  const lockedPort = readServerLockPort();
  if (lockedPort > 0 && (await probeHealth('http://127.0.0.1:' + lockedPort))) {
    return { port: lockedPort, alreadyRunning: true };
  }
  if (await probeHealth('http://127.0.0.1:' + preferredPort)) {
    return { port: preferredPort, alreadyRunning: true };
  }
  if (await isPortAvailable(preferredPort)) {
    return { port: preferredPort, alreadyRunning: false };
  }
  for (let p = preferredPort + 1; p <= preferredPort + 40; p++) {
    if (await probeHealth('http://127.0.0.1:' + p)) {
      return { port: p, alreadyRunning: true };
    }
    if (await isPortAvailable(p)) {
      return { port: p, alreadyRunning: false };
    }
  }
  return { port: preferredPort, alreadyRunning: false };
}

function readActiveLauncherLock() {
  try {
    if (!fs.existsSync(lockPath)) return null;
    const raw = fs.readFileSync(lockPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.pid !== 'number') return null;
    if (parsed.pid === process.pid) return null;
    if (!isPidAlive(parsed.pid)) {
      try { fs.unlinkSync(lockPath); } catch (e) {}
      return null;
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function writeLauncherLock(portVal) {
  try {
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.writeFileSync(
      lockPath,
      JSON.stringify({ pid: process.pid, port: portVal, startedAt: Date.now() }),
      'utf8'
    );
  } catch (e) {}
}

function removeLauncherLock() {
  try {
    if (!fs.existsSync(lockPath)) return;
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (parsed && parsed.pid === process.pid) {
      fs.unlinkSync(lockPath);
    }
  } catch (e) {}
}

function findWin7DesktopBrowser() {
  if (isWin) {
    const pfW64 = process.env['ProgramW6432'] || 'C:\\Program Files';
    const pf = process.env['ProgramFiles'] || pfW64;
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    const candidates = [
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pfW64, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pfW64, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localApp ? path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    ].filter(Boolean);
    for (let i = 0; i < candidates.length; i++) {
      if (fs.existsSync(candidates[i])) return candidates[i];
    }
    return null;
  }
  return null;
}

function openBrowser(url) {
  if (noBrowser) return;
  try {
    const browserBin = findWin7DesktopBrowser();
    if (browserBin) {
      const profileDir = path.join(rootDir, '.runtime', 'app-profile');
      fs.mkdirSync(profileDir, { recursive: true });
      cp.spawn(
        browserBin,
        [
          '--app=' + url,
          '--user-data-dir=' + profileDir,
          '--window-size=1366,840',
          '--no-first-run',
          '--no-default-browser-check',
        ],
        { detached: true, stdio: 'ignore' }
      ).unref();
      return;
    }
    if (isWin) {
      cp.spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      cp.spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      cp.spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (e) {}
}

function waitForExistingBoot(targetUrl, maxWaitMs) {
  const end = Date.now() + maxWaitMs;
  return new Promise(function (resolve) {
    function step() {
      probeHealth(targetUrl).then(function (ok) {
        if (!ok) {
          if (Date.now() >= end || !readActiveLauncherLock()) return resolve(false);
          return setTimeout(step, 600);
        }
        probeRootHtml(targetUrl).then(function (htmlOk) {
          if (htmlOk) return resolve(true);
          if (Date.now() >= end || !readActiveLauncherLock()) return resolve(false);
          setTimeout(step, 600);
        });
      });
    }
    step();
  });
}

async function main() {
  console.log('\n==========================================================');
  console.log('  TajirPro Windows 7 Edition (Node 12/13 + SQLite WASM)');
  console.log('==========================================================\n');

  const nodeMajor = Number((process.versions.node || '0').split('.')[0] || 0);
  if (nodeMajor < 12) {
    console.error('[ERROR] Node.js v12.13+ is required (detected v' + process.versions.node + ').');
    console.error('Download Node.js v13.14.0 for Windows 7 from https://nodejs.org/dist/v13.14.0/');
    process.exit(1);
  }

  // 1. Ensure .env exists
  const envPath = path.join(rootDir, '.env');
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath);
    console.log('[1/3] Created default .env from .env.example');
  }

  // 2. Auto-install dependencies
  const nodeModulesDir = path.join(rootDir, 'node_modules');
  const viteBin = path.join(nodeModulesDir, '.bin', isWin ? 'vite.cmd' : 'vite');
  const expressDir = path.join(nodeModulesDir, 'express');
  const sqljsDir = path.join(nodeModulesDir, 'sql.js');
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  if (!fs.existsSync(nodeModulesDir) || !fs.existsSync(expressDir) || !fs.existsSync(sqljsDir) || (!fs.existsSync(viteBin) && !fs.existsSync(distIndex))) {
    console.log('[2/3] Installing Windows 7 compatible packages (first-time setup)...');
    const install = cp.spawnSync(npmCmd, ['install', '--legacy-peer-deps'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWin,
    });
    if (install.status !== 0) {
      console.error('\n[ERROR] npm install failed. Check internet connection and retry.');
      process.exit(typeof install.status === 'number' ? install.status : 1);
    }
  } else {
    console.log('[2/3] Dependencies verified.');
  }

  if (!forceDev && !fs.existsSync(distIndex) && fs.existsSync(viteBin)) {
    console.log('[AUTO-SETUP] Building Windows 7 production frontend bundle (dist/)...');
    const build = cp.spawnSync(npmCmd, ['run', 'build'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWin,
    });
    if (build.status !== 0) {
      console.warn('[WARN] Production frontend build failed; continuing with Vite dev server.');
    }
  }

  if (setupOnly) {
    console.log('[READY] Windows 7 setup complete.');
    process.exit(0);
  }

  const skipLockWait = process.env.TAJIRPRO_SKIP_LOCK_WAIT === '1' || cliArgs.indexOf('--skip-lock-wait') !== -1;
  if (!skipLockWait) {
    const activeLock = readActiveLauncherLock();
    if (activeLock && activeLock.port) {
      const lockUrl = 'http://127.0.0.1:' + activeLock.port;
      console.log('[SINGLE-INSTANCE] Another launcher (PID ' + activeLock.pid + ') is starting on ' + lockUrl + '. Waiting...');
      const ready = await waitForExistingBoot(lockUrl, 45000);
      if (ready) {
        console.log('[SINGLE-INSTANCE] Existing TajirPro server is ready at ' + lockUrl + '.');
        openBrowser(lockUrl);
        process.exit(0);
      }
    }
  }

  const resolved = await resolvePortOrRunning();
  activePort = resolved.port;
  appUrl = 'http://127.0.0.1:' + activePort;

  if (resolved.alreadyRunning) {
    console.log('[SINGLE-INSTANCE] TajirPro server is already running at ' + appUrl + '.');
    openBrowser(appUrl);
    process.exit(0);
  }

  writeLauncherLock(activePort);
  process.on('exit', removeLauncherLock);

  const useBuiltDist = !forceDev && fs.existsSync(distIndex);

  // 3. Start server & open browser automatically
  console.log('[3/3] Starting TajirPro server on ' + appUrl + ' (' + (useBuiltDist ? 'fast production build' : 'vite dev') + ') ...\n');
  const childEnv = Object.assign({}, process.env, {
    PORT: String(activePort),
    TAJIRPRO_ALLOW_EXISTING: '1',
    NODE_ENV: useBuiltDist ? 'production' : (process.env.NODE_ENV || 'development'),
  });
  const child = cp.spawn(process.execPath, [path.join(rootDir, 'server.cjs')], {
    cwd: rootDir,
    env: childEnv,
    stdio: 'inherit',
  });

  let browserOpened = noBrowser;
  const deadline = Date.now() + 150000;
  const pollTimer = setInterval(function () {
    if (browserOpened || Date.now() > deadline) {
      clearInterval(pollTimer);
      return;
    }
    probeHealth(appUrl).then(function (ok) {
      if (!ok || browserOpened) return;
      probeRootHtml(appUrl).then(function (htmlOk) {
        if (htmlOk && !browserOpened) {
          browserOpened = true;
          clearInterval(pollTimer);
          console.log('\n[READY] TajirPro Windows 7 Desktop App is live at ' + appUrl + '...\n');
          openBrowser(appUrl);
        }
      });
    });
  }, 700);

  function shutdown(signal) {
    clearInterval(pollTimer);
    removeLauncherLock();
    if (!child.killed) {
      try { child.kill(signal); } catch (e) {}
    }
    process.exit(0);
  }
  process.on('SIGINT', function () { shutdown('SIGINT'); });
  process.on('SIGTERM', function () { shutdown('SIGTERM'); });

  child.on('exit', function (code) {
    clearInterval(pollTimer);
    removeLauncherLock();
    process.exit(typeof code === 'number' ? code : 0);
  });
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
