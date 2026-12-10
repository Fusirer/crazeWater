// Fake game gateway for wx2ea52a972ea18e5e (Wild Water World).
// Speaks the game's own binary protocol by loading its own ProtocolCodec
// module under Node, so the wire format is byte-identical to the client.
const { WebSocketServer } = require('ws');
const fs = require('fs');
const { load } = require('./loader');
const G = require('./game');

const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const codecMod = load(P + 'ProtocolCodec.js');
const codec = new codecMod.ProtocolCodec();
const T = proto.protocol;

const PORT = Number(process.env.PORT || 10101);
const VERBOSE = process.env.VERBOSE === '1';

function toAB(data) {
  if (data instanceof ArrayBuffer) return data;
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
}

function encode(name, body, seq) {
  if (!T[name]) {
    console.warn('[srv] unknown message type:', name);
    return null;
  }
  try {
    return codec.encode(codecMod.newMsg(name, body || {}), seq);
  } catch (e) {
    console.error('[srv] encode failed', name, e.message);
    return null;
  }
}

// ---- response payloads ---------------------------------------------------
// The client resolves its post-login pipeline positionally, so every request
// needs one response, in order.
//
// The generated protobuf code in proto-bundle.js carries no field metadata,
// but every decode() function spells out its fields, e.g.
//   case 1: o.task = tS.protocol.DispMainTask.decode(t, t.uint32()); break;
//   case 2: o.storm&&o.storm.length||(o.storm=[]),o.storm.push(tS.protocol.DisplayStorm.decode(...));
// so the field list (and nested message types) can be recovered from source.
// A deep default tree keeps every nested object non-null, which the model
// code (e.g. MainTaskModel.setData -> comicDrama.comics) assumes.
const fieldCache = new Map();

