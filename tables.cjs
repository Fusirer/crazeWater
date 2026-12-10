// Prints config table names, or a sample row for the named tables.
const { loadTables } = require('./config');
const { tables } = loadTables();
const args = process.argv.slice(2);
if (!args.length || args[0] === '-list') {
  const kw = args[1] ? new RegExp(args[1], 'i') : null;
  for (const n of Object.keys(tables).sort()) if (!kw || kw.test(n)) console.log(n, tables[n].length);
} else {
  for (const n of args) {
    const t = tables[n];
    if (!t) { console.log('== ' + n + ' MISSING'); continue; }
    console.log('== ' + n + ' (' + t.length + ')');
    console.log(JSON.stringify(t[0]));
  }
}
