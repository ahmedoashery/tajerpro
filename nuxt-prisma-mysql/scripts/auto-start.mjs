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

function ensureNode22AndRelaunch() {
  const nodeMajor = Number((process.versions.node || '0').split('.')[0] || 0);
  if (nodeMajor >= 20) return false;

  console.log('[INFO] Detected old Node.js v' + process.versions.node + ' (Nuxt + Prisma requires Node.js 20+).');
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

  const relaunch = spawnSync(portable.nodeBin, [path.join(__dirname, 'auto-start.mjs')].concat(cliArgs), {
    cwd: rootDir,
    env: withPrependedPath(portable.binDir, process.env),
    stdio: 'inherit',
  });
  process.exit(typeof relaunch.status === 'number' ? relaunch.status : 0);
  return true;
}

function checkTcpPort(host, targetPort) {
  return new Promise(function (resolve) {
    const socket = net.createConnection({ host: host, port: targetPort, timeout: 1200 }, function () {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', function () { resolve(false); });
    socket.on('timeout', function () {
      socket.destroy();
      resolve(false);
    });
  });
}

function findDesktopBrowserBinary() {
  if (isWin) {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    const candidates = [
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localApp ? path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
    ].filter(Boolean);
    for (let i = 0; i < candidates.length; i++) {
      if (fs.existsSync(candidates[i])) return candidates[i];
    }
    return null;
  }
  if (process.platform === 'darwin') {
    const mac = [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ];
    for (let i = 0; i < mac.length; i++) {
      if (fs.existsSync(mac[i])) return mac[i];
    }
  }
  return null;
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
    req.on('error', function () { resolve(false); });
    req.setTimeout(1400, function () { req.destroy(); resolve(false); });
  });
}

function probeRootHtml(targetUrl) {
  return new Promise(function (resolve) {
    const req = http.get(targetUrl + '/', function (res) {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', function () { resolve(false); });
    req.setTimeout(15000, function () { req.destroy(); resolve(false); });
  });
}

function isPortAvailable(portToTest) {
  return new Promise(function (resolve) {
    const srv = net.createServer();
    srv.once('error', function () { resolve(false); });
    srv.once('listening', function () { srv.close(function () { resolve(true); }); });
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
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (!parsed || typeof parsed.pid !== 'number' || parsed.pid === process.pid) return null;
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
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, port: portVal, startedAt: Date.now() }), 'utf8');
  } catch (e) {}
}

function removeLauncherLock() {
  try {
    if (!fs.existsSync(lockPath)) return;
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (parsed && parsed.pid === process.pid) fs.unlinkSync(lockPath);
  } catch (e) {}
}