function fieldsOf(typeName) {
  if (fieldCache.has(typeName)) return fieldCache.get(typeName);
  const type = T[typeName];
  const res = { repeated: [], single: [], scalar: [] };
  if (!type || typeof type.decode !== 'function') {
    fieldCache.set(typeName, res);
    return res;
  }
  // Generated decoders come in two shapes: a switch over `i >>> 3` for big
  // messages, and `i >>> 3 == N ? ... : t.skipType(7 & i)` for small ones.
  // Rewrite the ternary form so the field patterns below match both.
  const src = type.decode.toString()
    .replace(/i>>>3==(\d+)\?/g, 'case $1:')
    .replace(/:t\.skipType\(7&i\)/g, ';default:');
  let m;
  const reRepMsg = /o\.(\w+)\s*&&\s*o\.\1\.length\s*\|\|\s*\(\s*o\.\1\s*=\s*\[\]\s*\)\s*,\s*o\.\1\.push\(tS\.([\w.]+)\.decode/g;
  while ((m = reRepMsg.exec(src))) res.repeated.push({ field: m[1], type: m[2].split('.').pop(), msg: true });
  const reRepSca = /o\.(\w+)\s*&&\s*o\.\1\.length\s*\|\|\s*\(\s*o\.\1\s*=\s*\[\]\s*\)\s*,\s*o\.\1\.push\(t\./g;
  while ((m = reRepSca.exec(src))) res.repeated.push({ field: m[1], type: null, msg: false });
  const reSingle = /o\.(\w+)\s*=\s*tS\.([\w.]+)\.decode\(/g;
  while ((m = reSingle.exec(src))) res.single.push({ field: m[1], type: m[2].split('.').pop() });
  res.scalar = [];
  const reScalar = /o\.(\w+)\s*=\s*t\.(\w+)\(\)/g;
  while ((m = reScalar.exec(src))) res.scalar.push({ field: m[1], kind: m[2] });
  fieldCache.set(typeName, res);
  return res;
}

function scalarDefault(kind) {
  if (kind === 'string') return '';
  if (kind === 'bool') return false;
  return 0; // every numeric protobuf kind
}

function deepDefaults(typeName, depth, seen) {
  const out = {};
  if (depth <= 0 || !T[typeName]) return out;
  if (!seen) seen = new Set();
  if (seen.has(typeName)) return out;
  seen.add(typeName);
  const f = fieldsOf(typeName);
  for (const r of f.repeated) out[r.field] = [];
  for (const s of f.scalar) out[s.field] = scalarDefault(s.kind);
  for (const s of f.single) {
    if (seen.has(s.type)) continue;
    out[s.field] = deepDefaults(s.type, depth - 1, seen);
  }
  return out;
}

// ---- gameplay handlers ---------------------------------------------------
// Each entry may return { body, pushes } to override the generic empty body.
// Push messages are sent after the response, in order.

function onWater() {
  // Start from the schema's deep defaults so every nested message (worker
  // orders, order of the day, ...) is present, then fill in what we own.
  const body = deepDefaults('OnWaterResponse', 5);
  Object.assign(body, {
    building: G.waterBuildings(),
    floater: G.waterFloaters(),
    adv: G.advEffectBody(),
    workerOrder: G.workerOrderBody(),
    orderOfTheDay: G.orderOfTheDayBody(),
    autoProduceEndTime: G.state.autoProduceEndTime || 0,
    autoProduceForever: !!G.state.autoProduceForever,
    autoFarming: !!G.state.autoFarming,
    fishingLevel: G.miniLevelInfo('fishing', G.state.fishing.level),
    salvageLevel: G.miniLevelInfo('salvage', G.state.salvage.level),
    divingLevel: G.miniLevelInfo('diving', G.state.diving.level),
  });
  return { body, pushes: [] };
}

function applyChanges(changed) {
  return G.changePushes(changed);
}

const handlers = {
  OnWaterRequest() { return onWater(); },

  MainTaskInfoRequest() {
    const body = deepDefaults('MainTaskInfoResponse', 5);
    body.task = G.mainTaskBody();
    // StormManager.refreshStorm() reads stormData(1).gotReward without a guard,
    // and StormTask groups run 1..4; send every group with its task rows.
    body.storm = G.stormBody();
    return { body };
  },

  GotStormTaskRewardRequest(reqBody) {
    const r = G.claimStormReward(reqBody && reqBody.groupId);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },

  // Effect model: RAW_MATERIAL_UPPER_BOUND (id 16) is the raw-material storage
  // cap. With an empty list the client reads 0 and refuses to fish ("鱼仓已满").
  GameEffectRequest() {
    return {
      body: {
        effects: [
          { id: 16, value: 500 },  // RAW_MATERIAL_UPPER_BOUND
          { id: 1, value: 0 },     // PRODUCE_SPEED_UP
          { id: 3, value: 0 },     // BUILD_SPEED_UP
          { id: 7, value: 0 },     // PICK_UP_AMOUNT_INC
          { id: 18, value: 0 },    // WORKER_ORDER_INC
        ],
      },
    };
  },

  AllItemRequest() { return { body: { items: G.itemList(), randPity: [] } }; },
  AllResourceRequest() { return { body: { list: G.resourceList() } }; },

  // ---- profile ------------------------------------------------------------
  UpdateNicknameRequest(reqBody) {
    G.updatePlayerField('name', reqBody && reqBody.nickname);
    return { body: {} };
  },
  UpdatePlayerIconRequest(reqBody) {
    G.updatePlayerField('avatarImage', Number(reqBody && reqBody.icon) || 0);
    return { body: {} };
  },
  UpdatePlayerFrameRequest(reqBody) {
    G.updatePlayerField('avatarFrame', Number(reqBody && reqBody.frameId) || 0);
    return { body: {} };
  },
  UpdatePlayerTitleRequest(reqBody) {
    G.updatePlayerField('title', Number(reqBody && reqBody.titleId) || 0);
    return { body: {} };
  },
  OtherPlayerInfoRequest() { return { body: G.otherPlayerInfo() }; },
  RankRequest(reqBody) {
    return { body: G.rankBody(reqBody && reqBody.rankType, reqBody && reqBody.page) };
  },
  RedPointRequest() { return { body: {} }; },

  EmailBoxRequest() { return { body: G.mailBox() }; },
  QuickGotReadEmailRequest(reqBody) {
    const ids = (reqBody && reqBody.emailId) || [];
    const r = G.claimMail(ids, !!(reqBody && reqBody.all));
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },
  DeleteEmailRequest(reqBody) {
    G.deleteMail((reqBody && reqBody.emailId) || [], false);
    return { body: {} };
  },
  DeleteAllReadEmailRequest() {
    G.deleteMail([], true);
    return { body: {} };
  },

  // ---- minigames --------------------------------------------------------
  StartFishingRequest() {
    const snap = G.taskSnapshot();
    const r = G.catchFish();
    const pushes = applyChanges(r.changed);
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: r.body, pushes };
  },

  GainBigFishRequest() { return { body: {} }; },

  DrawFishRewardRequest() {
    const r = G.drawFishReward();
    return { body: r.body, pushes: applyChanges(r.changed) };
  },

  FishEncyclopediaRequest() {
    const e = G.fishEncyclopedia();
    return {
      body: { fishList: Object.keys(G.state.fishing.caught).map(Number), rewardId: G.state.fishing.gotStageId },
    };
  },

  FishingLevelUpRequest() {
    const r = G.miniLevelUp('fishing');
    const pushes = applyChanges(r.changed);
    if (r.ok) pushes.push({ name: 'SCFishingLevelUpdate', body: { levelInfo: r.info } });
    return { body: {}, pushes };
  },

  DivingLevelUpRequest() {
    const r = G.miniLevelUp('diving');
    const pushes = applyChanges(r.changed);
    if (r.ok) pushes.push({ name: 'SCDivingLevelUpdate', body: { levelInfo: r.info } });
    return { body: {}, pushes };
  },

  SalvageLevelUpRequest() {
    const r = G.miniLevelUp('salvage');
    const pushes = applyChanges(r.changed);
    if (r.ok) pushes.push({ name: 'SCSalvageLevelUpdate', body: { levelInfo: r.info } });
    return { body: {}, pushes };
  },

  // The client sends the treasure it picked underwater; it already applied the
  // rewards locally, so echoing them keeps both sides in sync.
  DivingRequest(reqBody) {
    const changed = G.newChangeSet();
    const assets = ((reqBody && reqBody.reward && reqBody.reward.asset) || []).map((a) => {
      G.grantAsset(a.id, Number(a.num), changed);
      return a;
    });
    return { body: { reward: { asset: assets } }, pushes: applyChanges(changed) };
  },

  AllHeroRequest() { return { body: { heroes: G.allHeroes(), showSkillHeroes: [], blockHeroes: [], blockAll: false } }; },
  GetFormationRequest() { return { body: { formation: G.formationBody() } }; },
  SaveFormationRequest(reqBody) {
    const f = G.saveFormation(reqBody && reqBody.module, reqBody && reqBody.formation);
    return { body: { formation: f }, pushes: [{ name: 'SCFormationUpdate', body: { formation: f } }] };
  },
  SwitchFormationHeroRequest(reqBody) {
    const f = G.switchFormationHero(reqBody && reqBody.heroIdDown, reqBody && reqBody.heroIdUp);
    return { body: {}, pushes: [{ name: 'SCFormationUpdate', body: { formation: f } }] };
  },
  // MyFormationPresetResponse only carries the unlocked preset ids (base 1 is
  // implied); an empty list made the client treat every other preset as
  // locked and crash when switching to a 5-slot preset with 6 heroes placed.
  MyFormationPresetRequest() { return { body: { ids: G.activeFormationPresets() } }; },
  UnlockFormationPresetRequest(reqBody) {
    const r = G.unlockFormationPreset(reqBody && reqBody.id);
    return { body: {}, pushes: r.ok ? [{ name: 'SCFormationUpdate', body: { formation: G.formationBody() } }] : [] };
  },

  RecruitInfoRequest() { return { body: G.recruitInfoBody() }; },
  RecruitStartRequest(reqBody) {
    const snap = G.taskSnapshot();
    const way = Number((reqBody && reqBody.way) || 1);
    const r = G.recruitHeroes(way);
    G.dailyEvent('招募英雄', way === 50 ? 50 : way === 10 ? 10 : 1);
    const pushes = applyChanges(r.changed);
    if (r.heroes && r.heroes.length) pushes.push({ name: 'SCUpdateHero', body: { heroes: r.heroes } });
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: r.body, pushes };
  },

  // ---- hero progression --------------------------------------------------
  HeroLevelUpRequest(reqBody) {
    const r = G.levelUpHero(reqBody && reqBody.heroId);
    const pushes = r ? applyChanges(r.changed) : [];
    if (r && r.hero) pushes.push({ name: 'SCUpdateHero', body: { heroes: [r.hero] } });
    return { body: {}, pushes };
  },
  HeroStarUpRequest(reqBody) {
    const hero = G.starUpHero(reqBody && reqBody.heroId);
    return {
      body: { nextStar: hero },
      pushes: hero ? [{ name: 'SCUpdateHero', body: { heroes: [hero] } }] : [],
    };
  },
  HeroSkillUpgradeRequest(reqBody) {
    const hero = G.skillAdvanceUp(reqBody && reqBody.heroId);
    return {
      body: {},
      pushes: hero ? [{ name: 'SCUpdateHero', body: { heroes: [hero] } }] : [],
    };
  },
  HeroSkillLevelUpRequest(reqBody) {
    const r = G.levelUpHeroSkill(reqBody && reqBody.heroId, reqBody && reqBody.skillIdx);
    const pushes = r ? applyChanges(r.changed) : [];
    if (r && r.hero) pushes.push({ name: 'SCUpdateHero', body: { heroes: [r.hero] } });
    return { body: {}, pushes };
  },
  HeroPreviewRequest(reqBody) {
    return { body: { hero: G.heroPreview(reqBody && reqBody.heroId, Number(reqBody && reqBody.type)) } };
  },
  HeroFragExchangeRequest(reqBody) {
    const r = G.exchangeHeroFrag(
      reqBody && reqBody.heroId,
      reqBody && reqBody.fragItemId,
      reqBody && reqBody.num,
    );
    const pushes = applyChanges(r.changed);
    if (r.hero) pushes.push({ name: 'SCUpdateHero', body: { heroes: [r.hero] } });
    return { body: {}, pushes };
  },
  HeroExclusiveLevelUpRequest(reqBody) {
    const h = G.levelUpExclusive(reqBody && reqBody.heroId);
    return { body: {}, pushes: h ? [{ name: 'SCUpdateHero', body: { heroes: [h] } }] : [] };
  },
  HeroExclusiveStarUpRequest(reqBody) {
    const h = G.starUpExclusive(reqBody && reqBody.heroId);
    return { body: {}, pushes: h ? [{ name: 'SCUpdateHero', body: { heroes: [h] } }] : [] };
  },
  ActivateHeroFateRequest(reqBody) {
    const h = G.activateHeroFate(reqBody && reqBody.heroId, reqBody && reqBody.fateId, reqBody && reqBody.level);
    return { body: {}, pushes: h ? [{ name: 'SCUpdateHero', body: { heroes: [h] } }] : [] };
  },
  SwitchHeroSkinRequest(reqBody) {
    const h = G.switchHeroSkin(reqBody && reqBody.heroId, reqBody && reqBody.skinId);
    return { body: {}, pushes: h ? [{ name: 'SCUpdateHero', body: { heroes: [h] } }] : [] };
  },
  HeroRecruitRequest(reqBody) {
    const r = G.recruitSpecificHero(reqBody && reqBody.heroId);
    const pushes = r ? applyChanges(r.changed) : [];
    if (r && r.hero) pushes.push({ name: 'SCUpdateHero', body: { heroes: [r.hero] } });
    return { body: {}, pushes };
  },
  GotHeroShowSkillRequest(reqBody) {
    const r = G.heroShowSkillReward(reqBody && reqBody.heroId);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },

  DailyTaskInfoRequest() { return { body: G.dailyBody() }; },

  GuideInfoRequest() { return { body: G.guideBody() }; },
  UpdateGuideRequest(reqBody) {
    if (reqBody && reqBody.guide) G.updateGuide(reqBody.guide.stage, reqBody.guide.step);
    return { body: {} };
  },
  TriggerGuideRequest(reqBody) {
    G.triggerGuide(reqBody && reqBody.guideId);
    return { body: {} };
  },

  PassStageStateRequest() {
    return { body: { isOver: false, maxOpenStage: G.state.player.mainlineStage } };
  },
  PassStageRequest() { return { body: G.passStageBody() }; },
  PassStageGotRewardRequest(reqBody) {
    const r = G.claimPassStage(reqBody && reqBody.stage);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },

  ChallengeStageRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.challengeStage(Number((reqBody && reqBody.stage) || 1));
    G.dailyEvent('主线战斗', 1);
    const pushes = applyChanges(r.changed);
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: r.body, pushes };
  },

  // ---- cargo ships --------------------------------------------------------
  CargoShipsRequest() { return { body: G.cargoShipsBody() }; },
  FillCargoShipRequest(reqBody) {
    const r = G.fillCargoShip(reqBody && reqBody.shipIndex, reqBody && reqBody.cargoIndex);
    const pushes = applyChanges(r.changed);
    if (r.ship) pushes.push({ name: 'SCUpdateShip', body: { ship: G.cargoShipBody(r.ship) } });
    return { body: { reward: { asset: r.assets || [] } }, pushes };
  },
  DrawShipRewardRequest(reqBody) {
    const r = G.drawShipReward(reqBody && reqBody.index);
    const pushes = applyChanges(r.changed);
    if (r.ship) pushes.push({ name: 'SCUpdateShip', body: { ship: G.cargoShipBody(r.ship) } });
    return { body: { reward: { asset: r.assets || [] }, ship: G.cargoShipBody(r.ship) }, pushes };
  },

  // ---- arena -------------------------------------------------------------
  ArenaInfoRequest() { return { body: G.arenaInfo() }; },
  ArenaRefreshChallengeRequest() { return { body: G.arenaRefresh() }; },
  ArenaChallengeRequest(reqBody) {
    const r = G.arenaChallenge(reqBody);
    G.dailyEvent('竞技场挑战', 1);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  ArenaSweepRequest() {
    const r = G.arenaSweep();
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  ArenaFormationInfoRequest() { return { body: G.arenaFormation() }; },
  ArenaReportRequest() { return { body: G.arenaReports() }; },

  // ---- league (ladder PvP) ------------------------------------------------
  LeagueInfoRequest() { return { body: G.leagueInfoBody() }; },
  LeagueRankRequest(reqBody) { return { body: G.leagueRankBody(reqBody && reqBody.page) }; },
  LeagueRefreshRivalRequest() { return { body: G.leagueRefreshRivals() }; },
  LeagueFightRequest(reqBody) {
    const body = G.leagueFight(reqBody && reqBody.playerId);
    return { body, pushes: [] };
  },
  LeagueSaveFormationRequest(reqBody) {
    const list = G.leagueSaveFormation(reqBody && reqBody.formation);
    return { body: { ownFormations: list } };
  },
  LeagueFormationSequenceRequest() { return { body: {} }; },
  LeagueReportListRequest() {
    return { body: { reports: [] } };
  },
  LeagueGotBonusDanRequest() { return { body: {} }; },
  LeagueBuyPointRequest() { return { body: {} }; },
  LeagueGotPassRewardRequest() { return { body: {} }; },
  LeagueOtherFormationRequest() { return { body: {} }; },
  LeagueBattlePassInfoRequest() { return { body: deepDefaults('LeagueBattlePassInfoResponse', 4) }; },
  LeagueGotBonusItemRequest() { return { body: {} }; },
  OpenRankInfoRequest(reqBody) {
    return { body: G.openRankBody(reqBody && reqBody.type) };
  },
  GotOpenRankRewardRequest(reqBody) {
    const r = G.claimOpenRankReward(reqBody && reqBody.type, reqBody && reqBody.id);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },

  // ---- equipment ---------------------------------------------------------
  EquipsRequest() { return { body: { equip: G.equipList() } }; },
  MakeEquipRequest(reqBody) {
    const buildingId = (reqBody && reqBody.buildingId) || '';
    const r = G.startEquipMake(buildingId, reqBody && reqBody.makeId);
    const b = G.findBuilding(buildingId);
    return { body: {}, pushes: r.ok && b ? [G.buildingPush([b])] : [] };
  },
  SpeedMakeEquipRequest(reqBody) {
    const buildingId = (reqBody && reqBody.buildingId) || '';
    const r = G.speedMakeEquip(buildingId);
    const b = G.findBuilding(buildingId);
    return {
      body: { equipId: (r && r.equipId) || '', star: (r && r.star) || 0 },
      pushes: b ? [G.buildingPush([b])] : [],
    };
  },
  PickMadeEquipRequest(reqBody) {
    const buildingId = (reqBody && reqBody.buildingId) || '';
    const r = G.pickMadeEquip(buildingId);
    const pushes = [];
    if (r.ok) pushes.push({ name: 'SCUpdateEquip', body: { equip: G.equipBody(r.equip) } });
    const b = G.findBuilding(buildingId);
    if (b) pushes.push(G.buildingPush([b]));
    return { body: { equipId: (r && r.equip && r.equip.equipId) || '' }, pushes };
  },
  PutOnEquipRequest(reqBody) {
    const e = G.putOnEquip(reqBody && reqBody.uid, reqBody && reqBody.heroId);
    const pushes = [];
    if (e) {
      pushes.push({ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } });
      const h = G.displayHero(e.heroId);
      if (h) pushes.push({ name: 'SCUpdateHero', body: { heroes: [h] } });
    }
    return { body: {}, pushes };
  },
  TakeOffEquipRequest(reqBody) {
    const e = G.takeOffEquip(reqBody && reqBody.uid);
    const pushes = [];
    if (e) pushes.push({ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } });
    return { body: {}, pushes };
  },
  EnhanceEquipRequest(reqBody) {
    const r = G.enhanceEquip(reqBody && reqBody.uid);
    return { body: {}, pushes: r && r.equip ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(r.equip) } }] : [] };
  },
  EquipStarUpRequest(reqBody) {
    const r = G.starUpEquip(reqBody && reqBody.uid);
    return { body: {}, pushes: r && r.equip ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(r.equip) } }] : [] };
  },
  EquipReplaceRequest(reqBody) {
    const list = G.replaceEquip(reqBody && reqBody.downUid, reqBody && reqBody.upUid);
    return { body: {}, pushes: list ? list.map((e) => ({ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } })) : [] };
  },
  EquipPreviewStarUpRequest(reqBody) {
    const equip = G.previewStarUpEquip(reqBody && reqBody.uid);
    return { body: { equip } };
  },
  EquipRefineRequest(reqBody) {
    const e = G.refineEquip(reqBody && reqBody.uid);
    return { body: {}, pushes: e ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } }] : [] };
  },
  EquipRerollAttrRequest(reqBody) {
    const e = G.rerollEquipAttrs(reqBody && reqBody.uid, reqBody && reqBody.lockedSlots);
    return { body: {}, pushes: e ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } }] : [] };
  },
  SaveEquipRerollRequest(reqBody) {
    const e = G.saveEquipReroll(reqBody && reqBody.uid, !!(reqBody && reqBody.saveOrNot));
    return { body: {}, pushes: e ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(e) } }] : [] };
  },
  EquipResetRequest(reqBody) {
    const r = G.resetEquip(reqBody && reqBody.uid);
    return {
      body: { material: r.material },
      pushes: r.equip ? [{ name: 'SCUpdateEquip', body: { equip: G.equipBody(r.equip) } }] : [],
    };
  },
  DecomposeEquipRequest(reqBody) {
    const r = G.decomposeEquip(reqBody && reqBody.uid);
    return { body: { material: { asset: r.assets } } };
  },
  EquipFragExchangeRequest() { return { body: {} }; },

  // ---- badges -------------------------------------------------------------
  BadgesRequest() { return { body: { badge: G.badgeList() } }; },
  BadgeExchangeRequest(reqBody) {
    const b = G.addBadge((reqBody && reqBody.targetId) || '', 0);
    return { body: {}, pushes: b ? [{ name: 'SCUpdateBadge', body: { Badge: G.badgeBody(b) } }] : [] };
  },
  PutOnBadgeRequest(reqBody) {
    const b = G.putOnBadge(reqBody && reqBody.uid, reqBody && reqBody.heroId, reqBody && reqBody.pos);
    const pushes = [];
    if (b) {
      pushes.push({ name: 'SCUpdateBadge', body: { Badge: G.badgeBody(b) } });
      const h = G.displayHero(b.heroId);
      if (h) pushes.push({ name: 'SCUpdateHero', body: { heroes: [h] } });
    }
    return { body: {}, pushes };
  },
  TakeOffBadgeRequest(reqBody) {
    const b = G.takeOffBadge(reqBody && reqBody.uid);
    return {
      body: {},
      pushes: b ? [{ name: 'SCUpdateBadge', body: { Badge: G.badgeBody(b) } }] : [],
    };
  },
  EnhanceBadgeRequest(reqBody) {
    const r = G.enhanceBadge(reqBody && reqBody.uid);
    return {
      body: {},
      pushes: r && r.badge ? [{ name: 'SCUpdateBadge', body: { Badge: G.badgeBody(r.badge) } }] : [],
    };
  },
  BadgeStarRequest(reqBody) {
    const r = G.starUpBadge(reqBody && reqBody.uid);
    return {
      body: {},
      pushes: r && r.badge ? [{ name: 'SCUpdateBadge', body: { Badge: G.badgeBody(r.badge) } }] : [],
    };
  },
  BadgeStarPreviewRequest(reqBody) {
    const b = G.findBadge(reqBody && reqBody.uid);
    if (!b) return { body: {} };
    const preview = Object.assign({}, b, { star: Math.min(3, (b.star || 0) + 1), level: 1 });
    return { body: { badge: G.badgeBody(preview) } };
  },
  BadgeResetRequest() { return { body: {} }; },

  // ---- pets ---------------------------------------------------------------
  AllPetRequest() { return { body: { pets: G.petList() } }; },
  PetLevelUpRequest() {
    const r = G.levelUpPet();
    return {
      body: {},
      pushes: r && r.pet ? [{ name: 'SCPetsUpdate', body: { pets: [G.petBody(r.pet)] } }] : [],
    };
  },
  PetStarUpRequest() {
    const r = G.starUpPet();
    return {
      body: {},
      pushes: r && r.pet ? [{ name: 'SCPetsUpdate', body: { pets: [G.petBody(r.pet)] } }] : [],
    };
  },
  PetBreedRequest(reqBody) {
    const r = G.breedPet((reqBody && reqBody.petId) || '', !!(reqBody && reqBody.universal));
    const pushes = r.changed ? applyChanges(r.changed) : [];
    if (r.pet) pushes.push({ name: 'SCPetsUpdate', body: { pets: [G.petBody(r.pet)] } });
    return { body: {}, pushes };
  },
  PetPreviewStarUpRequest() { return { body: {} }; },
  PetUpgradeRequest() {
    const p = G.petUpgrade();
    return { body: {}, pushes: p ? [{ name: 'SCPetsUpdate', body: { pets: [G.petBody(p)] } }] : [] };
  },
  PetUpgradeFeedRequest() {
    const r = G.petFeed();
    const pushes = applyChanges(r.changed);
    if (r.pet) pushes.push({ name: 'SCPetsUpdate', body: { pets: [G.petBody(r.pet)] } });
    return { body: {}, pushes };
  },
  PetFeedRequest() {
    const r = G.petFeed();
    const pushes = applyChanges(r.changed);
    if (r.pet) pushes.push({ name: 'SCPetsUpdate', body: { pets: [G.petBody(r.pet)] } });
    return { body: {}, pushes };
  },
  PetFragExchangeRequest(reqBody) {
    const changed = G.newChangeSet();
    const num = Number((reqBody && reqBody.num) || 0);
    if (num > 0 && reqBody.fragItemId) G.grantAsset(reqBody.fragItemId, -num, changed);
    return { body: {}, pushes: applyChanges(changed) };
  },

  // ---- farm ---------------------------------------------------------------
  FarmPlantRequest(reqBody) {
    const pushes = [];
    for (const a of (reqBody && reqBody.args) || []) {
      const r = G.plantFarm(a.buildingId, a.productId);
      if (r.ok) pushes.push(G.buildingPush([r.building]));
    }
    return { body: {}, pushes };
  },
  FarmHarvestRequest(reqBody) {
    const r = G.harvestFarm((reqBody && reqBody.buildingId) || []);
    const pushes = applyChanges(r.changed);
    if (r.buildings.length) pushes.push(G.buildingPush(r.buildings));
    return { body: { reward: r.rewards }, pushes };
  },
  FarmSpeedUpRequest(reqBody) {
    const b = G.speedUpFarm(reqBody && reqBody.buildingId, reqBody && reqBody.param && reqBody.param.useNum);
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  SetAutoFarmingRequest(reqBody) {
    G.setAutoFarming(reqBody && reqBody.isOn);
    return { body: {} };
  },
  SetBuildingAutoWorkRequest(reqBody) {
    const b = G.setBuildingAutoWork(reqBody && reqBody.buildingId, reqBody && reqBody.isOn);
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  ApplyBuildingSkinRequest(reqBody) {
    const b = G.applyBuildingSkin(reqBody && reqBody.buildingId, reqBody && reqBody.skinId);
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  ApplyBuildingMoveFxRequest(reqBody) {
    const b = G.applyBuildingFx(reqBody && reqBody.buildingId, reqBody && reqBody.fxId, 'move');
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  ApplyBuildingStreakFxRequest(reqBody) {
    const b = G.applyBuildingFx(reqBody && reqBody.buildingId, reqBody && reqBody.fxId, 'streak');
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  UpdateEnvSkinRequest(reqBody) {
    G.updateEnvSkin(reqBody && reqBody.skin);
    return { body: {} };
  },
  UpdatePlayerChatFrameRequest(reqBody) {
    G.updatePlayerField('chatFrameId', Number(reqBody && reqBody.chatFrameId) || 0);
    return { body: {} };
  },
  ReadPlayerFrameRequest(reqBody) {
    G.updatePlayerField('readFrame', Number(reqBody && reqBody.frameId) || 0);
    return { body: { avatar: [] } };
  },
  PlayerMoveFxRequest() { return { body: {} }; },
  PlayerStreakFxRequest() { return { body: {} }; },
  GetMaturePetRequest() { return { body: {} }; },
  FreePetRequest() { return { body: {} }; },

  // ---- museum / antiques --------------------------------------------------
  AllAntiqueRequest() { return { body: G.antiqueListBody() }; },
  AntiqueRecruitRequest(reqBody) {
    const r = G.antiqueRecruit(Number((reqBody && reqBody.way) || 1));
    const pushes = applyChanges(r.changed);
    for (const a of r.body.reward) {
      if (!a.trans) pushes.push({ name: 'SCAntiqueUpdate', body: { antique: { id: a.antiqueId, star: 1 } } });
    }
    return { body: r.body, pushes };
  },
  AntiqueStarUpRequest(reqBody) {
    const r = G.starUpAntique((reqBody && reqBody.id) || '');
    return {
      body: {},
      pushes: r.ok ? [{ name: 'SCAntiqueUpdate', body: { antique: { id: reqBody.id, star: G.state.antiques[reqBody.id] } } }] : [],
    };
  },
  ActivateAntiqueRequest(reqBody) {
    const r = G.activateAntique((reqBody && reqBody.id) || '');
    return {
      body: {},
      pushes: r.ok ? [{ name: 'SCAntiqueUpdate', body: { antique: { id: reqBody.id, star: G.state.antiques[reqBody.id] } } }] : [],
    };
  },
  AntiqueSuitLevelUpRequest(reqBody) {
    const id = Number((reqBody && reqBody.id) || 0);
    const r = G.levelUpAntiqueSuit(id);
    const level = (G.state.antiqueSuits || {})[id] || 0;
    return {
      body: {},
      pushes: r.ok ? [{ name: 'SCAntiqueSuitUpdate', body: { suit: { id, level, effectiveNum: 0, advEffectValue: 0 } } }] : [],
    };
  },
  AntiqueMasterLevelUpRequest() {
    const r = G.levelUpAntiqueMaster();
    return { body: r.ok ? { master: { level: G.state.antiqueMaster.level, exp: G.state.antiqueMaster.exp } } : {} };
  },
  AntiqueAttrSummaryRequest() { return { body: { items: [], effects: [] } }; },
  AntiqueFragExchangeRequest(reqBody) {
    const r = G.activateAntique((reqBody && reqBody.antiqueId) || '');
    return {
      body: {},
      pushes: r.ok ? [{ name: 'SCAntiqueUpdate', body: { antique: { id: reqBody.antiqueId, star: G.state.antiques[reqBody.antiqueId] } } }] : [],
    };
  },
  GotAntiqueRecruitTaskRequest() { return { body: {} }; },

  // ---- achievements -------------------------------------------------------
  AchievementInfoRequest() { return { body: { task: G.achievementBody() } }; },
  GotAchievementRewardRequest(reqBody) {
    const r = G.claimAchievement(reqBody && reqBody.id);
    const pushes = applyChanges(r.changed);
    if (r.ok) pushes.push({ name: 'SCAchievementUpdate', body: { task: G.achievementBody() } });
    return { body: { reward: { asset: r.assets || [] } }, pushes };
  },

  // ---- shops --------------------------------------------------------------
  ShopInfoRequest(reqBody) { return { body: G.shopInfo(Number((reqBody && reqBody.type) || 0)) }; },
  BuyShopProductRequest(reqBody) {
    const r = G.buyShopProduct(Number((reqBody && reqBody.type) || 0), reqBody && reqBody.id, reqBody && reqBody.num);
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  RefreshShopRequest(reqBody) {
    G.refreshShop(Number((reqBody && reqBody.type) || 0));
    return { body: {} };
  },

  // ---- world map ----------------------------------------------------------
  WorldInfoRequest() {
    const body = deepDefaults('WorldInfoResponse', 5);
    body.fleets = G.worldFleets();
    body.cities = G.worldCities();
    body.bountyCities = [];
    body.fortFund = 0;
    body.blackWaterId = '';
    return { body };
  },
  MyFleetsRequest() { return { body: { fleets: G.worldFleets() } }; },
  MyResFieldsRequest() { return { body: { info: G.worldResFields() } }; },
  AllPirateRequest() { return { body: { pirates: G.worldPirates(), sweepTimes: 0 } }; },
  RadarInfoRequest() { return { body: { radarInfo: G.worldRadarInfo() } }; },
  RadarGetAllRewardsRequest() {
    const changed = G.newChangeSet();
    const assets = G.radarRewards(changed);
    return {
      body: {},
      pushes: [{ name: 'SCRadarUpdate', body: { info: G.worldRadarInfo() } }].concat(applyChanges(changed)),
    };
  },
  RadarGetRewardRequest(reqBody) {
    const changed = G.newChangeSet();
    G.radarRewards(changed);
    return {
      body: {},
      pushes: [{ name: 'SCRadarUpdate', body: { info: G.worldRadarInfo() } }].concat(applyChanges(changed)),
    };
  },
  RadarSendFleetsRequest() { return { body: {} }; },
  WorldResRequest() {
    const body = deepDefaults('WorldResResponse', 4);
    body.resOutputs = [];
    return { body };
  },
  SeasonTaskRequest() {
    const body = deepDefaults('SeasonTaskResponse', 5);
    body.stage = 1;
    body.task = [];
    body.got = [];
    return { body };
  },
  WarDeclarationRequest() { return { body: G.warDeclarationBody() }; },
  TreasureLootListRequest() {
    const body = deepDefaults('TreasureLootListResponse', 4);
    body.treasure = [];
    return { body };
  },
  UniteWorldsPlanRequest() {
    const body = deepDefaults('UniteWorldsPlanResponse', 4);
    body.worldIds = [];
    return { body };
  },
  TradeInfoRequest() { return { body: G.tradeBody() }; },
  TradeBuyRequest(reqBody) {
    const r = G.tradeBuy(reqBody && reqBody.cityId, reqBody && reqBody.goodsId, reqBody && reqBody.buyNum);
    return { body: { player: G.tradeBody().player }, pushes: applyChanges(r.changed) };
  },
  TradeSellRequest(reqBody) {
    const r = G.tradeSell(reqBody && reqBody.pid, reqBody && reqBody.sellNum);
    return { body: { player: G.tradeBody().player }, pushes: applyChanges(r.changed) };
  },
  TradeMoveRequest(reqBody) {
    const cargo = G.tradeMove(reqBody && reqBody.cityId, reqBody && reqBody.mvToCityId);
    return { body: { cargo } };
  },
  TradeSpeedRequest() {
    const cargo = G.tradeSpeed();
    return { body: { moveEndTime: cargo.moveEndTime } };
  },
  TradeTaskRequest() { return { body: {} }; },
  TradeRankRequest() { return { body: {} }; },
  TradeCityRequest(reqBody) { return { body: G.tradeCity(reqBody && reqBody.cityId) }; },
  TradeCargoUpgradeRequest() { return { body: { cargo: G.upgradeTradeCargo() } }; },
  TradeGotTaskRequest(reqBody) {
    const r = G.tradeGotTask(reqBody && reqBody.day);
    return { body: { reward: r.reward, gotTaskId: r.gotTaskId }, pushes: applyChanges(r.changed) };
  },
  TradeBuySpeedItemRequest() { return { body: {} }; },
  TradeGuildRadarRequest() { return { body: {} }; },
  TradeGuildRankRequest() { return { body: {} }; },

  // ---- expedition ---------------------------------------------------------
  ExpeditionInfoRequest() { return { body: G.expeditionBody() }; },
  ExpeditionChallengeRequest(reqBody) {
    const r = G.expeditionChallenge(reqBody && reqBody.raidId, reqBody && reqBody.stageId);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  ExpeditionSweepRequest() {
    const r = G.expeditionSweep();
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  ExpeditionChooseBuffRequest(reqBody) {
    G.expeditionChooseBuff(reqBody && reqBody.raidId, reqBody && reqBody.buffId);
    return { body: G.expeditionBody() };
  },
  ExpeditionGotFinalRewardRequest() {
    const r = G.expeditionFinalReward();
    return { body: { reward: { asset: r.rewards || [] } }, pushes: applyChanges(r.changed) };
  },
  ExpeditionChooseRaidRequest() { return { body: G.expeditionBody() }; },
  ExpeditionSaveFormationRequest(reqBody) {
    const f = G.saveFormation(1, reqBody && reqBody.formation);
    return { body: { formation: f } };
  },

  // ---- hero chips ---------------------------------------------------------
  PutOnChipRequest(reqBody) {
    const r = G.putOnChip(
      (reqBody && reqBody.heroId) || '',
      reqBody && reqBody.pos,
      (reqBody && reqBody.chipId) || '',
      (reqBody && reqBody.downHeroId) || '',
    );
    const pushes = r ? applyChanges(r.changed) : [];
    if (r) {
      const h = G.displayHero(reqBody.heroId);
      if (h) pushes.push({ name: 'SCUpdateHero', body: { heroes: [h].concat(r.heroes || []) } });
    }
    return { body: {}, pushes };
  },
  TakeOffChipRequest(reqBody) {
    const r = G.takeOffChip((reqBody && reqBody.heroId) || '', reqBody && reqBody.pos);
    const pushes = r ? applyChanges(r.changed) : [];
    if (r) {
      const h = G.displayHero(reqBody.heroId);
      if (h) pushes.push({ name: 'SCUpdateHero', body: { heroes: [h] } });
    }
    return { body: {}, pushes };
  },
  ChipUpgradeRequest(reqBody) {
    const r = G.upgradeChip((reqBody && reqBody.chipId) || '', reqBody && reqBody.num);
    return { body: {}, pushes: r ? applyChanges(r.changed) : [] };
  },
  ChipBatchUpgradeRequest() { return { body: {} }; },
  ChipDecomposeRequest(reqBody) {
    const r = G.decomposeChips(reqBody && reqBody.item);
    return { body: { material: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },
  ChipChestOpenRequest(reqBody) {
    const item = reqBody && reqBody.item;
    const r = G.openChipChest(item && item.itemId, item && item.num);
    if (!r) return { body: {} };
    return {
      body: { reward: { asset: r.assets }, addScore: r.addScore, score: r.score },
      pushes: applyChanges(r.changed),
    };
  },
  ChipChestGotScoreRequest() { return { body: {} }; },
  FortListRequest() {
    const body = deepDefaults('FortListResponse', 4);
    body.forts = [];
    return { body };
  },
  GuildShipRequest() {
    const body = deepDefaults('GuildShipResponse', 5);
    body.period = 0;
    body.ship = [];
    body.ownRun = [];
    body.worldShip = [];
    return { body };
  },
  LimitedBossInfoRequest() { return { body: G.limitedBossBody() }; },
  LimitedBossOpenRequest() { return { body: deepDefaults('LimitedBossOpenResponse', 5) }; },
  LimitedBossSendFleetsRequest() {
    return { body: {}, pushes: [{ name: 'SCLimitedBossHp', body: { leftHp: 100000000 } }] };
  },
  LimitedBossRankRequest() {
    return { body: { rankList: [G.limitedBossPlayerRecord(1)], myRecord: G.limitedBossPlayerRecord(1) } };
  },
  LimitedBossGetRewardRequest() {
    const changed = G.newChangeSet();
    G.grantAsset('GOLD', 300, changed);
    return { body: { reward: { asset: [G.asset('GOLD', 300)] } }, pushes: applyChanges(changed) };
  },

  // ---- ultra raid ---------------------------------------------------------
  UltraInfoRequest() { return { body: G.ultraBody() }; },
  UltraEnemyRequest() { return { body: G.ultraEnemyForm() }; },
  UltraFightRequest(reqBody) {
    const r = G.ultraFight(reqBody && reqBody.lv, reqBody && reqBody.affixId);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  UltraRankRequest() { return { body: { items: [], maxPage: 1 } }; },
  GotUltraScoreRewardRequest() {
    const r = G.ultraScoreReward();
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  UltraSaveFormationRequest(reqBody) {
    const f = G.saveFormation(1, reqBody && reqBody.formation);
    return { body: { formation: f } };
  },
  UltraFormationSequenceRequest() { return { body: {} }; },
  UltraExtremeRequest() { return { body: deepDefaults('UltraExtremeResponse', 4) }; },

  // ---- city war -----------------------------------------------------------
  CityFortInfoRequest(reqBody) { return { body: G.cityFortBody(reqBody && reqBody.cityId) }; },
  BuildFortRequest(reqBody) {
    G.buildFort(reqBody && reqBody.cityId, reqBody && reqBody.type);
    return { body: G.cityFortBody(reqBody && reqBody.cityId) };
  },
  FinishFortRequest(reqBody) {
    G.finishFort(reqBody && reqBody.cityId);
    return { body: G.cityFortBody(reqBody && reqBody.cityId) };
  },
  DemolishFortRequest(reqBody) {
    G.demolishFort(reqBody && reqBody.cityId);
    return { body: G.cityFortBody(reqBody && reqBody.cityId) };
  },
  DonateFortRequest(reqBody) {
    const r = G.donateFort(reqBody && reqBody.cityId, reqBody && reqBody.item);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  DeclareWarRequest(reqBody) {
    G.declareWar(reqBody && reqBody.cityId);
    return { body: G.warDeclarationBody() };
  },
  CancelDeclareWarRequest(reqBody) {
    G.cancelWar(reqBody && reqBody.cityId);
    return { body: G.warDeclarationBody() };
  },
  SetAssembleCityRequest(reqBody) {
    G.setAssembleCity(reqBody && reqBody.cityId);
    return { body: G.warDeclarationBody() };
  },
  CityDefenceRequest() { return { body: {} }; },
  CityRecruitDefenceRequest() { return { body: {} }; },
  MoveFleetsToCityRequest() { return { body: {} }; },
  GuildImpeachFightRequest() {
    return {
      body: {
        isWin: true,
        initialData: G.buildBattle(19, G.state.player.mainlineStage, 0.35),
        impeachEndTime: Math.floor(Date.now() / 1000) + 86400,
      },
    };
  },

  // ---- chip mines ---------------------------------------------------------
  ChipMineListRequest() { return { body: { chipMines: G.chipMineList() } }; },
  ChipMineRequest() { return { body: G.chipMineBody() }; },
  ChipMineRewardRequest() {
    const r = G.chipMineReward();
    return {
      body: { rewardInfo: r.rewardInfo },
      pushes: [{ name: 'SCChipMineRewardInfo', body: { maxRewardTimes: r.rewardInfo.maxRewardTimes } }].concat(applyChanges(r.changed)),
    };
  },
  ChipMineSendFleetRequest() { return { body: G.chipMineBody() }; },
  ChipMineRetreatRequest() { return { body: G.chipMineBody() }; },

  // ---- tournament ---------------------------------------------------------
  TournamentRankingRequest(reqBody) {
    return {
      body: {
        contestId: (reqBody && reqBody.contestId) || 1,
        seq: 1,
        item: [],
        nextContestTime: Math.floor(Date.now() / 1000) + 3600,
      },
    };
  },
  TournamentShopInfoRequest() { return { body: { product: G.shopInfo(1).product } }; },
  TournamentShopBuyRequest(reqBody) {
    const r = G.buyShopProduct(1, reqBody && reqBody.id, reqBody && reqBody.num);
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  TournamentGroupScheduleRequest() { return { body: {} }; },
  TournamentKnockoutScheduleRequest() { return { body: {} }; },
  TournamentFinalScheduleRequest() { return { body: deepDefaults('TournamentFinalScheduleResponse', 4) }; },
  TournamentFormationRequest() { return { body: { team: [] } }; },
  TournamentSaveFormationRequest(reqBody) {
    G.saveFormation(1, reqBody && reqBody.formation);
    return { body: {} };
  },
  WorldBossInfoRequest() {
    const cfg = (G.TABLES.WorldBossCfg || [])[0] || {};
    const body = deepDefaults('WorldBossInfoResponse', 5);
    body.info = {
      bossId: Number(cfg.bossId) || 1,
      gridIdx: 300,
      bestDamage: 0,
      gotRewardLevel: 0,
    };
    return { body };
  },
  ExitWorldMapRequest() { return { body: {} }; },

  // ---- guild --------------------------------------------------------------
  AllGuildAbstractionRequest() { return { body: { guilds: G.guildAbstractions() } }; },
  GuildInfoRequest() {
    return {
      body: {
        guild: G.guildDetail(),
        myTitle: 1,
        impeachEndTime: 0,
        gotTitle: 0,
        gotTitleTime: 0,
        fortFund: 0,
        anonymous: false,
      },
    };
  },
  GuildMemberRequest() { return { body: G.guildMembers() }; },
  ModifyGuildNameRequest(reqBody) {
    G.renameGuild(reqBody && reqBody.name);
    return { body: {} };
  },
  ModifyGuildFlagRequest(reqBody) {
    G.setGuildFlag(reqBody && reqBody.flag);
    return { body: {} };
  },
  GuildTechInfoRequest() { return { body: { tech: G.guildTechList() } }; },
  UpgradeGuildTechRequest(reqBody) {
    const tech = G.upgradeGuildTech(reqBody && reqBody.techId);
    return { body: { tech }, pushes: [] };
  },
  GuildOrderRequest() {
    return { body: G.guildOrderBody() };
  },
  FinishGuildOrderRequest() {
    const r = G.finishGuildOrder();
    return { body: { reward: r.reward }, pushes: applyChanges(r.changed) };
  },
  ModifyGuildAnnouncementRequest(reqBody) {
    G.setGuildAnnouncement(reqBody && reqBody.announcement);
    return { body: {} };
  },
  ChangeGuildMemberTitleRequest(reqBody) {
    const body = G.setGuildMemberTitle(reqBody && reqBody.memberId, reqBody && reqBody.title);
    return { body };
  },
  GuildAidListRequest() { return { body: { askItems: [], lastReadAskTime: Math.floor(Date.now() / 1000) } }; },
  GuildAidAskRequest() { return { body: {} }; },
  GuildAidHelpRequest() { return { body: {} }; },
  GotGuildWelfarePackRequest() {
    const r = G.guildWelfareReward();
    return { body: { reward: r.reward, lastGotTime: r.lastGotTime }, pushes: applyChanges(r.changed) };
  },
  SetGuildRecommendRequest() { return { body: {} }; },
  LeaveGuildRequest() { return { body: {} }; },
  KickOutGuildRequest() { return { body: {} }; },
  DissolveGuildRequest() { return { body: {} }; },
  GuildLeaderBoardRequest() { return { body: deepDefaults('GuildLeaderBoardResponse', 4) }; },
  GuildCityInfoRequest() { return { body: deepDefaults('GuildCityInfoResponse', 4) }; },

  // ---- hero appointment ---------------------------------------------------
  AppointInfoRequest() { return { body: G.appointBody() }; },
  AppointHeroRequest(reqBody) {
    G.appointHero((reqBody && reqBody.heroId) || '', reqBody && reqBody.posId);
    return { body: {} };
  },
  UnAppointHeroRequest(reqBody) {
    G.unappointHero((reqBody && reqBody.heroId) || '');
    return { body: {} };
  },
  AutoAppointRequest() { G.autoAppoint(); return { body: {} }; },
  AutoUnAppointRequest() { G.unappointHero(''); return { body: {} }; },
  AppointPriorRequest() { return { body: {} }; },
  UnAppointPriorRequest() { return { body: {} }; },

  // ---- season / week ------------------------------------------------------
  SeasonTaskStageRequest() { return { body: { stage: 1 } }; },
  SeasonRankInfoRequest() {
    const now = Math.floor(Date.now() / 1000);
    return {
      body: {
        startTime: now - 3 * 86400,
        midEndTime: now + 10 * 86400,
        endTime: now + 28 * 86400,
        seasonTaskStage: 1,
        midAutoGrantTime: now + 10 * 86400,
        autoGrantTime: now + 28 * 86400,
      },
    };
  },
  SeasonCardRequest() { return { body: { isPaid: false, gotDaily: false, customId: [] } }; },
  WeekInfoRequest() {    const now = Math.floor(Date.now() / 1000);
    return {
      body: {
        activityTime: [1, 2, 3, 4].map((type) => ({ type, period: 1, startTime: now - 86400, endTime: now + 6 * 86400 })),
      },
    };
  },
  WeekOrderInfoRequest() { return { body: G.weekOrderBody() }; },
  FinishWeekOrderRequest() {
    const r = G.finishWeekOrder();
    return { body: { randomRwdId: r.randomRwdId, newOrder: r.newOrder }, pushes: applyChanges(r.changed) };
  },
  WeekOrderGotFinalRequest() {
    const r = G.finishWeekOrderFinal();
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  MonthCardRequest() { return { body: { cardItem: [] } }; },
  EnvSkinListRequest() { return { body: { skins: [] } }; },
  CounterInfoRequest() { return { body: { counters: [] } }; },
  LimitTicketRequest() { return { body: { tickets: [] } }; },
  ChannelRewardInfoRequest() { return { body: { rewardInfo: [], wxForumCheckTimes: 0 } }; },
  PlayerFrameRequest() { return { body: { avatar: [] } }; },
  ChurnInfoRequest() { return { body: deepDefaults('ChurnInfoResponse', 4) }; },
  UltraOpenRequest() { return { body: deepDefaults('UltraOpenResponse', 4) }; },
  SuppliesRequest() { return { body: { Supply: G.supplyList() } }; },
  SupplyProduceRequest() {
    const s = G.produceSupply();
    return { body: {}, pushes: s ? [{ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(s)] } }] : [] };
  },
  SupplySeniorProduceRequest() {
    const s = G.produceSupply();
    return { body: {}, pushes: s ? [{ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(s)] } }] : [] };
  },
  SupplyComposeRequest(reqBody) {
    const r = G.composeSupply(reqBody && reqBody.uids);
    return { body: {}, pushes: r.supply ? [{ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(r.supply)] } }] : [] };
  },
  SupplyBatchComposeRequest() { return { body: {} }; },
  SupplyExchangeRequest() { return { body: {} }; },
  SupplyLockRequest(reqBody) {
    const s = G.lockSupply(reqBody && reqBody.uid, reqBody && reqBody.lock);
    return { body: {}, pushes: s ? [{ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(s)] } }] : [] };
  },
  PutOnSupplyRequest(reqBody) {
    const s = G.putOnSupply((reqBody && reqBody.heroId) || '', reqBody && reqBody.uid, reqBody && reqBody.pos);
    const pushes = [];
    if (s) {
      pushes.push({ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(s)] } });
      const h = G.displayHero(s.heroId);
      if (h) pushes.push({ name: 'SCUpdateHero', body: { heroes: [h] } });
    }
    return { body: {}, pushes };
  },
  TakeOffSupplyRequest(reqBody) {
    const s = G.takeOffSupply((reqBody && reqBody.heroId) || '', reqBody && reqBody.uid);
    return { body: {}, pushes: s ? [{ name: 'SCUpdateSupply', body: { supply: [G.supplyBody(s)] } }] : [] };
  },
  TakeOffAllSupplyRequest(reqBody) {
    const list = G.takeOffAllSupplies((reqBody && reqBody.heroId) || '');
    return { body: {}, pushes: list.length ? [{ name: 'SCUpdateSupply', body: { supply: list.map(G.supplyBody) } }] : [] };
  },

  // ---- museum -------------------------------------------------------------
  // ---- homeland ----------------------------------------------------------
  HomelandRequest() { return { body: G.homelandBody() }; },
  HomelandLevelUpRequest() { return { body: { level: G.homelandLevelUp() } }; },
  HomelandTechUpRequest() { return { body: { techLevel: G.homelandTechUp() } }; },
  HomelandShopRequest() { return { body: G.homelandShop() }; },
  HomelandShopBuyRequest(reqBody) {
    const r = G.buyHomelandShop(reqBody && reqBody.id, reqBody && reqBody.num);
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  HomelandPutRequest(reqBody) {
    G.homelandPut(reqBody && reqBody.ornaId, reqBody && reqBody.floor, reqBody && reqBody.pos, reqBody && reqBody.index);
    return { body: {} };
  },
  HomelandRemoveRequest(reqBody) {
    G.homelandRemove(reqBody && reqBody.floor, reqBody && reqBody.index);
    return { body: {} };
  },
  HomelandPutHeroRequest(reqBody) {
    G.homelandPutHero(reqBody && reqBody.hero, !!(reqBody && reqBody.on));
    return { body: {} };
  },
  HomelandFinishTaskRequest(reqBody) {
    const r = G.homelandFinishTask(reqBody && reqBody.taskId);
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  HomelandVisitRequest() { return { body: G.homelandVisit() }; },
  HomelandUnlockRequest() { return { body: {} }; },

  // ---- battle pass (placeholder score only) -------------------------------
  BattlePassRequest() {
    return {
      body: {
        got: [],
        activePay: false,
        score: G.ensureWeekly().activity,
        endTime: Math.floor(Date.now() / 1000) + 30 * 86400,
      },
    };
  },
  BattlePassGotRewardRequest() { return { body: { got: [], reward: { asset: [] } } }; },
  BattlePassBuyLevelRequest() { return { body: {} }; },
  WeekBattlePassInfoRequest() {
    const d = G.ensureDaily();
    return {
      body: {
        got: [],
        activePay: false,
        score: G.ensureWeekly().activity,
        task: (G.TABLES.WeekPassTaskCfg || []).map((t) => {
          const daily = (G.TABLES.DailyTaskCfg || []).find((x) => x.type === t.type);
          const progress = daily ? (d.tasks[daily.taskId] || 0) : 0;
          return { taskId: Number(t.taskId), progress: Math.min(progress, Number(t.target) || 1), isGot: false };
        }),
      },
    };
  },
  WeekBattlePassFinishTaskRequest() { return { body: {} }; },
  WeekBattlePassGotRewardRequest() { return { body: { got: [], reward: { asset: [] } } }; },

  MuseumInfoRequest() { return { body: G.museumBody() }; },
  MuseumCollectRevenueRequest() {
    const r = G.museumCollect();
    return {
      body: { collected: r.collected },
      pushes: [{ name: 'SCMuseumRevenueUpdate', body: { uncollectedRevenue: 0 } }].concat(applyChanges(r.changed)),
    };
  },
  MuseumUpgradeCaseRequest(reqBody) {
    const r = G.museumUpgradeCase(Number((reqBody && reqBody.caseIndex) || 1));
    return { body: {}, pushes: [{ name: 'MuseumCaseUpdateResponse', body: { cases: G.museumCasesBody() } }] };
  },
  MuseumFinishCaseUpgradeRequest(reqBody) {
    G.museumFinishCase(Number((reqBody && reqBody.caseIndex) || 1));
    return { body: {}, pushes: [{ name: 'MuseumCaseUpdateResponse', body: { cases: G.museumCasesBody() } }] };
  },
  MuseumSpeedUpCaseRequest(reqBody) {
    G.museumFinishCase(Number((reqBody && reqBody.caseIndex) || 1));
    return { body: {}, pushes: [{ name: 'MuseumCaseUpdateResponse', body: { cases: G.museumCasesBody() } }] };
  },
  MuseumExhibitRequest(reqBody) {
    G.museumExhibit(Number((reqBody && reqBody.caseIndex) || 1), (reqBody && reqBody.antiqueId) || '');
    const body = G.museumBody();
    return {
      body: {},
      pushes: [
        { name: 'MuseumCaseUpdateResponse', body: { cases: G.museumCasesBody() } },
        { name: 'SCMuseumPopularityChanged', body: { newPopularity: body.popularity } },
      ],
    };
  },
  MuseumUpgradeExhibitionRequest() {
    G.museumUpgradeExhibition();
    return { body: {}, pushes: [{ name: 'MuseumCaseUpdateResponse', body: { cases: G.museumCasesBody() } }] };
  },
  MuseumUpgradeKeywordRequest(reqBody) {
    G.museumUpgradeKeyword(Number((reqBody && reqBody.keywordType) || 1));
    return { body: G.museumBody() };
  },
  MuseumStartExploreRequest(reqBody) {
    const exp = G.museumStartExplore(reqBody && reqBody.stageId, reqBody && reqBody.heroIds, reqBody && reqBody.factor);
    return { body: { expedition: exp } };
  },
  MuseumSpeedUpExploreRequest(reqBody) {
    const exp = G.museumStartExplore(reqBody && reqBody.stageId, [], 1);
    return { body: { expedition: exp } };
  },
  MuseumCompleteExploreRequest(reqBody) {
    const r = G.museumCompleteExplore(reqBody && reqBody.stageId);
    if (!r) return { body: {} };
    return {
      body: {
        grade: 1,
        progressGain: r.progress || 0,
        fixedReward: { asset: r.rewards || [] },
        randomReward: { asset: [] },
        fixedRewardBonus: 0,
        randomRewardCount: 0,
        factor: 1,
      },
      pushes: applyChanges(r.changed),
    };
  },
  MuseumRewardRequest(reqBody) {
    const r = G.museumReward(reqBody && reqBody.stageId);
    if (!r) return { body: {} };
    return {
      body: {
        reward: { asset: r.rewards || [] },
        exploreStage: { stageId: r.stageId, progress: r.progress || 0, expedition: null },
      },
      pushes: applyChanges(r.changed),
    };
  },
  MuseumClaimAchievementRequest() { return { body: {} }; },

  // ---- trials / hero raids / world boss -----------------------------------
  TrialRaidInfoRequest() { return { body: G.trialInfo() }; },
  TrialRaidChallengeRequest(reqBody) {
    const r = G.trialChallenge(reqBody && reqBody.raidId, reqBody && reqBody.stageId);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  TrialRaidBuySweepRequest() {
    const r = G.trialSweep();
    return { body: {}, pushes: applyChanges(r.changed) };
  },
  HeroRaidChallengeRequest(reqBody) {
    const r = G.heroRaidChallenge(reqBody && reqBody.raidId, reqBody && reqBody.stageId);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  HeroRaidPrizeRequest() { return { body: {} }; },
  HeroRaidGotRewardRequest() { return { body: {} }; },
  HeroRaidOrderRequest() {
    return { body: { order: { orderId: 1, gotOrderId: 0, gotTimes: 0 }, reward: { asset: [] } } };
  },
  HeroRaidGotOrderRewardRequest() { return { body: {} }; },
  HeroRaidFinishOrderRequest() { return { body: {} }; },
  ChallengeWorldBossRequest(reqBody) {
    const r = G.challengeWorldBoss(reqBody && reqBody.fleetBuildingIds);
    return {
      body: {},
      pushes: [{
        name: 'SCWorldBossInfo',
        body: { info: { bossId: 1, gridIdx: 300, bestDamage: r.bestDamage, gotRewardLevel: 0 } },
      }],
    };
  },
  WorldBossGetDamageRewardRequest() { return { body: {} }; },
  WorldBossPlayerRankRequest() { return { body: { rankList: [] } }; },
  WorldBossGuildRankRequest() { return { body: { rankList: [] } }; },
  WorldBossDamageInfoRequest() { return { body: {} }; },

  AfkInfoRequest() { return { body: G.afkBody() }; },
  DrawAfkRewardRequest() {
    const r = G.drawAfk();
    G.dailyEvent('领取挂机收益', 1);
    return { body: r.body, pushes: applyChanges(r.changed) };
  },
  UpgradeAfkLevelRequest(reqBody) {
    return { body: G.upgradeAfkLevel(reqBody && reqBody.level) };
  },
  DrawAfkLevelRewardRequest(reqBody) {
    const r = G.drawAfkLevelReward(reqBody && reqBody.level);
    return { body: { rewardedLevel: r.rewardedLevel, reward: r.reward }, pushes: applyChanges(r.changed) };
  },
  ClickGoldRequest(reqBody) {
    const r = G.clickGold(reqBody && reqBody.times, !!(reqBody && reqBody.free));
    return { body: { result: r.result }, pushes: applyChanges(r.changed) };
  },

  DrawDailyTaskRewardRequest(reqBody) {
    const r = G.drawDailyTask(reqBody && reqBody.id);
    const pushes = applyChanges(r.changed);
    if (r.task) pushes.push({ name: 'SCDailyTaskUpdate', body: { task: r.task } });
    return { body: { activity: r.activity }, pushes };
  },

  PickUpFloaterRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.pickFloaters((reqBody && reqBody.floaterId) || []);
    const pushes = applyChanges(r.changed);
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return {
      body: { reward: { asset: r.assets }, deniedFloaterIds: r.denied },
      pushes,
    };
  },

  EndSalvageRequest(reqBody) {
    const snap = G.taskSnapshot();
    const ids = ((reqBody && reqBody.pickedFloaters) || []).map((p) => p.floaterId);
    // The salvage minigame spawns its own floaters; grant them by config
    // without requiring them to exist on the shared water surface.
    const changed = G.newChangeSet();
    const assets = [];
    for (const id of ids) {
      const item = G.floaterItemId(id);
      if (!item) continue;
      G.grantAsset(item, 1, changed);
      assets.push(G.asset(item, 1));
    }
    const pushes = applyChanges(changed);
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: { rewards: { asset: assets }, overflowedItems: [] }, pushes };
  },

  BuildBuildingRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.startBuild(reqBody && reqBody.buildingId);
    const pushes = applyChanges(r.changed);
    // The response callback (BuildUtil) snapshots the building model to show
    // the countdown, so the updated model must reach the client first.
    const prePushes = r.building ? [{ name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(r.building)] } }] : [];
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: {}, prePushes, pushes };
  },

  UpgradeBuildingRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.startUpgrade(reqBody && reqBody.buildingId);
    const pushes = applyChanges(r.changed);
    const prePushes = r.building ? [{ name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(r.building)] } }] : [];
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: {}, prePushes, pushes };
  },

  FinishUpgradeBuildingRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.finishUpgrade(reqBody && reqBody.buildingId);
    const pushes = r ? applyChanges(r.changed) : [];
    const prePushes = r && r.building ? [{ name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(r.building)] } }] : [];
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: {}, prePushes, pushes };
  },

  SpeedUpUpgradeBuildingRequest(reqBody) {
    const snap = G.taskSnapshot();
    const r = G.finishUpgrade(reqBody && reqBody.buildingId);
    const pushes = r ? applyChanges(r.changed) : [];
    const prePushes = r && r.building ? [{ name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(r.building)] } }] : [];
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: {}, prePushes, pushes };
  },

  CollectBuildingProductRequest(reqBody) {
    const snap = G.taskSnapshot();
    const ids = (reqBody && reqBody.buildingId) || [];
    const changed = G.newChangeSet();
    const reward = [];
    for (const id of ids) {
      const b = G.findBuilding(id);
      if (!b) continue;
      const prod = G.buildingProduct(b);
      if (!prod) continue;
      const assets = [];
      for (const a of prod.assets) {
        G.grantAsset(a.id, a.num, changed);
        assets.push(a);
      }
      b.productStartTime = G.nowSec();
      reward.push({ buildingId: id, product: { asset: assets } });
    }
    G.save();
    const pushes = applyChanges(changed);
    if (G.taskChangedSince(snap)) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: { reward, overflowItem: [] }, pushes };
  },

  StartFactoryProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    if (!b) return { body: {}, pushes: [] };
    const unlock = G.BuildingUnlockCfg.get(b.buildingId);
    const cfg = ((G.ProduceByType.get(unlock && unlock.buildingType) || [])
      .find((r) => r.itemId === reqBody.productId));
    const changed = G.newChangeSet();
    if (cfg && cfg.costItem && !G.spendList(cfg.costItem)) {
      // Not enough materials: leave the queue untouched.
      return { body: {}, pushes: [] };
    }
    const t = G.nowSec();
    b.factory = b.factory || { factoryQ: [], finishedProducts: [] };
    b.factory.factoryQ = b.factory.factoryQ || [];
    b.factory.finishedProducts = b.factory.finishedProducts || [];
    // Timed-out entries go to the collectable tray first so they no longer
    // occupy a slot.
    G.settleFactory(b);
    if (b.factory.factoryQ.length >= G.produceQueueCap()) {
      return { body: {}, pushes: [G.buildingPush([b])] };
    }
    b.factory.factoryQ.push({
      idx: b.factory.factoryQ.length,
      productId: reqBody.productId,
      finishTime: t + (cfg ? Math.min(cfg.produceTime || 60, 120) : 60),
    });
    G.state.stats.produced = (G.state.stats.produced || 0) + 1;
    G.save();
    return {
      body: {},
      pushes: [
        ...applyChanges(changed),
        { name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(b)] } },
      ],
    };
  },

  GainFactoryProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    const changed = G.newChangeSet();
    const assets = [];
    if (b && b.factory) {
      // The reward tray is factory.finishedProducts; settle any queue entry
      // whose timer ran out, then hand the tray contents to the player.
      G.settleFactory(b);
      const done = b.factory.finishedProducts || [];
      b.factory.finishedProducts = [];
      for (const fp of done) {
        const num = Math.max(1, Number(fp.num) || 1);
        G.grantAsset(fp.id, num, changed);
        assets.push(G.asset(fp.id, num));
        G.bumpTask('produce', fp.id, num);
      }
      G.save();
    }
    return {
      body: { products: { asset: assets } },
      pushes: [
        ...applyChanges(changed),
        { name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } },
        ...(b ? [{ name: 'SCUpdateWaterBuilding', body: { building: [G.buildingBody(b)] } }] : []),
      ],
    };
  },

  SetFactoryAutoProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    if (b) {
      b.factory = b.factory || { factoryQ: [], finishedProducts: [] };
      b.factory.autoProductId = reqBody.productId || '';
      G.save();
    }
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  CancelFactoryAutoProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    if (b && b.factory) {
      b.factory.autoProductId = '';
      G.save();
    }
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  BuyFactoryAutoProduceRequest() {
    G.state.autoProduceEndTime = G.nowSec() + 8 * 3600;
    G.state.autoProduceForever = false;
    G.save();
    return { body: {}, pushes: [] };
  },
  CancelFactoryProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    if (b && b.factory) {
      const idx = Number(reqBody && reqBody.index);
      if (Number.isFinite(idx) && idx >= 0) b.factory.factoryQ = (b.factory.factoryQ || []).filter((j) => j.idx !== idx);
      else b.factory.factoryQ = [];
      G.save();
    }
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },
  SpeedUpFactoryProduceRequest(reqBody) {
    const b = G.findBuilding(reqBody && reqBody.buildingId);
    if (b && b.factory) {
      const idx = Number(reqBody && reqBody.index);
      const useNum = Math.max(1, Number((reqBody.speedUp && reqBody.speedUp.useNum) || 1));
      for (const j of b.factory.factoryQ || []) {
        if (!Number.isFinite(idx) || j.idx === idx) {
          j.finishTime = Math.max(G.nowSec(), (j.finishTime || 0) - 60 * useNum);
        }
      }
      G.save();
    }
    return { body: {}, pushes: b ? [G.buildingPush([b])] : [] };
  },

  // ---- worker orders (居民需求) -----------------------------------------
  FinishWorkerOrderRequest(reqBody) {
    const r = G.finishWorkerOrder(reqBody && reqBody.index);
    const pushes = [];
    if (r.ok) {
      pushes.push(...applyChanges(r.changed));
      pushes.push({ name: 'SCWorkerOrder', body: { order: G.workerOrderBody() } });
      pushes.push({ name: 'SCOrderOfTheDay', body: { orderOfTheDay: G.orderOfTheDayBody() } });
      if (r.taskChanged) pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    }
    return { body: { reward: { asset: r.assets } }, pushes };
  },
  DenyOrderRequest(reqBody) {
    const ok = G.denyWorkerOrder(reqBody && reqBody.index);
    return {
      body: {},
      pushes: ok ? [{ name: 'SCWorkerOrder', body: { order: G.workerOrderBody() } }] : [],
    };
  },
  SpeedUpOrderRequest(reqBody) {
    const ok = G.speedUpWorkerOrder(reqBody && reqBody.index);
    return {
      body: {},
      pushes: ok ? [{ name: 'SCWorkerOrder', body: { order: G.workerOrderBody() } }] : [],
    };
  },
  GetNextOrderOTDRewardRequest() {
    const r = G.claimOrderDailyReward();
    const pushes = applyChanges(r.changed);
    if (r.ok) pushes.push({ name: 'SCOrderOfTheDay', body: { orderOfTheDay: G.orderOfTheDayBody() } });
    return { body: { reward: { asset: r.assets } }, pushes };
  },

  DrawDailyRewardRequest(reqBody) {
    const r = G.drawActivityReward('daily', reqBody && reqBody.index);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },
  DrawWeeklyRewardRequest(reqBody) {
    const r = G.drawActivityReward('weekly', reqBody && reqBody.index);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },
  GetDailyRewardRequest() {
    // Cross-rank daily reward popup: hand out a small gold/EXP package.
    const changed = G.newChangeSet();
    const assets = [G.asset('GOLD', 200), G.asset('EXP', 40)];
    G.grantAsset('GOLD', 200, changed);
    G.grantAsset('EXP', 40, changed);
    return { body: { reward: { asset: assets } }, pushes: applyChanges(changed) };
  },
  DrawNewbieLoginRewardRequest(reqBody) {
    const day = Number(reqBody && reqBody.day) || 1;
    G.state.newbieDays = G.state.newbieDays || [];
    const changed = G.newChangeSet();
    let assets = [];
    let unlocked = false;
    if (G.state.newbieDays.indexOf(day) < 0) {
      const row = (G.TABLES.Newbie7DaysLoginCfg || []).find((r) => Number(r.day) === day);
      if (row) {
        assets = G.grantList(row.reward, changed);
        if (row.heroId) { G.unlockHero(row.heroId); unlocked = true; }
        G.state.newbieDays.push(day);
        G.save();
      }
    }
    const pushes = applyChanges(changed);
    if (unlocked) pushes.push({ name: 'SCUpdateHero', body: { heroes: G.allHeroes() } });
    return { body: { reward: { asset: assets } }, pushes };
  },
  MonthCardDailyRewardRequest() {
    const changed = G.newChangeSet();
    const assets = G.grantList([['RUBY', 100], ['GOLD', 1000]], changed);
    return { body: { reward: { asset: assets } }, pushes: applyChanges(changed) };
  },
  DailyGiftPackRequest() {
    return {
      body: {
        boughtPack: [],
        drawnPack: [],
        resetTime: Math.floor(Date.now() / 1000) + 86400,
        heroId: '',
      },
    };
  },

  // No DrawMainTaskRewardResponse exists in the protocol; the client just
  // reads reward.asset off whichever reply arrives, and GotRewardResponse is
  // the shared shape for that.
  DrawMainTaskRewardRequest() {    const r = G.claimMainTask();
    const pushes = applyChanges(r.changed);
    const advanced = G.advanceTaskIfDone();
    pushes.push({ name: 'SCMainTaskUpdate', body: { task: G.mainTaskBody() } });
    return { body: { reward: { asset: r.assets } }, pushes };
  },

  GotBranchTaskRewardRequest() {
    return { body: { reward: { asset: [] } } };
  },

  // Shop / "buy missing goods" popups. Price is taken from ItemPriceCfg and
  // deducted from RUBY; the purchased goods are granted and pushed back.
  CommonBuyGoodsRequest(reqBody) {
    const r = G.buyGoods(reqBody && reqBody.goods);
    return { body: { reward: { asset: r.assets } }, pushes: applyChanges(r.changed) };
  },

  // The diamond/coupon shop asks the server for a pay order before it opens
  // the platform payment sheet. Locally nothing is paid: the pack is credited
  // right away and the delivery push the client waits for is sent next. The
  // shop's labels/prices stay untouched; only the payment step is skipped.
  EWorldPayOrderIdRequest(reqBody) {
    const productId = String((reqBody && reqBody.productId) || '');
    const r = G.grantCharge(productId);
    const pushes = applyChanges(r.changed);
    if (r.ok) {
      pushes.push({
        name: 'SCEWorldOrderDelivery',
        body: {
          sdkOrderNo: r.orderNo,
          productId,
          orderNo: r.orderNo,
          reward: { assetPackage: { asset: r.assets } },
        },
      });
    }
    return {
      body: {
        openId: 'local',
        orderNo: r.orderNo,
        amount: Math.round((r.price || 0) * 100),
        serverId: '1',
        sign: 'local',
        cpExtend: '',
      },
      pushes,
    };
  },
};

