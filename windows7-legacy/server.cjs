'use strict';

const crypto = require('crypto');
if (typeof crypto.randomUUID !== 'function') {
  crypto.randomUUID = function () {
    const b = crypto.randomBytes(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = b.toString('hex');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
}

(function installBase64UrlPolyfill() {
  let supported = false;
  try {
    supported = Buffer.isEncoding('base64url') && Buffer.from('YQ', 'base64url').toString('utf8') === 'a';
  } catch (e) {
    supported = false;
  }
  if (supported) return;

  function toBase64Url(b64) {
    return String(b64).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function fromBase64Url(str) {
    let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    const pad = s.length % 4;
    if (pad === 2) s += '==';
    else if (pad === 3) s += '=';
    else if (pad === 1) s += '===';
    return s;
  }

  const origIsEncoding = Buffer.isEncoding;
  Buffer.isEncoding = function (encoding) {
    if (typeof encoding === 'string' && encoding.toLowerCase() === 'base64url') {
      return true;
    }
    return origIsEncoding.call(Buffer, encoding);
  };

  const origBufferFrom = Buffer.from;
  Buffer.from = function (value, encodingOrOffset, length) {
    if (
      typeof value === 'string' &&
      typeof encodingOrOffset === 'string' &&
      encodingOrOffset.toLowerCase() === 'base64url'
    ) {
      return origBufferFrom.call(Buffer, fromBase64Url(value), 'base64');
    }
    if (arguments.length === 1) return origBufferFrom.call(Buffer, value);
    if (arguments.length === 2) return origBufferFrom.call(Buffer, value, encodingOrOffset);
    return origBufferFrom.call(Buffer, value, encodingOrOffset, length);
  };

  const origToString = Buffer.prototype.toString;
  Buffer.prototype.toString = function (encoding, start, end) {
    if (typeof encoding === 'string' && encoding.toLowerCase() === 'base64url') {
      const args = ['base64'];
      if (start !== undefined) args.push(start);
      if (end !== undefined) args.push(end);
      return toBase64Url(origToString.apply(this, args));
    }
    return origToString.apply(this, arguments);
  };

  function wrapDigest(instance) {
    const origDigest = instance.digest;
    instance.digest = function (encoding) {
      if (typeof encoding === 'string' && encoding.toLowerCase() === 'base64url') {
        return toBase64Url(origDigest.call(this, 'base64'));
      }
      return origDigest.apply(this, arguments);
    };
    return instance;
  }

  const origCreateHmac = crypto.createHmac;
  crypto.createHmac = function () {
    return wrapDigest(origCreateHmac.apply(crypto, arguments));
  };

  const origCreateHash = crypto.createHash;
  crypto.createHash = function () {
    return wrapDigest(origCreateHash.apply(crypto, arguments));
  };
})();

require('dotenv').config();
const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const initSqlJs = require('sql.js');

async function startServer() {
  const wasmPath = path.join(path.dirname(require.resolve('sql.js/dist/sql-wasm.js')), 'sql-wasm.wasm');
  global.__TAJIR_SQLJS__ = await initSqlJs({
    locateFile: function () {
      return wasmPath;
    },
  });

  const wsLib = require('ws');
  if (!wsLib.WebSocketServer && wsLib.Server) {
    wsLib.WebSocketServer = wsLib.Server;
  }

  const { createStoreApp } = require('./lib/server-app.cjs');
  const placeholderApp = express();
  const httpServer = http.createServer(placeholderApp);
  const ctx = createStoreApp({ httpServer: httpServer });
  const app = ctx.app;
  const scheduledReportsService = ctx.scheduledReportsService;

  httpServer.removeAllListeners('request');
  httpServer.on('request', app);

  const isProd = process.argv.indexOf('--prod') !== -1 || process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vitePkg = require('vite');
    const vite = await vitePkg.createServer({
      server: {
        middlewareMode: 'html',
        hmr: false,
      },
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', function (req, res, next) {
      if (req.path.indexOf('/api/') === 0) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  const lockPath = path.resolve(process.cwd(), 'data', '.tajirpro-server.lock');
  let schedulerWarmup = null;
  let schedulerInterval = null;

  function removeServerLock() {
    try {
      if (!fs.existsSync(lockPath)) return;
      const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (parsed && parsed.pid === process.pid) {
        fs.unlinkSync(lockPath);
      }
    } catch (e) {}
  }

  httpServer.on('error', function (err) {
    if (err && err.code === 'EADDRINUSE') {
      console.log('TajirPro Windows 7 server is already running on port ' + PORT + '.');
      try { ctx.storeDb.close(); } catch (e) {}
      process.exit(process.env.TAJIRPRO_ALLOW_EXISTING === '1' ? 0 : 1);
      return;
    }
    console.error('Server error:', err);
    process.exit(1);
  });

  httpServer.on('close', function () {
    if (schedulerWarmup) clearTimeout(schedulerWarmup);
    if (schedulerInterval) clearInterval(schedulerInterval);
    removeServerLock();
    try {
      ctx.storeDb.close();
    } catch (e) {}
  });

  process.on('exit', removeServerLock);

  process.on('SIGINT', function () {
    removeServerLock();
    httpServer.close(function () {
      process.exit(0);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', function () {
    try {
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      fs.writeFileSync(
        lockPath,
        JSON.stringify({ pid: process.pid, port: PORT, startedAt: Date.now() }),
        'utf8'
      );
    } catch (e) {}

    schedulerWarmup = setTimeout(function () {
      scheduledReportsService.tick().catch(function () {});
    }, 8000);
    schedulerInterval = setInterval(function () {
      scheduledReportsService.tick().catch(function () {});
    }, 60000);

    console.log('TajirPro Windows 7 Edition running on http://127.0.0.1:' + PORT);
  });
}

startServer().catch(function (err) {
  console.error('Failed to start TajirPro Windows 7 server:', err);
  process.exit(1);
});