function openBrowser(url) {
  if (noBrowser) return;
  try {
    const browserBin = findDesktopBrowserBinary();
    if (browserBin) {
      spawn(
        browserBin,
        ['--app=' + url, '--window-size=1366,840'],
        { detached: true, stdio: 'ignore' }
      ).unref();
      return;
    }
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (e) {
    // ignore headless
  }
}

async function main() {
  console.log('\n==========================================================');
  console.log('  TajirPro Nuxt + Prisma + MySQL — Automatic Launcher');
  console.log('==========================================================\n');

  if (ensureNode22AndRelaunch()) return;

  const npmCmd = isWin ? 'npm.cmd' : 'npm';
  const npxCmd = isWin ? 'npx.cmd' : 'npx';
  const forceDev = cliArgs.includes('--dev') || process.env.TAJIRPRO_DEV === '1';

  // 1. Ensure .env exists
  const envPath = path.join(rootDir, '.env');
  const envExamplePath = path.join(rootDir, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath);
    console.log('[1/4] Created .env from .env.example');
  }

  // Read .env key/values minimally so Prisma & health check see DATABASE_URL
  const loadedEnv = Object.assign({}, process.env);
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = trimmed.slice(0, eqIdx).trim();
      let v = trimmed.slice(eqIdx + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!loadedEnv[k]) loadedEnv[k] = v;
    }
  }

  // 2. Auto-install dependencies
  const nodeModulesDir = path.join(rootDir, 'node_modules');
  const nuxtBin = path.join(nodeModulesDir, '.bin', isWin ? 'nuxt.cmd' : 'nuxt');
  const outputEntry = path.join(rootDir, '.output', 'server', 'index.mjs');
  if (!fs.existsSync(nodeModulesDir) || (!fs.existsSync(nuxtBin) && !fs.existsSync(outputEntry))) {
    console.log('[2/4] Installing dependencies automatically...');
    const install = spawnSync(npmCmd, ['install', '--include=dev', '--legacy-peer-deps'], {
      cwd: rootDir,
      env: loadedEnv,
      stdio: 'inherit',
      shell: isWin,
    });
    if (install.status !== 0) {
      console.error('[ERROR] npm install failed.');
      process.exit(typeof install.status === 'number' ? install.status : 1);
    }
  } else {
    console.log('[2/4] Dependencies verified.');
  }

  // 3. Ensure MySQL (via Docker if localhost:3306 is down and Docker is available) & run Prisma sync
  let dbReady = false;
  try {
    const dbUrl = loadedEnv.DATABASE_URL || '';
    const match = dbUrl.match(/mysql:\/\/[^@]+@([^:/?]+)(?::(\d+))?/i);
    const dbHost = (match && match[1]) ? match[1] : '127.0.0.1';
    const dbPort = Number((match && match[2]) ? match[2] : 3306);
    dbReady = await checkTcpPort(dbHost, dbPort);

    if (!dbReady && (dbHost === '127.0.0.1' || dbHost === 'localhost')) {
      const dockerCheck = spawnSync('docker', ['--version'], { stdio: 'ignore', shell: isWin });
      if (dockerCheck.status === 0 && fs.existsSync(path.join(rootDir, 'docker-compose.yml'))) {
        console.log('[3/4] Local MySQL not running — starting Docker MySQL 8.0 container...');
        spawnSync('docker', ['compose', 'up', '-d', 'mysql'], {
          cwd: rootDir,
          stdio: 'inherit',
          shell: isWin,
        });
        for (let i = 0; i < 30; i += 1) {
          await new Promise(function (r) { setTimeout(r, 1500); });
          if (await checkTcpPort(dbHost, dbPort)) {
            dbReady = true;
            break;
          }
        }
      }
    }
  } catch (e) {
    // Continue to Nuxt UI where user can configure MySQL visually if unavailable
  }

  console.log('[3/4] Generating Prisma client...');
  spawnSync(npxCmd, ['prisma', 'generate'], {
    cwd: rootDir,
    env: loadedEnv,
    stdio: 'inherit',
    shell: isWin,
  });

  if (dbReady) {
    console.log('[3/4] Pushing Prisma schema & seeding initial MySQL data...');
    const pushed = spawnSync(npxCmd, ['prisma', 'db', 'push'], {
      cwd: rootDir,
      env: loadedEnv,
      stdio: 'inherit',
      shell: isWin,
    });
    if (pushed.status === 0) {
      spawnSync(npmCmd, ['run', 'db:seed'], {
        cwd: rootDir,
        env: loadedEnv,
        stdio: 'inherit',
        shell: isWin,
      });
    }
  } else {
    console.log('[INFO] MySQL database is not reachable yet; Nuxt will open so you can enter MySQL credentials in the Server Config modal.');
  }

  if (setupOnly) {
    console.log('[READY] Nuxt setup complete.');
    process.exit(0);
  }

  const skipLockWait = process.env.TAJIRPRO_SKIP_LOCK_WAIT === '1' || cliArgs.includes('--skip-lock-wait');
  if (!skipLockWait) {
    const activeLock = readActiveLauncherLock();
    if (activeLock && activeLock.port) {
      const lockUrl = 'http://127.0.0.1:' + activeLock.port;
      console.log('[SINGLE-INSTANCE] Another Nuxt launcher (PID ' + activeLock.pid + ') is booting on ' + lockUrl + '. Waiting...');
      const end = Date.now() + 45000;
      while (Date.now() < end) {
        if ((await probeHealth(lockUrl)) && (await probeRootHtml(lockUrl))) {
          openBrowser(lockUrl);
          process.exit(0);
        }
        if (!readActiveLauncherLock()) break;
        await new Promise(function (r) { setTimeout(r, 600); });
      }
    }
  }

  const resolved = await resolvePortOrRunning();
  activePort = resolved.port;
  appUrl = 'http://127.0.0.1:' + activePort;

  if (resolved.alreadyRunning) {
    console.log('[SINGLE-INSTANCE] Nuxt server is already running at ' + appUrl + '.');
    openBrowser(appUrl);
    process.exit(0);
  }

  writeLauncherLock(activePort);
  process.on('exit', removeLauncherLock);

  const useBuiltOutput = !forceDev && fs.existsSync(outputEntry);

  // 4. Start Nuxt server and open browser
  console.log('[4/4] Starting Nuxt server on ' + appUrl + ' (' + (useBuiltOutput ? 'production Nitro' : 'nuxt dev') + ') ...\n');
  const childEnv = Object.assign({}, loadedEnv, {
    PORT: String(activePort),
    NITRO_PORT: String(activePort),
    HOST: '127.0.0.1',
    NITRO_HOST: '127.0.0.1',
  });
  const child = useBuiltOutput
    ? spawn(process.execPath, [outputEntry], {
        cwd: rootDir,
        env: childEnv,
        stdio: 'inherit',
      })
    : spawn(npmCmd, ['run', 'dev', '--', '--port', String(activePort), '--host', '127.0.0.1'], {
        cwd: rootDir,
        env: childEnv,
        stdio: 'inherit',
        shell: isWin,
      });

  let browserOpened = noBrowser;
  const deadline = Date.now() + 180000;
  const pollTimer = setInterval(async function () {
    if (browserOpened || Date.now() > deadline) {
      clearInterval(pollTimer);
      return;
    }
    const ok = await probeHealth(appUrl);
    if (ok && (await probeRootHtml(appUrl))) {
      browserOpened = true;
      clearInterval(pollTimer);
      console.log('\n[READY] TajirPro Nuxt is live at ' + appUrl + ' — opening browser...\n');
      openBrowser(appUrl);
    }
  }, 900);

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