// Response name override for requests without a matching *Response type.
function responseNameFor(reqName) {
  // Requests whose reply is a shared reward/ok envelope.
  if (reqName === 'DrawMainTaskRewardRequest'
    || reqName === 'GotBranchTaskRewardRequest'
    || reqName === 'QuickGotReadEmailRequest'
    || reqName === 'FillCargoShipRequest'
    || reqName === 'ExpeditionGotFinalRewardRequest'
    || reqName === 'LimitedBossGetRewardRequest'
    || reqName === 'DrawDailyRewardRequest'
    || reqName === 'DrawWeeklyRewardRequest'
    || reqName === 'GetDailyRewardRequest'
    || reqName === 'GotOpenRankRewardRequest'
    || reqName === 'GotHeroShowSkillRequest'
    || reqName === 'MonthCardDailyRewardRequest'
    || reqName === 'DrawNewbieLoginRewardRequest'
    || reqName === 'GotStormTaskRewardRequest'
    || reqName === 'GetNextOrderOTDRewardRequest') return 'GotRewardResponse';
  const guess = reqName.replace(/Request$/, 'Response');
  return T[guess] ? guess : 'OkResponse';
}

function buildResponse(reqName, reqBody) {
  const respName = responseNameFor(reqName);
  const handler = handlers[reqName];
  let body = handler ? handler(reqBody) : null;
  let pushes = [];
  let prePushes = [];
  if (body && body.body !== undefined) {
    pushes = body.pushes || [];
    prePushes = body.prePushes || [];
    body = body.body;
  }
  if (!body) {
    body = deepDefaults(respName, 5);
    // Any *ResetTime field left at 0 makes models think the daily/weekly reset
    // is overdue and re-request forever, so push it one day into the future.
    const nowSec = Math.floor(Date.now() / 1000);
    for (const f of fieldsOf(respName).scalar) {
      if (/reset(time)?$/i.test(f.field)) body[f.field] = nowSec + 86400;
    }
  }
  return { name: respName, body, prePushes, pushes };
}

