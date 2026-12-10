// Exercises the pickup loop against a locally running server.
const WebSocket = require('ws');
const { load } = require('./loader');
const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const codecMod = load(P + 'ProtocolCodec.js');
const codec = new codecMod.ProtocolCodec();

const ws = new WebSocket(process.env.URL || 'ws://127.0.0.1:10101/ws');
ws.binaryType = 'arraybuffer';
let seq = 2000;
const enc = (n, b, s) => codec.encode(codecMod.newMsg(n, b || {}), s);
const got = [];

ws.on('open', () => {
  ws.send(Buffer.from(enc('LoginRequest', { testAccount: 't' }, ++seq)));
});

ws.on('message', (data) => {
  const ab = data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const [s, name, body] = codec.decode(ab);
  got.push(name);
  console.log('<-', name, JSON.stringify(body).slice(0, 200));
  if (name === 'LoginResponse') {
    ws.send(Buffer.from(enc('OnWaterRequest', {}, ++seq)));
    ws.send(Buffer.from(enc('PickUpFloaterRequest', { floaterId: ['木材垃圾1'] }, ++seq)));
    setTimeout(() => {
      console.log('--- received:', got.join(', '));
      process.exit(got.includes('PickUpFloaterResponse') && got.includes('SCUpdateItem') ? 0 : 1);
    }, 800);
  }
});
ws.on('error', (e) => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.error('timeout'); process.exit(1); }, 5000);
