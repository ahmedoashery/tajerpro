#!/usr/bin/env node
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cliArgs = process.argv.slice(2);
const setupOnly = cliArgs.includes('--setup-only') || process.env.TAJIRPRO_SETUP_ONLY === '1';
const forceDev = cliArgs.includes('--dev') || process.env.TAJIRPRO_DEV === '1';
const noBrowser = setupOnly || cliArgs.includes('--server-only') || cliArgs.includes('--no-browser') || process.env.TAJIRPRO_NO_BROWSER === '1';
const preferredPort = Number(process.env.PORT || 3000);
let activePort = preferredPort;
let appUrl = 'http://127.0.0.1:' + activePort;
const isWin = process.platform === 'win32';
const NODE_DOWNLOAD_VER = 'v22.14.0';
const lockPath = path.join(rootDir, 'data', '.tajirpro-launcher.lock');
const serverLockPath = path.join(rootDir, 'data', '.tajirpro-server.lock');

function withPrependedPath(dir, baseEnv) {
  const next = Object.assign({}, baseEnv || process.env);
  const sep = isWin ? ';' : ':';
  const current = next.PATH || next.Path || '';
  const merged = dir + (current ? sep + current : '');
  next.PATH = merged;
  if (isWin) next.Path = merged;
  return next;
}

function getPortableNodePaths() {
  const runtimeDir = path.join(rootDir, '.runtime', 'node');
  const nodeBin = isWin
    ? path.join(runtimeDir, 'node.exe')
    : path.join(runtimeDir, 'bin', 'node');
  const binDir = isWin ? runtimeDir : path.join(runtimeDir, 'bin');
  return { runtimeDir: runtimeDir, nodeBin: nodeBin, binDir: binDir };
}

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
        } catch {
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
  } catch {}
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