// ---- session / transport -------------------------------------------------
// The client enforces a strictly increasing receive sequence number and never
// resets it on reconnect, so the server must never go backwards - not even
// across connections. One global cursor handles both.
const SEQ_FILE = process.env.SEQ_FILE || 'seq.json';
let lastAcked = 0;
let seqCursor = 0;
try {
  if (process.env.RESUME) {
    lastAcked = Number(process.env.RESUME) || 0;
    seqCursor = lastAcked;
  } else if (fs.existsSync(SEQ_FILE)) {
    const s = JSON.parse(fs.readFileSync(SEQ_FILE, 'utf8'));
    lastAcked = Number(s.lastAcked) || 0;
    // The client has no reconnect-time seq negotiation: it keeps counting
    // from the last message it accepted. The best predictor of what it will
    // accept next is the last number *we sent* (cursor), not the last ack.
    seqCursor = Number(s.cursor) || lastAcked;
  }
} catch {}
let seqDirty = false;
function nextSeq() {
  seqCursor += 1;
  // Persist immediately: there is no ack-driven sync, so this file is the
  // only thing that keeps the next server run aligned with the client.
  saveSeq();
  return seqCursor;
}
function saveSeq() {
  try { fs.writeFileSync(SEQ_FILE, JSON.stringify({ lastAcked, cursor: seqCursor })); } catch {}
  seqDirty = false;
}
// Persist the cursor periodically instead of on every message.
const seqTimer = setInterval(() => { if (seqDirty) saveSeq(); }, 1000);
seqTimer.unref();
process.on('exit', () => { if (seqDirty) saveSeq(); });

