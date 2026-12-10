const { load } = require('./loader');
const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const T = proto.protocol;
const src = T.ArenaInfoResponse ? T.ArenaInfoResponse.decode.toString() : T.LoginResponse.decode.toString();
console.log(src.slice(0, 2500));
