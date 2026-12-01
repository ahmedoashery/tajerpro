'use strict';

const fs = require('fs');
const path = require('path');

function normalizeValue(val) {
  if (val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

function normalizeParams(args, sql) {
  if (!args || args.length === 0) return [];
  if (args.length === 1) {
    const first = args[0];
    if (Array.isArray(first)) {
      return first.map(normalizeValue);
    }
    if (first && typeof first === 'object' && !(first instanceof Uint8Array) && !Buffer.isBuffer(first)) {
      const bound = {};
      const keys = Object.keys(first);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        const v = normalizeValue(first[k]);
        if (k.startsWith('@') || k.startsWith(':') || k.startsWith('$')) {
          bound[k] = v;
        } else {
          if (sql.indexOf('@' + k) !== -1) bound['@' + k] = v;
          if (sql.indexOf(':' + k) !== -1) bound[':' + k] = v;
          if (sql.indexOf('$' + k) !== -1) bound['$' + k] = v;
          if (sql.indexOf('@' + k) === -1 && sql.indexOf(':' + k) === -1 && sql.indexOf('$' + k) === -1) {
            bound['@' + k] = v;
          }
        }
      }
      return bound;
    }
    return [normalizeValue(first)];
  }
  return args.map(normalizeValue);
}

class SqliteWasmDatabase {
  constructor(dbPath) {
    const SQL = global.__TAJIR_SQLJS__;
    if (!SQL) {
      throw new Error('sql.js runtime not initialized before opening database');
    }
    this.dbPath = dbPath;
    this.txDepth = 0;
    this.closed = false;

    if (dbPath && dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      if (fs.existsSync(dbPath)) {
        const fileBuf = fs.readFileSync(dbPath);
        this.raw = new SQL.Database(new Uint8Array(fileBuf));
      } else {
        this.raw = new SQL.Database();
      }
    } else {
      this.raw = new SQL.Database();
    }
  }

  _persistIfNeeded() {
    if (this.closed || this.txDepth > 0 || !this.dbPath || this.dbPath === ':memory:') return;
    const data = Buffer.from(this.raw.export());
    const tmpPath = this.dbPath + '.tmp';
    try {
      fs.writeFileSync(tmpPath, data);
      fs.renameSync(tmpPath, this.dbPath);
    } catch (err) {
      fs.writeFileSync(this.dbPath, data);
    }
  }

  pragma(str, options) {
    const cleaned = String(str || '').trim();
    if (/^journal_mode\s*=\s*wal$/i.test(cleaned)) {
      return options && options.simple ? 'wal' : [{ journal_mode: 'wal' }];
    }
    if (/^journal_mode$/i.test(cleaned)) {
      return options && options.simple ? 'wal' : [{ journal_mode: 'wal' }];
    }
    try {
      const res = this.raw.exec('PRAGMA ' + cleaned);
      if (options && options.simple) {
        if (res && res[0] && res[0].values && res[0].values[0]) {
          return res[0].values[0][0];
        }
        return undefined;
      }
      return res;
    } catch (e) {
      return undefined;
    }
  }

  exec(sql) {
    this.raw.exec(sql);
    this._persistIfNeeded();
    return this;
  }

  prepare(sql) {
    const self = this;
    return {
      run() {
        const args = Array.prototype.slice.call(arguments);
        const params = normalizeParams(args, sql);
        const stmt = self.raw.prepare(sql);
        try {
          stmt.run(params);
        } finally {
          stmt.free();
        }
        const changes = self.raw.getRowsModified();
        let lastInsertRowid = 0;
        try {
          const idRes = self.raw.exec('SELECT last_insert_rowid() AS id');
          if (idRes && idRes[0] && idRes[0].values && idRes[0].values[0]) {
            lastInsertRowid = Number(idRes[0].values[0][0] || 0);
          }
        } catch (e) {}
        self._persistIfNeeded();
        return { changes: changes, lastInsertRowid: lastInsertRowid };
      },
      get() {
        const args = Array.prototype.slice.call(arguments);
        const params = normalizeParams(args, sql);
        const stmt = self.raw.prepare(sql);
        try {
          if (Array.isArray(params) ? params.length > 0 : Object.keys(params).length > 0) {
            stmt.bind(params);
          }
          if (!stmt.step()) return undefined;
          return stmt.getAsObject();
        } finally {
          stmt.free();
        }
      },
      all() {
        const args = Array.prototype.slice.call(arguments);
        const params = normalizeParams(args, sql);
        const stmt = self.raw.prepare(sql);
        const rows = [];
        try {
          if (Array.isArray(params) ? params.length > 0 : Object.keys(params).length > 0) {
            stmt.bind(params);
          }
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      },
    };
  }

  transaction(fn) {
    const self = this;
    return function () {
      const args = Array.prototype.slice.call(arguments);
      const depth = self.txDepth;
      if (depth === 0) {
        self.raw.run('BEGIN');
      } else {
        self.raw.run('SAVEPOINT sp_' + depth);
      }
      self.txDepth = depth + 1;
      try {
        const result = fn.apply(this, args);
        self.txDepth = depth;
        if (depth === 0) {
          self.raw.run('COMMIT');
          self._persistIfNeeded();
        } else {
          self.raw.run('RELEASE SAVEPOINT sp_' + depth);
        }
        return result;
      } catch (err) {
        self.txDepth = depth;
        try {
          if (depth === 0) {
            self.raw.run('ROLLBACK');
          } else {
            self.raw.run('ROLLBACK TO SAVEPOINT sp_' + depth);
            self.raw.run('RELEASE SAVEPOINT sp_' + depth);
          }
        } catch (rbErr) {}
        throw err;
      }
    };
  }

  close() {
    if (this.closed) return;
    this.txDepth = 0;
    this._persistIfNeeded();
    this.raw.close();
    this.closed = true;
  }
}

module.exports = SqliteWasmDatabase;
module.exports.default = SqliteWasmDatabase;