function loginResponse() {
  // Build PlayerInfo from the schema so nested messages (vip, avatar,
  // paidMoney, refund) and their scalar fields are all present.
  const pi = deepDefaults('PlayerInfo', 5);
  G.ensureStarterHero();
  G.ensureHeroExpSupply();
  G.ensureStarterPet();
  G.ensureGuild();
  const p = G.state.player;
  Object.assign(pi, {
    playerId: p.playerId,
    nickname: p.name,
    level: p.level,
    exp: p.exp,
    power: p.power,
    mainlineStage: p.mainlineStage,
    guildId: (G.state.guild && G.state.guild.id) || 0,
    // WorldIdRule.getSeason() = floor(worldId / 1e6) % 1000, and every season
    // table starts at 1. worldId=1 therefore means "season 0" and SeasonUtil
    // lookups (recruit task list, guild tech, equip make, ...) return undefined,
    // which crashes e.g. RecruitView._refreshTask on i.find(). Encode season 1.
    worldId: 1000001,
    bornWorldId: 1000001,
    roleCreateTime: p.createTime,
    newRole: false,
  });
  // VipUtil.effect() reads playerInfo.vip.vipLevel and indexes VipLevelCfg
  // (levels start at 1). With vipLevel 0 levelCfg() returns null and every
  // panel that reads a VIP effect throws (e.g. FactoryPop stock cap).
  pi.vip = Object.assign({ vipLevel: 1, cumRechargeStage: [] }, pi.vip);
  pi.vip.vipLevel = pi.vip.vipLevel || 1;
  if (!Array.isArray(pi.vip.cumRechargeStage)) pi.vip.cumRechargeStage = [];
  if (!pi.paidMoney) pi.paidMoney = {};
  pi.paidMoney = Object.assign({ total: 0, daily: 0, cumTotal: 0 }, pi.paidMoney);
  return {
    result: 0,          // LOGIN_SUCCESS
    initSeqNo: 1000,
    // Must stay false: isChurnNew=true makes the client show a blocking
    // "new player" confirm popup instead of continuing to the data pipeline.
    isChurnNew: false,
    playerInfo: pi,
  };
}

