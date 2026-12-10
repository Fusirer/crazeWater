const { load } = require('./loader');
const P = 'chunks:///_virtual/';

const proto = load(P + 'proto-bundle.js');
const codecMod = load(P + 'ProtocolCodec.js');

console.log('protocol keys:', Object.keys(proto.protocol).length);
console.log('has LoginRequest:', !!proto.protocol.LoginRequest);
console.log('has LoginResponse:', !!proto.protocol.LoginResponse);

const codec = new codecMod.ProtocolCodec();

// Build a LoginResponse the way the game does.
const msg = codecMod.newMsg('LoginResponse', {
  result: 0,
  initSeqNo: 100,
  isChurnNew: true,
  playerInfo: {
    playerId: 123456,
    name: 'LocalPlayer',
    level: 1,
  },
});
const frame = codec.encode(msg, 7);
console.log('frame bytes:', frame.byteLength);

const decoded = codec.decode(frame);
console.log('decoded:', decoded[0], decoded[1], JSON.stringify(decoded[2]));