function ensureNode22AndRelaunch() {
  const nodeMajor = Number((process.versions.node || '0').split('.')[0] || 0);
  if (nodeMajor >= 20) return false;

  console.log('[INFO] Detected old Node.js v' + process.versions.node + ' (TajirPro requires Node.js 20+).');
  const portable = getPortableNodePaths();

  if (!fs.existsSync(portable.nodeBin)) {
    console.log('[AUTO-SETUP] Downloading portable Node.js ' + NODE_DOWNLOAD_VER + ' LTS locally (no admin rights needed)...');
    fs.mkdirSync(path.dirname(portable.runtimeDir), { recursive: true });

    if (isWin) {
      const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
      const zipName = 'node-' + NODE_DOWNLOAD_VER + '-win-' + arch;
      const url = 'https://nodejs.org/dist/' + NODE_DOWNLOAD_VER + '/' + zipName + '.zip';
      const tmpZip = path.join(rootDir, '.runtime', zipName + '.zip');
      const tmpExtract = path.join(rootDir, '.runtime', 'extract');

      const psScript = [
        "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12;",
        "$ProgressPreference = 'SilentlyContinue';",
        "Invoke-WebRequest -Uri '" + url + "' -OutFile '" + tmpZip.replace(/'/g, "''") + "' -UseBasicParsing;",
        "if (Test-Path '" + tmpExtract.replace(/'/g, "''") + "') { Remove-Item -Recurse -Force '" + tmpExtract.replace(/'/g, "''") + "' };",
        "Expand-Archive -Path '" + tmpZip.replace(/'/g, "''") + "' -DestinationPath '" + tmpExtract.replace(/'/g, "''") + "' -Force;",
        "if (Test-Path '" + portable.runtimeDir.replace(/'/g, "''") + "') { Remove-Item -Recurse -Force '" + portable.runtimeDir.replace(/'/g, "''") + "' };",
        "Move-Item -Path '" + path.join(tmpExtract, zipName).replace(/'/g, "''") + "' -Destination '" + portable.runtimeDir.replace(/'/g, "''") + "';",
        "Remove-Item -Force '" + tmpZip.replace(/'/g, "''") + "';",
        "Remove-Item -Recurse -Force '" + tmpExtract.replace(/'/g, "''") + "';"
      ].join(' ');

      const dl = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
        cwd: rootDir,
        stdio: 'inherit',
      });
      if (dl.status !== 0 || !fs.existsSync(portable.nodeBin)) {
        console.error('\n[ERROR] Automatic Node.js download failed.');
        console.error('Please install Node.js 22 LTS manually from https://nodejs.org/ and run again.');
        process.exit(1);
      }
    } else {
      const plat = process.platform === 'darwin' ? 'darwin' : 'linux';
      const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
      const tarName = 'node-' + NODE_DOWNLOAD_VER + '-' + plat + '-' + arch;
      const url = 'https://nodejs.org/dist/' + NODE_DOWNLOAD_VER + '/' + tarName + '.tar.gz';
      const cmd =
        'rm -rf "' + portable.runtimeDir + '" && mkdir -p "' + portable.runtimeDir + '" && ' +
        'curl -fsSL "' + url + '" | tar -xz --strip-components=1 -C "' + portable.runtimeDir + '"';
      const dl = spawnSync('sh', ['-c', cmd], { cwd: rootDir, stdio: 'inherit' });
      if (dl.status !== 0 || !fs.existsSync(portable.nodeBin)) {
        console.error('\n[ERROR] Automatic Node.js download failed.');
        console.error('Please install Node.js 22 LTS manually from https://nodejs.org/ and run again.');
        process.exit(1);
      }
    }
    console.log('[AUTO-SETUP] Portable Node.js ' + NODE_DOWNLOAD_VER + ' ready!\n');
  } else {
    console.log('[AUTO-SETUP] Using cached portable Node.js ' + NODE_DOWNLOAD_VER + '...\n');
  }

  const relaunch = spawnSync(
    portable.nodeBin,
    [path.join(__dirname, 'auto-start.mjs')].concat(cliArgs),
    {
      cwd: rootDir,
      env: withPrependedPath(portable.binDir, process.env),
      stdio: 'inherit',
    }
  );
  process.exit(typeof relaunch.status === 'number' ? relaunch.status : 0);
  return true;
}

function findExecutableInPath(names) {
  const pathVar = process.env.PATH || process.env.Path || '';
  const dirs = pathVar.split(isWin ? ';' : ':').filter(Boolean);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (fs.existsSync(name)) return name;
    for (let j = 0; j < dirs.length; j++) {
      const candidate = path.join(dirs[j], name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function findDesktopBrowserBinary() {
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
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    ].filter(Boolean);
    for (let i = 0; i < candidates.length; i++) {
      if (fs.existsSync(candidates[i])) return candidates[i];
    }
    return findExecutableInPath(['msedge.exe', 'chrome.exe']);
  }

  if (process.platform === 'darwin') {
    const macCandidates = [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
    for (let i = 0; i < macCandidates.length; i++) {
      if (fs.existsSync(macCandidates[i])) return macCandidates[i];
    }
    return null;
  }

  return findExecutableInPath([
    'microsoft-edge',
    'microsoft-edge-stable',
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'brave-browser',
  ]);
}

function openDesktopAppWindow(url) {
  if (noBrowser) return;
  try {
    const browserBin = findDesktopBrowserBinary();
    if (browserBin) {
      const profileDir = path.join(rootDir, '.runtime', 'app-profile');
      fs.mkdirSync(profileDir, { recursive: true });
      spawn(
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
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (e) {
    // Non-fatal in headless environment
  }
}

async function waitForExistingBoot(targetUrl, maxWaitMs) {
  const end = Date.now() + maxWaitMs;
  while (Date.now() < end) {
    if ((await probeHealth(targetUrl)) && (await probeRootHtml(targetUrl))) return true;
    if (!readActiveLauncherLock()) return false;
    await new Promise(function (r) { setTimeout(r, 500); });
  }
  return (await probeHealth(targetUrl)) && (await probeRootHtml(targetUrl));
}

function ensureSqliteNativeAddon(npmCmd) {
  const check = spawnSync(process.execPath, ['-e', "const D=require('better-sqlite3');const db=new D(':memory:');db.close();"], {
    cwd: rootDir,
    env: process.env,
    stdio: 'pipe',
  });
  if (check.status === 0) return true;
  console.log('[AUTO-SETUP] Rebuilding better-sqlite3 native module for Node.js ' + process.versions.node + '...');
  const rebuild = spawnSync(npmCmd, ['rebuild', 'better-sqlite3'], {
    cwd: rootDir,
    env: process.env,
    stdio: 'inherit',
    shell: isWin,
  });
  return rebuild.status === 0;
}

async function main() {
  console.log('\n==================================================');
  console.log('  TajirPro (تاجر برو) — Automatic Launcher');
  console.log('==================================================\n');

  if (ensureNode22AndRelaunch()) return;

  const npmCmd = isWin ? 'npm.cmd' : 'npm';

  // 1. Ensure .env exists
  const envPath = path.join(rootDir, '.env');
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath);
    console.log('[1/3] Created default .env configuration from .env.example');
  }

  // 2. Auto-install dependencies on first launch
  const nodeModulesDir = path.join(rootDir, 'node_modules');
  const tsxCli = path.join(nodeModulesDir, 'tsx', 'dist', 'cli.mjs');
  const tsxBin = path.join(nodeModulesDir, '.bin', isWin ? 'tsx.cmd' : 'tsx');
  const expressDir = path.join(nodeModulesDir, 'express');
  const sqliteDir = path.join(nodeModulesDir, 'better-sqlite3');
  const viteDir = path.join(nodeModulesDir, 'vite');
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  if (
    !fs.existsSync(nodeModulesDir) ||
    (!fs.existsSync(tsxCli) && !fs.existsSync(tsxBin)) ||
    !fs.existsSync(expressDir) ||
    !fs.existsSync(sqliteDir) ||
    (!fs.existsSync(distIndex) && !fs.existsSync(viteDir))
  ) {
    console.log('[2/3] Installing dependencies automatically (first-time setup)...');
    const install = spawnSync(npmCmd, ['install', '--include=dev', '--legacy-peer-deps'], {
      cwd: rootDir,
      env: process.env,
      stdio: 'inherit',
      shell: isWin,
    });
    if (install.status !== 0) {
      console.error('\n[ERROR] Dependency installation failed. Please check your internet connection and retry.');
      process.exit(typeof install.status === 'number' ? install.status : 1);
    }
  } else {
    console.log('[2/3] Dependencies verified.');
  }

  ensureSqliteNativeAddon(npmCmd);

  if (!forceDev && !fs.existsSync(distIndex)) {
    console.log('[AUTO-SETUP] Building fast production frontend bundle (dist/)...');
    const build = spawnSync(npmCmd, ['run', 'build'], {
      cwd: rootDir,
      env: process.env,
      stdio: 'inherit',
      shell: isWin,
    });
    if (build.status !== 0) {
      console.warn('[WARN] Production frontend build failed; continuing with Vite dev server.');
    }
  }

  if (setupOnly) {
    console.log('[READY] Setup verification complete.');
    process.exit(0);
  }

  const skipLockWait = process.env.TAJIRPRO_SKIP_LOCK_WAIT === '1' || cliArgs.includes('--skip-lock-wait');
  if (!skipLockWait) {
    const activeLock = readActiveLauncherLock();
    if (activeLock && activeLock.port) {
      const lockUrl = 'http://127.0.0.1:' + activeLock.port;
      console.log('[SINGLE-INSTANCE] Another TajirPro launcher (PID ' + activeLock.pid + ') is booting on ' + lockUrl + '. Waiting...');
      const becameReady = await waitForExistingBoot(lockUrl, 45000);
      if (becameReady) {
        console.log('[SINGLE-INSTANCE] Existing TajirPro server is ready at ' + lockUrl + '.');
        openDesktopAppWindow(lockUrl);
        process.exit(0);
      }
    }
  }

  const resolved = await resolvePortOrRunning();
  activePort = resolved.port;
  appUrl = 'http://127.0.0.1:' + activePort;

  if (resolved.alreadyRunning) {
    console.log('[SINGLE-INSTANCE] TajirPro server is already running at ' + appUrl + '.');
    openDesktopAppWindow(appUrl);
    process.exit(0);
  }

  writeLauncherLock(activePort);
  process.on('exit', removeLauncherLock);

  const useBuiltDist = !forceDev && fs.existsSync(distIndex);

  // 3. Start TajirPro Full-Stack Server & open browser once healthy
  console.log('[3/3] Starting TajirPro server on ' + appUrl + ' (' + (useBuiltDist ? 'fast production build' : 'vite dev') + ') ...\n');
  const serverEnv = Object.assign({}, process.env, {
    PORT: String(activePort),
    TAJIRPRO_ALLOW_EXISTING: '1',
    NODE_ENV: useBuiltDist ? 'production' : (process.env.NODE_ENV || 'development'),
  });

  const child = fs.existsSync(tsxCli)
    ? spawn(process.execPath, [tsxCli, path.join(rootDir, 'server.ts')], {
        cwd: rootDir,
        env: serverEnv,
        stdio: 'inherit',
      })
    : spawn(npmCmd, ['run', 'dev'], {
        cwd: rootDir,
        env: serverEnv,
        stdio: 'inherit',
        shell: isWin,
      });

  let browserOpened = noBrowser;
  const deadline = Date.now() + 150000;
  const pollTimer = setInterval(async function () {
    if (browserOpened || Date.now() > deadline) {
      clearInterval(pollTimer);
      return;
    }
    const ok = await probeHealth(appUrl);
    if (ok) {
      const htmlReady = await probeRootHtml(appUrl);
      if (htmlReady && !browserOpened) {
        browserOpened = true;
        clearInterval(pollTimer);
        console.log('\n[READY] TajirPro Desktop App is live at ' + appUrl + '...\n');
        openDesktopAppWindow(appUrl);
      }
    }
  }, 600);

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

main();
