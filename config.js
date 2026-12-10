// Loads the game's config tables from the WeChat DevTools simulator cache.
//
// The game downloads its Cocos bundles at runtime; the simulator stores them
// under:
//   %LOCALAPPDATA%\微信开发者工具\User Data\<hash>\WeappSimulator\
//     WeappFileSystem\<uid>\<appid>\usr\gamecaches\config_cn\*.json
// The JSON is a serialized Cocos asset: element [5] is a list of tables and
// every table shows up as [index, "TableName", { data: [...] }].
const fs = require('fs');
const path = require('path');

function listDir(p) {
  try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return []; }
}

function findConfigFiles() {
  const base = path.join(process.env.LOCALAPPDATA || '', '微信开发者工具', 'User Data');
  const out = [];
  for (const hash of listDir(base)) {
    if (!hash.isDirectory()) continue;
    const sim = path.join(base, hash.name, 'WeappSimulator', 'WeappFileSystem');
    for (const uid of listDir(sim)) {
      if (!uid.isDirectory()) continue;
      for (const appid of listDir(path.join(sim, uid.name))) {
        if (!appid.isDirectory()) continue;
        const dir = path.join(sim, uid.name, appid.name, 'usr', 'gamecaches', 'config_cn');
        for (const f of listDir(dir)) {
          if (f.isFile() && f.name.endsWith('.json')) out.push(path.join(dir, f.name));
        }
      }
    }
  }
  return out.sort((a, b) => {
    try { return fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs; } catch { return 0; }
  });
}

function walkTables(node, sink) {
  if (!Array.isArray(node)) return;
  if (node.length === 3 && typeof node[0] === 'number' && typeof node[1] === 'string'
      && node[2] && Array.isArray(node[2].data)) {
    sink[node[1]] = node[2].data;
    return;
  }
  for (const x of node) walkTables(x, sink);
}

function loadTables() {
  const files = findConfigFiles();
  for (const file of files) {
    try {
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      const root = Array.isArray(doc) ? doc[5] : null;
      if (!root) continue;
      const tables = {};
      for (const t of root) walkTables(t, tables);
      const names = Object.keys(tables);
      if (names.length < 10) continue;
      console.log(`[cfg] loaded ${names.length} tables from ${path.basename(file)}`);
      return { tables, file };
    } catch (e) {
      console.error('[cfg] failed', file, e.message);
    }
  }
  console.warn('[cfg] no config cache found - using built-in fallbacks');
  return { tables: {}, file: null };
}

module.exports = { loadTables, findConfigFiles };