// ---- server --------------------------------------------------------------
const wss = new WebSocketServer({ port: PORT, host: '127.0.0.1' });
// Live sockets, used by the factory timer to push SCUpdateWaterBuilding.
const clients = new Set();

wss.on('listening', () => {
  console.log(`[srv] listening on ws://127.0.0.1:${PORT}/ws`);
});

// Console tap over plain HTTP (wx.request) - works before the WebSocket
// global exists in the mini-game runtime.
const http = require('http');
const TAP_HTTP_PORT = Number(process.env.TAP_HTTP_PORT || 10103);
http.createServer((req, res) => {
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      try { fs.appendFileSync('game-console.log', body + '\n'); } catch {}
      for (const line of body.split('\n')) if (line) console.log('[game]', new Date().toTimeString().slice(0, 8), line);
      res.writeHead(200); res.end('ok');
    });
  } else {
    res.writeHead(200); res.end('ok');
  }
}).listen(TAP_HTTP_PORT, '127.0.0.1', () => console.log('[srv] console tap http on 127.0.0.1:' + TAP_HTTP_PORT));

// Console tap: game.js forwards console.* here so we can see runtime errors
// without the DevTools GUI.
const TAP_WS_PORT = Number(process.env.TAP_WS_PORT || 10102);
const logWss = new WebSocketServer({ port: TAP_WS_PORT, host: '127.0.0.1' });
logWss.on('listening', () => console.log('[srv] console tap on ws://127.0.0.1:' + TAP_WS_PORT + '/log'));
logWss.on('connection', (ws) => {
  console.log('[srv] console tap connected');
  ws.on('message', (d) => {
    const line = d.toString();
    try { fs.appendFileSync('game-console.log', line + '\n'); } catch {}
    console.log('[game]', line);
  });
});

