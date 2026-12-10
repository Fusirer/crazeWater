// Minimal System.register loader so the game's own Cocos/SystemJS modules
// can be executed under plain Node.js (no Cocos runtime needed).
const fs = require('fs');
const os = require('os');
const path = require('path');

// The extracted chunk modules may be moved around (e.g. by desktop cleanup),
// so try the usual locations instead of hard-failing on a single path.
// Set MODDIR to point at them if they live somewhere else.
function resolveModuleDir() {
  if (process.env.MODDIR) return process.env.MODDIR;
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Desktop', 'wx2ea-chunks-modules'),
    path.join(home, 'Desktop', '01_项目代码', '逆向分析', 'wx2ea-chunks-modules'),
    path.join(__dirname, 'wx2ea-chunks-modules'),
    path.join(__dirname, '..', 'wx2ea-chunks-modules'),
  ];
  for (const dir of candidates) {
    try { if (fs.statSync(dir).isDirectory()) return dir; } catch {}
  }
  return candidates[0];
}

const DIR = resolveModuleDir();
const PREFIX = 'chunks:///_virtual/';

const index = new Map();
for (const fn of fs.readdirSync(DIR)) {
  const p = path.join(DIR, fn);
  let st;
  try { st = fs.statSync(p); } catch { continue; }
  if (!st.isFile()) continue;
  const head = fs.readFileSync(p, 'utf8').slice(0, 400);
  const m = head.match(/System\.register\(\s*"([^"]+)"/);
  if (m) index.set(m[1], p);
}

const cache = new Map();
const loading = new Set();

// The game ships its own copies of protobufjs / lz4 / loglevel wrapped in
// Cocos's CJS shim. Replacing the four leaf modules with npm packages (or
// tiny stubs) avoids loading the whole CJS shim chain under Node.
const quietLogger = {
  levels: { TRACE: 0, DEBUG: 1, INFO: 2, WARN: 3, ERROR: 4, SILENT: 5 },
  getLevel() { return 5; },
  setLevel() {},
  trace() {}, debug() {}, info() {}, warn() {}, error() {},
};
const overrides = {
  [PREFIX + 'minimal.js']: () => ({ default: require('protobufjs/minimal') }),
  [PREFIX + 'light.js']: () => ({ default: require('protobufjs/light') }),
  [PREFIX + 'lz4.js']: () => ({
    default: {
      decompressBlock() { throw new Error('lz4: compressed frames are not supported by the fake server'); },
      compressBlock() { throw new Error('lz4: compression not supported'); },
    },
  }),
  [PREFIX + 'loglevel.js']: () => ({ default: quietLogger }),
};

function resolveId(dep) {
  if (dep.startsWith('./')) return PREFIX + dep.slice(2);
  if (dep.startsWith('../')) return PREFIX + dep.slice(3);
  if (dep.startsWith('chunks://')) return dep;
  return dep;
}

function load(id) {
  if (cache.has(id)) return cache.get(id);
  if (overrides[id]) {
    const v = overrides[id]();
    cache.set(id, v);
    return v;
  }
  const file = index.get(id);
  if (!file) {
    // External dependency we don't have (e.g. 'cc'). Return a permissive stub.
    const stub = makeStub(id);
    cache.set(id, stub);
    return stub;
  }
  if (loading.has(id)) {
    // cycle: return the partially built exports object
    return cache.get(id) || {};
  }
  loading.add(id);

  let reg = null;
  const System = {
    register(name, deps, declare) {
      reg = { name, deps: deps || [], declare };
    },
  };
  // The split files were cut out of a comma-expression bundle, so each one
  // ends with a dangling `,`. Drop it so the file parses on its own.
  const src = fs.readFileSync(file, 'utf8').replace(/\s*,\s*$/, '');
  // Some generated modules (proto-bundle) reference a free `e._` that is the
  // babel `instanceof` helper; in the shipped bundle it is bound by the
  // enclosing wrapper that our split dropped. Bind it as a parameter.
  const HELPER = { _: (o, c) => o instanceof c };
  new Function('System', 'e', src)(System, HELPER);
  if (!reg) throw new Error('no System.register in ' + file);

  const exportsObj = {};
  const exp = (k, v) => {
    if (typeof k === 'string') { exportsObj[k] = v; return v; }
    Object.assign(exportsObj, k);
    return k;
  };
  cache.set(id, exportsObj); // publish early for cycles

  const mod = reg.declare(exp);
  if (mod && mod.setters) {
    mod.setters.forEach((setter, i) => {
      if (!setter) return;
      const depId = resolveId(reg.deps[i]);
      let depExports;
      try {
        depExports = load(depId);
      } catch (e) {
        console.error('[loader] failed dep', depId, 'of', id, e.message);
        depExports = makeStub(depId);
      }
      setter(depExports);
    });
  }
  if (mod && mod.execute) mod.execute();
  loading.delete(id);
  return exportsObj;
}

const stubCache = new Map();
function makeStub(id) {
  if (stubCache.has(id)) return stubCache.get(id);
  const target = function () {};
  const p = new Proxy(target, {
    get(t, k) {
      if (k === 'default') return p;
      if (k === '__esModule') return true;
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (!(k in t)) t[k] = makeStub(id + '.' + String(k));
      return t[k];
    },
    apply() { return p; },
    construct() { return p; },
  });
  stubCache.set(id, p);
  return p;
}

module.exports = { load, index };
