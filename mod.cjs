// Prints one module's source out of the game's main bundle.
// usage: node mod.cjs ArenaModel.ts [maxChars]
const fs = require('fs');
const BUNDLE = 'C:/Users/LissY/Desktop/wx2ea52a972ea18e5e/subpackages/main/game.js';
const name = process.argv[2];
const max = Number(process.argv[3] || 200000);
const s = fs.readFileSync(BUNDLE, 'utf8');
const marker = 'System.register("chunks:///_virtual/' + name + '"';
const i = s.indexOf(marker);
if (i < 0) { console.error('module not found: ' + name); process.exit(1); }
const j = s.indexOf('System.register("chunks:///_virtual/', i + marker.length);
const src = s.slice(i, j < 0 ? i + max : Math.min(j, i + max));
process.stdout.write(src);