wss.on('connection', (ws, req) => {
  console.log('[srv] connection from', req.socket.remoteAddress);
  let authed = false;
  // Connected clients receive server-driven factory pushes (see the tick below).
  const client = {
    authed: () => authed,
    push: (name, body) => {
      try { send(name, body, nextSeq()); } catch (e) { console.error('[srv] push failed:', e.message); }
    },
  };
  clients.add(client);
  // Nack is only meaningful before we answer anything on this socket: it is
  // the client's connect-time resync. A late Nack names an older seq and would
  // rewind us behind messages the client already accepted.
  let repliedOnConn = false;

  const send = (name, body, seq) => {
    let buf = encode(name, body, seq);
    if (!buf && name !== 'OkResponse') {
      // A single missing seq breaks the client's strictly-sequential receive
      // window forever, so never leave a hole: substitute a valid empty reply.
      console.warn('[srv] falling back to OkResponse for', name);
      buf = encode('OkResponse', {}, seq);
    }
    if (!buf) return false;
    ws.send(Buffer.from(buf));
    if (VERBOSE) console.log('>>', name, 'seq=' + seq, JSON.stringify(body).slice(0, 400));
    return true;
  };

  ws.on('message', (data) => {
   try {
    let seq, name, body;
    try {
      [seq, name, body] = codec.decode(toAB(data));
    } catch (e) {
      console.error('[srv] decode failed:', e.message);
      return;
    }
    if (VERBOSE || !/^(Ack|Nack|PingRequest)$/.test(name)) {
      console.log('<<', name, 'seq=' + seq, JSON.stringify(body).slice(0, 600), '(' + new Date().toTimeString().slice(0, 8) + ')');
    }

    if (!authed) {
      if (name === 'LoginRequest') {
        authed = true;
        console.log('[srv] LoginRequest accepted (testAccount=%s, openId=%s)',
          body && body.testAccount, body && body.eworldParams && body.eworldParams.openId);
        // The client keeps its receive counter across reconnects and has no
        // handshake to renegotiate it, so the persisted cursor is our only
        // sync point. It is saved as messages are sent; a Nack from a client
        // that missed the tail rewinds it.
        G.dailyEvent('登录游戏', 1);
        send('LoginResponse', loginResponse(), 0);
      } else {
        console.warn('[srv] first message was', name, '- expected LoginRequest');
      }
      return;
    }

    if (name === 'PingRequest') {
      send('PingResponse', {
        clientTimestamp: body && body.clientTimestamp,
        serverTimestamp: Date.now(),
      }, 0);
      return;
    }
    if (name === 'Ack') {
      if (body && typeof body.seqNo === 'number' && body.seqNo > lastAcked) {
        lastAcked = body.seqNo;
        if (body.seqNo > seqCursor) seqCursor = body.seqNo;
        saveSeq();
        if (VERBOSE) console.log('   ack ->', body.seqNo);
      }
      return;
    }
    if (name === 'Nack') {
      // The client tells us the last sequence number it accepted. Adopt it so
      // the next message continues from there instead of leaving a permanent
      // hole (the client never retransmits its requests).
      if (!repliedOnConn && body && typeof body.seqNo === 'number' && body.seqNo > 0) {
        console.log('[srv] Nack for seq', body.seqNo, '- rewinding cursor');
        seqCursor = body.seqNo;
        saveSeq();
      }
      return;
    }

    if (name.endsWith('Request')) {
      repliedOnConn = true;
      if (process.env.TRACE_REQ === '1') console.log('[srv] req', name);
      const r = buildResponse(name, body);
      // Some response callbacks read model state immediately, so their update
      // push has to arrive first (the client dispatches SC* and *Response
      // independently, in arrival order).
      for (const p of r.prePushes || []) send(p.name, p.body, nextSeq());
      send(r.name, r.body, nextSeq());
      for (const p of r.pushes || []) send(p.name, p.body, nextSeq());
      return;
    }

    console.log('[srv] unhandled message:', name);
   } catch (e) {
    console.error('[srv] handler error:', (e && e.stack) || e);
   }
  });

  ws.on('close', () => { clients.delete(client); console.log('[srv] connection closed'); });
  ws.on('error', (e) => console.error('[srv] socket error:', e.message));
});

// Factory production finishes on a timer, not on a request. Push the updated
// building so the panel's reward tray lights up as soon as a product is done.
const factoryTick = setInterval(() => {
  if (!clients.size) return;
  let bodies = [];
  let changed = null;
  try {
    // Construction timers are settled lazily; doing it here means a building
    // that finished while the client was closed (or missed its finish request)
    // still lands with the right level and rewards.
    changed = G.settleBuildings();
    bodies = G.tickFactories();
  } catch (e) { console.error('[srv] factory tick:', e.message); return; }
  const buildingSet = changed && changed.buildings ? [...changed.buildings] : [];
  const completed = buildingSet
    .map((id) => G.findBuilding(id))
    .filter(Boolean)
    .map((b) => G.buildingBody(b));
  const update = completed.concat(bodies);
  if (!update.length) return;
  const pushes = changed ? G.changePushes(changed) : [];
  for (const c of clients) {
    if (!c.authed()) continue;
    for (const p of pushes) c.push(p.name, p.body);
    c.push('SCUpdateWaterBuilding', { building: update });
  }
}, 2000);
factoryTick.unref();
