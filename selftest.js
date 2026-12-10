// End-to-end self test: act like the game client against server.js.
const WebSocket = require('ws');
const { load } = require('./loader');
const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const codecMod = load(P + 'ProtocolCodec.js');
const codec = new codecMod.ProtocolCodec();
const T = proto.protocol;

const url = process.env.URL || 'ws://127.0.0.1:10101/ws';
const ws = new WebSocket(url);
ws.binaryType = 'arraybuffer';

let seq = 1001;
const enc = (name, body, s) => codec.encode(codecMod.newMsg(name, body || {}), s);

const seen = [];
ws.on('open', () => {
  ws.send(Buffer.from(enc('LoginRequest', {
    testAccount: 'localtest',
    language: 'zh_CN',
    eworldClientInfo: { channelId: '0' },
  }, seq)));
});

ws.on('message', (data) => {
  const ab = data instanceof ArrayBuffer ? data
    : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const [s, name, body] = codec.decode(ab);
  seen.push(name);
  console.log('<-', name, 'seq=' + s, JSON.stringify(body).slice(0, 160));

  if (name === 'LoginResponse') {
    if (body.result !== 0) { console.error('login failed'); process.exit(1); }
    seq = body.initSeqNo || seq;
    ws.send(Buffer.from(enc('PingRequest', { clientTimestamp: Date.now() }, 0)));
    for (const n of ['ExitWorldMapRequest', 'AllItemRequest', 'AllHeroRequest']) {
      seq += 1;
      ws.send(Buffer.from(enc(n, {}, seq)));
    }
    setTimeout(() => {
      console.log('received:', seen.join(', '));
      const ok = seen.includes('PingResponse') && seen.includes('AllItemResponse');
      console.log(ok ? 'SELFTEST PASS' : 'SELFTEST FAIL');
      process.exit(ok ? 0 : 1);
    }, 800);
  }
});

ws.on('error', (e) => { console.error('ws error', e.message); process.exit(1); });
setTimeout(() => { console.error('timeout'); process.exit(1); }, 5000);
