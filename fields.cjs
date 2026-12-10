// Prints protobuf field layout (name + wire type) for message types, reconstructed
// from the static decode() source the game ships.
// usage: node fields.cjs TypeA TypeB ...   (or `-all <regex>`)
const { load } = require('./loader');
const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const T = proto.protocol;

function layout(name) {
  const f = T[name];
  if (!f || typeof f.decode !== 'function') return null;
  // Two shapes occur in the generated code:
  //   switch (i >>> 3) { case 1: ... }        (big messages)
  //   i >>> 3 == 1 ? ... : t.skipType(...)    (small ones)
  const src = f.decode.toString().replace(/i>>>3==(\d+)\?/g, 'case $1:')
    .replace(/:t\.skipType\(7&i\)/g, ';default:');
  const out = [];
  const re = /case (\d+):([\s\S]*?)(?=case \d+:|default:)/g;
  let m;
  while ((m = re.exec(src))) {
    const seg = m[2];
    const fm = seg.match(/\.([A-Za-z_$][\w$]*)\s*(?:\|\|=|\.push|=)/);
    const tm = seg.match(/\.(?:decode|string|int32|uint32|int64|uint64|sint32|sint64|bool|float|double|bytes|fixed32|fixed64|sfixed32|sfixed64|enum|message)\b/);
    const inner = seg.match(/tS\.protocol\.([A-Za-z_$][\w$]*)\.decode/);
    out.push({ no: +m[1], field: fm && fm[1], type: inner ? inner[1] : (tm && tm[0].slice(1)), repeated: /\.push\(|&&\w+\.length\|\|/.test(seg) });
  }
  return out;
}

const args = process.argv.slice(2);
if (args[0] === '-all') {
  const re = new RegExp(args[1]);
  for (const name of Object.keys(T).filter((n) => re.test(n)).sort()) {
    const l = layout(name);
    if (!l) continue;
    console.log(name + ': ' + l.map((x) => x.no + ':' + x.field + (x.repeated ? '[]' : '') + (x.type && /^[A-Z]/.test(x.type) ? '(' + x.type + ')' : '')).join(', '));
  }
} else {
  for (const name of args) {
    const l = layout(name);
    console.log('\n== ' + name + (l ? '' : ' (missing)'));
    if (l) for (const x of l) console.log('  ' + String(x.no).padStart(3) + '  ' + (x.field || '?') + (x.repeated ? '[]' : '') + (x.type ? '  ' + x.type : ''));
  }
}
