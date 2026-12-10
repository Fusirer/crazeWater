// Full-flow protocol test against a locally running fake server.
//
// Replays the client's exact post-login pipeline (49 requests) and then walks
// the core gameplay loop, asserting on the responses the client actually
// consumes. Run with: node test-flow.js
const WebSocket = require('ws');
const { load } = require('./loader');

const P = 'chunks:///_virtual/';
const proto = load(P + 'proto-bundle.js');
const codecMod = load(P + 'ProtocolCodec.js');
const codec = new codecMod.ProtocolCodec();
const T = proto.protocol;

// The client's login pipeline, in order (see server.log for the reference).
const PIPELINE = [
  ['ExitWorldMapRequest', {}],
  ['AllItemRequest', {}],
  ['AllResourceRequest', {}],
  ['AllHeroRequest', {}],
  ['GetFormationRequest', { module: 1 }],
  ['EmailBoxRequest', { pageNo: 0 }],
  ['EquipsRequest', {}],
  ['BadgesRequest', {}],
  ['RecruitInfoRequest', {}],
  ['RedPointRequest', {}],
  ['AchievementInfoRequest', {}],
  ['DailyTaskInfoRequest', {}],
  ['MainTaskInfoRequest', {}],
  ['GuideInfoRequest', {}],
  ['AfkInfoRequest', {}],
  ['MonthCardRequest', {}],
  ['AllAntiqueRequest', {}],
  ['OnWaterRequest', {}],
  ['FishEncyclopediaRequest', {}],
  ['CargoShipsRequest', {}],
  ['AppointInfoRequest', {}],
  ['GameEffectRequest', {}],
  ['AllGuildAbstractionRequest', {}],
  ['MyFleetsRequest', {}],
  ['PirateKillRecordRequest', {}],
  ['MyResFieldsRequest', {}],
  ['GuildTechInfoRequest', {}],
  ['GuildOrderRequest', {}],
  ['MyFormationPresetRequest', {}],
  ['SeasonTaskStageRequest', {}],
  ['WorldBossInfoRequest', {}],
  ['LimitedBossOpenRequest', {}],
  ['AllPetRequest', {}],
  ['SeasonRankInfoRequest', {}],
  ['WeekInfoRequest', {}],
  ['PassStageStateRequest', {}],
  ['WeekOrderInfoRequest', {}],
  ['CounterInfoRequest', {}],
  ['RadarInfoRequest', {}],
  ['EnvSkinListRequest', {}],
  ['ChannelRewardInfoRequest', {}],
  ['LimitTicketRequest', {}],
  ['SeasonCardRequest', {}],
  ['AllPirateRequest', {}],
  ['PlayerFrameRequest', {}],
  ['ChurnInfoRequest', {}],
  ['UltraOpenRequest', {}],
  ['SuppliesRequest', {}],
  ['ChatRecordRequest', { channel: { type: 1 } }],
  ['BlackListRequest', {}],
];

const ws = new WebSocket(process.env.URL || 'ws://127.0.0.1:10111/ws');
ws.binaryType = 'arraybuffer';

let seq = 5000;
const enc = (n, b, s) => Buffer.from(codec.encode(codecMod.newMsg(n, b || {}), s));

const inbox = [];
const waiters = new Map(); // name -> [resolve]
let recvSeq = 0;
let seqViolations = 0;
const failures = [];

function fail(msg) { failures.push(msg); console.log('  ✗', msg); }
function ok(msg) { console.log('  ✓', msg); }

function send(n, b, s) {
  return ws.send(enc(n, b, s === undefined ? ++seq : s));
}

function next(name, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout waiting for ' + name)), timeout);
    const list = waiters.get(name) || [];
    list.push((body) => { clearTimeout(t); resolve(body); });
    waiters.set(name, list);
  });
}

// Requests whose response name differs from the naive Request->Response rule.
function responseNameFor(name) {
  if (name === 'DrawMainTaskRewardRequest'
    || name === 'GotBranchTaskRewardRequest'
    || name === 'QuickGotReadEmailRequest'
    || name === 'FillCargoShipRequest'
    || name === 'ExpeditionGotFinalRewardRequest'
    || name === 'LimitedBossGetRewardRequest'
    || name === 'DrawDailyRewardRequest'
    || name === 'DrawWeeklyRewardRequest'
    || name === 'GetDailyRewardRequest'
    || name === 'GotOpenRankRewardRequest'
    || name === 'GotStormTaskRewardRequest'
    || name === 'GetNextOrderOTDRewardRequest') return 'GotRewardResponse';
  const guess = name.replace(/Request$/, 'Response');
  return T[guess] ? guess : 'OkResponse';
}

function ask(name, body, timeout) {
  const expect = responseNameFor(name);
  const p = next(expect, timeout);
  send(name, body);
  return p;
}

ws.on('open', () => {
  console.log('connected');
  send('LoginRequest', {
    language: 'zh_CN',
    eworldParams: {
      openId: 'flow_openid',
      token: 'flow_token',
      timestamp: { seconds: Math.floor(Date.now() / 1000), nanos: 0 },
      sign: 'flow_sign',
    },
    eworldClientInfo: {
      appId: '14021170',
      channelId: '1400',
      deviceModule: '',
      clientVersion: '1.15.3.122',
      networkType: 'Wifi',
      platform: '5',
      did: 'FLOWTEST0000000000000000000000',
      sc: '',
      extc: '',
      biz: '',
      isAuth: false,
      originVersion: '',
    },
    worldId: 0,
    systemLanguage: 'zh_CN',
  });
});

ws.on('message', (data) => {
  const ab = data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const [s, name, body] = codec.decode(ab);
  if (/^(PingResponse)$/.test(name)) return;
  if (name === 'Ack' || name === 'Nack') return;
  if (s > 0) {
    if (s !== recvSeq + 1) {
      // first sequenced message may already be ahead after a resume
      if (recvSeq !== 0) seqViolations += 1;
    }
    recvSeq = s;
  }
  inbox.push([name, body]);
  const list = waiters.get(name);
  if (list && list.length) list.shift()(body);
});

ws.on('error', (e) => { console.error('socket error', e.message); process.exit(1); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function walkGameplay() {
  // --- water state -------------------------------------------------------
  console.log('\n[water]');
  const water = await ask('OnWaterRequest', {});
  if (!water || !Array.isArray(water.building) || water.building.length === 0) fail('OnWaterResponse.building empty');
  else ok(`OnWaterResponse has ${water.building.length} buildings, ${(water.floater || []).length} floaters`);
  // WaterModel.advEffectData is built from this list; RecruitView reads
  // advEffectData(RECRUIT_HERO).gotTimes without a guard.
  const advList = water.adv || [];
  if (advList.length < 8) fail(`OnWaterResponse.adv has ${advList.length} effects, expected all AdvEffectCfg rows`);
  else {
    const bad = advList.filter((a) => !Number.isFinite(a.gotTimes) || typeof a.reward !== 'boolean');
    if (bad.length) fail('OnWaterResponse.adv entries missing gotTimes/reward: ' + JSON.stringify(bad.slice(0, 3)));
    else ok(`adv effects: ${advList.map((a) => a.id + ':' + a.gotTimes).join(' ')}`);
  }
  // Every shop tab (including 特权商店/VIP) is gated on the 商店 building.
  if (!(water.building || []).some((b) => b.buildingId === '1商店')) fail('1商店 building missing (shop UI stays closed)');
  else ok('shop building present');

  // --- floaters -> items -------------------------------------------------
  console.log('\n[pickup]');
  const floaters = (water && water.floater) || [];
  if (!floaters.length) fail('no floaters to pick up');
  const ids = floaters.map((f) => f.floaterId);
  const pick = await ask('PickUpFloaterRequest', { floaterId: ids });
  if (!pick || !pick.reward || !Array.isArray(pick.reward.asset)) fail('PickUpFloaterResponse.reward.asset missing');
  else ok(`picked ${ids.length} floaters -> ${pick.reward.asset.map((a) => a.id + 'x' + a.num).join(', ')}`);

  const items = await ask('AllItemRequest', {});
  const wood = (items.items || []).find((i) => i.itemId === '木材');
  ok(`items now: ${(items.items || []).map((i) => i.itemId + 'x' + i.num).join(', ') || 'none'}`);

  // --- main task ---------------------------------------------------------
  console.log('\n[main task]');
  let mt = await ask('MainTaskInfoRequest', {});
  ok(`task ${mt.task.taskId} progress ${mt.task.progress} claimed=${mt.task.rewardClaimed}`);

  // Task 1 needs 15 wood; top up by picking until done (floaters regenerate).
  for (let round = 0; round < 20 && mt.task.progress < 15; round++) {
    const w = await ask('OnWaterRequest', {});
    const fl = (w.floater || []).map((f) => f.floaterId);
    if (fl.length) await ask('PickUpFloaterRequest', { floaterId: fl });
    mt = await ask('MainTaskInfoRequest', {});
    await sleep(200);
  }
  if (mt.task.progress >= 15) ok(`task 1 complete (${mt.task.progress})`);
  else fail(`task 1 stuck at ${mt.task.progress}`);

  const claim = await ask('DrawMainTaskRewardRequest', { taskId: mt.task.taskId });
  if (!claim || !claim.reward) fail('DrawMainTaskRewardRequest reply has no reward');
  else ok(`claim -> ${(claim.reward.asset || []).map((a) => a.id + 'x' + a.num).join(', ')}`);

  await sleep(300);
  mt = await ask('MainTaskInfoRequest', {});
  ok(`next task ${mt.task.taskId} progress ${mt.task.progress} claimed=${mt.task.rewardClaimed}`);
  if (!mt.storm || mt.storm.length < 4) fail('MainTaskInfoResponse.storm should cover groups 1..4');
  else {
    const empty = mt.storm.filter((s) => !s.task || !s.task.length);
    if (empty.length) fail(`storm groups without task rows: ${empty.map((s) => s.groupId).join(',')}`);
    else ok(`storm groups ${mt.storm.map((s) => s.groupId + ':' + s.task.length).join(' ')}`);
    const sr = await ask('GotStormTaskRewardRequest', { groupId: 1 });
    if (!sr.reward || !sr.reward.asset.length) fail('GotStormTaskRewardRequest returned no reward');
    else ok(`storm reward -> ${sr.reward.asset.map((a) => a.id + 'x' + a.num).join(', ')}`);
  }

  // --- building ----------------------------------------------------------
  console.log('\n[building]');
  const buildMark = inbox.length;
  await ask('BuildBuildingRequest', { buildingId: '1钓鱼椅' });
  const buildMsgs = inbox.slice(buildMark);
  const buildPush = buildMsgs.find(([n, b]) => n === 'SCUpdateWaterBuilding'
    && (b.building || []).some((x) => x.buildingId === '1钓鱼椅'));
  if (!buildPush) fail('SCUpdateWaterBuilding push missing for 1钓鱼椅');
  else {
    const b0 = buildPush[1].building.find((x) => x.buildingId === '1钓鱼椅');
    // The client snapshots these into BuildingHud; undefined renders NaN秒.
    if (typeof b0.buildStartTime !== 'number' || typeof b0.buildFinishTime !== 'number') {
      fail('building timers must be numbers, got ' + JSON.stringify([b0.buildStartTime, b0.buildFinishTime]));
    } else if (!(b0.buildFinishTime > b0.buildStartTime)) fail('buildFinishTime must be after buildStartTime');
    else ok(`1钓鱼椅 timers ${b0.buildStartTime} -> ${b0.buildFinishTime} (${b0.buildFinishTime - b0.buildStartTime}s)`);
    // The response callback shows the countdown from the model, so the push
    // has to be delivered before the response.
    const respIdx = buildMsgs.findIndex(([n]) => n === 'OkResponse');
    const pushIdx = buildMsgs.indexOf(buildPush);
    if (respIdx >= 0 && pushIdx > respIdx) fail('building push arrived after the response (countdown would snapshot NaN)');
  }
  const w2 = await ask('OnWaterRequest', {});
  const chair = (w2.building || []).find((b) => b.buildingId === '1钓鱼椅');
  if (!chair) fail('1钓鱼椅 not present after build');
  else ok(`1钓鱼椅 under construction until ${chair.buildFinishTime}`);
  await ask('FinishUpgradeBuildingRequest', { buildingId: '1钓鱼椅' });
  await sleep(300);
  const w3 = await ask('OnWaterRequest', {});
  const chair3 = (w3.building || []).find((b) => b.buildingId === '1钓鱼椅');
  if (!chair3 || chair3.level !== 1) fail('1钓鱼椅 did not reach level 1');
  else ok('1钓鱼椅 level 1');
  // A settled building keeps both timer fields (as 0) instead of dropping them.
  if (chair3 && (typeof chair3.buildFinishTime !== 'number' || typeof chair3.buildStartTime !== 'number')) {
    fail('finished building must still carry numeric build timers');
  }

  // --- fishing -----------------------------------------------------------
  console.log('\n[fishing]');
  const fish = await ask('StartFishingRequest', {});
  if (!fish || !fish.reward || !fish.reward.asset || !fish.reward.asset.length) fail('StartFishingResponse.reward.asset[0] missing (client would crash)');
  else if (fish.reward.asset[0].num < 5) fail(`fishing yield ${fish.reward.asset[0].num} < 5`);
  else ok(`cast -> ${fish.reward.asset[0].id} x${fish.reward.asset[0].num} critical=${fish.critical} fishId=${fish.fishId}`);
  const lvl = await ask('FishingLevelUpRequest', {});
  ok('FishingLevelUpRequest ok');

  // --- heroes ------------------------------------------------------------
  console.log('\n[heroes]');
  const info = await ask('RecruitInfoRequest', {});
  if (!info || !info.hero) fail('RecruitInfoResponse.hero missing');
  else ok(`recruit times=${info.hero.recruitTimes}`);
  const ticketCount = async () => {
    const r = await ask('AllItemRequest', {});
    const row = (r.items || []).find((i) => i.itemId === '抽卡券');
    return row ? Number(row.num) : 0;
  };
  const ticketsBefore = await ticketCount();
  // Client sends the RecruitWay enum: 3 = BATCH_10 (was previously sent as 10).
  const rec = await ask('RecruitStartRequest', { way: 3 });
  if (!rec || !Array.isArray(rec.reward) || rec.reward.length !== 10) fail('RecruitStartResponse.reward should have 10 entries');
  else ok(`recruited 10: ${rec.reward.map((r) => r.heroId + (r.trans ? '(frag)' : '')).join(', ')}`);
  // A frag package with no asset crashes HeroRecruitPop
  // (RecruitUtil.buildHeroRecruitRewardVoList reads frag.asset[0].id).
  const badFrag = (rec && rec.reward || []).filter((r) => (r.frag && !(r.frag.asset || []).length) || (!r.frag && r.trans));
  if (badFrag.length) fail('recruit rewards with empty frag package: ' + JSON.stringify(badFrag.slice(0, 2)));
  else ok('recruit reward packages are consistent (frag only when duplicated)');
  // HeroUtil.heroFragReturn(rewardVo.id) requires the display asset id to be
  // the hero id (it builds "<id>碎片" from HeroCfg); an item id crashes
  // HeroRecruitPop._showCompTrans with "heroFrag of null".
  const badFragId = (rec && rec.reward || []).filter((r) => r.trans && r.frag && r.frag.asset[0].id !== r.heroId);
  if (badFragId.length) fail('duplicate hero frag asset id must be the hero id: ' + JSON.stringify(badFragId.slice(0, 2)));
  else ok('duplicate hero frag assets use the hero id');
  if (ticketsBefore >= 10) {
    const ticketsAfter = await ticketCount();
    if (ticketsAfter !== ticketsBefore - 10) fail(`batch-10 recruit should cost 10 抽卡券, ${ticketsBefore} -> ${ticketsAfter}`);
    else ok(`抽卡券 ${ticketsBefore} -> ${ticketsAfter}`);
  } else ok(`skipped ticket cost check (only ${ticketsBefore} 抽卡券)`);
  const heroes = await ask('AllHeroRequest', {});
  if (!heroes.heroes || !heroes.heroes.length) fail('AllHeroResponse empty after recruit');
  else {
    const h = heroes.heroes[0];
    ok(`${heroes.heroes.length} heroes; ${h.heroId} lv${h.level} star${h.star} power ${h.power} attrs ${h.attributes.length}`);
    if (!h.attributes.length) fail('DisplayHero.attributes empty (battle would use zero stats)');
    // HeroDetail reads skillLevels[idx] to compute the next skill cost; an
    // empty list made it look up HeroSkillUpCfg "BLUE_NaN" and crash on costArr.
    if (!Array.isArray(h.skillLevels) || !h.skillLevels.length || h.skillLevels.some((v) => !(Number(v) >= 1))) {
      fail('DisplayHero.skillLevels missing/invalid: ' + JSON.stringify(h.skillLevels));
    } else ok(`skillLevels ${h.skillLevels.join(',')}`);
  }
  const form = await ask('GetFormationRequest', { module: 1 });
  ok(`formation heroes: ${(form.formation.heroPositions || []).length}, preset ${form.formation.presetId}`);
  // FormationTypePositionCfg is keyed by preset id and starts at 1; presetId 0
  // made switchPresetFormation look up an empty list and crash.
  if (!(Number(form.formation.presetId) >= 1)) fail('formation.presetId must be >= 1');
  const presets = await ask('MyFormationPresetRequest', {});
  if (!Array.isArray(presets.ids) || !presets.ids.includes(1)) fail('MyFormationPresetResponse.ids must include 1');
  else ok(`formation presets: ${presets.ids.join(',')}`);
  const owned = (heroes.heroes || []).slice(0, 2).map((h) => h.heroId);
  if (owned.length === 2) {
    const saved = await ask('SaveFormationRequest', {
      module: 1,
      formation: {
        heroPositions: [
          { heroId: owned[0], pos: { x: 4, y: 4 } },
          { heroId: owned[1], pos: { x: 1, y: 3 } },
        ],
        presetId: 1,
        petUid: 0,
      },
    });
    if (!saved.formation || saved.formation.heroPositions.length !== 2) fail('SaveFormationRequest did not persist the team');
    else ok(`formation saved: ${saved.formation.heroPositions.map((p) => p.heroId + '@' + p.pos.x + ',' + p.pos.y).join(' ')}`);
    // Taking a hero down (only heroIdDown, empty heroIdUp) must remove it.
    const down = await ask('SwitchFormationHeroRequest', { heroIdDown: owned[0], heroIdUp: '' });
    const afterDown = await ask('GetFormationRequest', { module: 1 });
    if ((afterDown.formation.heroPositions || []).some((p) => p.heroId === owned[0])) {
      fail('SwitchFormationHeroRequest did not take ' + owned[0] + ' down');
    } else ok(`hero taken down, ${afterDown.formation.heroPositions.length} left`);
    // Putting the hero back on the field with no one going down.
    await ask('SwitchFormationHeroRequest', { heroIdDown: '', heroIdUp: owned[0] });
    const afterUp = await ask('GetFormationRequest', { module: 1 });
    if (!(afterUp.formation.heroPositions || []).some((p) => p.heroId === owned[0])) fail('SwitchFormationHeroRequest did not put ' + owned[0] + ' back');
    else ok('hero put back on the field');
  }

  // --- hero progression ---------------------------------------------------
  console.log('\n[hero progression]');
  const mainHero = (heroes.heroes || [])[0];
  if (mainHero) {
    const hid = mainHero.heroId;
    await ask('HeroLevelUpRequest', { heroId: hid });
    const afterLv = await ask('AllHeroRequest', {});
    const lvHero = (afterLv.heroes || []).find((h) => h.heroId === hid);
    if (!lvHero || lvHero.level <= mainHero.level) fail('HeroLevelUpRequest did not level the hero');
    else ok(`${hid} lv${mainHero.level}->${lvHero.level} power ${mainHero.power}->${lvHero.power}`);

    const star = await ask('HeroStarUpRequest', { heroId: hid });
    if (!star.nextStar || star.nextStar.star <= mainHero.star) fail('HeroStarUpRequest did not raise the star');
    else ok(`${hid} star ${mainHero.star}->${star.nextStar.star} power ${star.nextStar.power}`);

    // HeroSkillLevelUpRequest must be answered (the client only refreshes the
    // red dot from the callback, the real state comes via SCUpdateHero).
    const skillP = next('SCUpdateHero', 3000).catch(() => null);
    await ask('HeroSkillLevelUpRequest', { heroId: hid, skillIdx: 1 });
    const skillPush = await skillP;
    if (!skillPush || !(skillPush.heroes || []).some((h) => h.heroId === hid && Array.isArray(h.skillLevels))) {
      fail('HeroSkillLevelUpRequest did not push an updated hero');
    } else ok('skill level-up answered with SCUpdateHero');

    const preview = await ask('HeroPreviewRequest', { heroId: hid, type: 1 });
    if (!preview.hero || preview.hero.star !== star.nextStar.star + 1) fail('HeroPreviewRequest wrong star preview');
    else ok(`preview star ${preview.hero.star} power ${preview.hero.power}`);

    const adv = await ask('HeroSkillUpgradeRequest', { heroId: hid });
    ok(`skill advance reply ok${adv.hero ? '' : ' (no advance cfg for ' + hid + ')'}`);

    await ask('HeroExclusiveLevelUpRequest', { heroId: hid });
    await ask('HeroExclusiveStarUpRequest', { heroId: hid });
    await ask('ActivateHeroFateRequest', { heroId: hid, fateId: 1, level: 1 });
    await ask('SwitchHeroSkinRequest', { heroId: hid, skinId: 1 });
    const hp = (await ask('AllHeroRequest', {})).heroes.find((h) => h.heroId === hid);
    if (!hp.exclusive || hp.exclusive.level < 1) fail('exclusive level was not stored');
    else if (!hp.heroFates || !hp.heroFates.length) fail('hero fate was not stored');
    else ok(`exclusive lv${hp.exclusive.level} star${hp.exclusive.star}, fates ${hp.heroFates.length}, skin ${hp.skinId}`);

    const items = await ask('AllItemRequest', {});
    const uni = (items.items || []).find((it) => /万能碎片$/.test(it.itemId) && it.num > 0);
    if (uni) {
      await ask('HeroFragExchangeRequest', { heroId: hid, fragItemId: uni.itemId, num: 1 });
      const items2 = await ask('AllItemRequest', {});
      const left = (items2.items || []).find((it) => it.itemId === uni.itemId);
      if (!left || Number(left.num) >= Number(uni.num)) fail(`HeroFragExchangeRequest did not consume ${uni.itemId}: before ${uni.num} after ${left && left.num}`);
      else ok(`exchanged 1 ${uni.itemId} -> ${hid}碎片 (left ${left.num})`);
    }
  }

  // --- mail / afk / daily ------------------------------------------------
  console.log('\n[mail]');
  const box = await ask('EmailBoxRequest', { pageNo: 0 });
  if (!box.email || !box.email.length) fail('EmailBoxResponse empty');
  else {
    const mail = box.email[0];
    ok(`mail "${mail.subject}" attachment assets=${(mail.attachment.assets.asset || []).length}`);
    const claimed = await ask('QuickGotReadEmailRequest', { emailId: [mail.emailId], all: false });
    if (!claimed.reward || !claimed.reward.asset.length) fail('QuickGotReadEmailRequest reply has no reward');
    else ok(`claimed ${claimed.reward.asset.map((a) => a.id + 'x' + a.num).join(', ')}`);
  }

  console.log('\n[afk]');
  const afkInfo = await ask('AfkInfoRequest', {});
  ok(`afk ${afkInfo.afkInfo.afkStartTime} -> ${afkInfo.afkInfo.afkFinishTime}`);
  const afk = await ask('DrawAfkRewardRequest', { useAdvCard: false });
  const afkAssets = (afk.reward && afk.reward.assetPackage && afk.reward.assetPackage.asset) || [];
  ok(`afk reward ${afkAssets.map((a) => a.id + 'x' + a.num).join(', ') || 'none'}`);
  const afkMin = Math.max(0, Math.floor((afk.afkFinishTime || 0) - (afkInfo.afkInfo.afkStartTime || 0)) / 60);
  if (afkMin >= 1 && !afkAssets.some((a) => a.id === '英雄经验')) fail('AFK reward has no hero EXP');
  else if (afkMin >= 1) ok('AFK pays hero EXP');

  console.log('\n[daily]');
  let daily = await ask('DailyTaskInfoRequest', {});
  ok(`daily tasks=${daily.dailyTask.length} activity=${daily.dailyActivity}`);
  const loginTask = daily.dailyTask.find((t) => t.id === 1001);
  if (!loginTask || loginTask.progress < loginTask.targetProgress) fail('daily login task not progressed');
  else {
    const lvlP = next('SCPlayerExpUpdate', 3000).catch(() => null);
    const cl = await ask('DrawDailyTaskRewardRequest', { id: 1001 });
    const lvl = await lvlP;
    ok(`daily login claimed, activity=${cl.activity}, level=${lvl && lvl.level} exp=${lvl && lvl.exp}`);
    if (!lvl || lvl.level < 2) fail('player did not level up after daily task exp');
    // costExp is per level, not a cumulative total: a fresh save that has only
    // done a handful of tasks must still be low level (the cumulative reading
    // jumped straight to 13 and unlocked every building).
    if (lvl && lvl.level > 6) fail(`player level inflated to ${lvl.level} (EXP model regression)`);
  }

  // --- battle ------------------------------------------------------------
  console.log('\n[battle]');
  const st = await ask('PassStageStateRequest', {});
  ok(`maxOpenStage=${st.maxOpenStage}`);
  const cs = await ask('ChallengeStageRequest', { stage: 1 });
  const team = cs.initialData && cs.initialData.leftTeam;
  if (!team || !team.members || !team.members.length) fail('ChallengeStageResponse.leftTeam empty');
  else {
    const m = team.members[0];
    ok(`stage 1: ${team.members.length} vs ${(cs.initialData.rightTeams[0].members || []).length}, win=${cs.stats.isLeftWin}, hero ${m.hero.heroId} pos ${m.pos.x},${m.pos.y} attrs ${m.hero.attributes.length}`);
    if (!m.hero.attributes.length) fail('battle hero has no attributes');
    if (m.hero.skillLevels === undefined) fail('battle hero missing skillLevels array');
  }
  // The win pop renders ChallengeStageResponse.reward via buildDispRwdPack;
  // stage clear must pay hero EXP too (the hero level-up panel needs it).
  const stageRwd = ((cs.reward && cs.reward.assetPackage && cs.reward.assetPackage.asset) || []);
  if (!stageRwd.length) fail('ChallengeStageResponse.reward empty (win pop shows nothing)');
  else if (!stageRwd.some((a) => a.id === '英雄经验' && Number(a.num) > 0)) fail('stage reward has no hero EXP');
  else ok(`stage reward: ${stageRwd.map((a) => a.id + 'x' + a.num).join(', ')}`);

  // 通关奖励 (PassStagePackCfg): reach mainline stage 10+ and claim the first
  // free pack; it is a large 英雄经验 source.
  await ask('ChallengeStageRequest', { stage: 10 });
  const ps = await ask('PassStageRequest', {});
  if (!Array.isArray(ps.rwdStage) || !ps.rwdStage.includes(1)) fail('PassStageResponse.rwdStage should list group 1 after stage 10');
  else {
    const cl = await ask('PassStageGotRewardRequest', { stage: 1 });
    // PassStageGotRewardResponse.reward is DisplayAssetPackage: { asset: [] }.
    const got = ((cl.reward && cl.reward.asset) || []);
    if (!got.some((a) => a.id === '英雄经验')) fail('PassStageGotRewardResponse has no hero EXP');
    else ok(`pass reward: ${got.map((a) => a.id + 'x' + a.num).join(', ')}`);
  }

  // --- equipment ---------------------------------------------------------
  console.log('\n[equip]');
  const eq0 = await ask('EquipsRequest', {});
  ok(`equips before: ${(eq0.equip || []).length}`);
  const made = await ask('MakeEquipRequest', { buildingId: '1装备坊', makeId: 1001 });
  await sleep(200);
  await ask('SpeedMakeEquipRequest', { buildingId: '1装备坊', speedUp: {} });
  const picked = await ask('PickMadeEquipRequest', { buildingId: '1装备坊' });
  const eq1 = await ask('EquipsRequest', {});
  if (!eq1.equip || !eq1.equip.length) fail('equip not stored after PickMadeEquip');
  else {
    const e = eq1.equip[0];
    ok(`crafted ${e.equipId} lv${e.level} star${e.star} attrs ${e.attr.length}`);
    if (!e.attr.length) fail('crafted equip has no attributes');
    const heroId = '小布';
    await ask('PutOnEquipRequest', { uid: e.uid, heroId });
    await sleep(200);
    const heroes2 = await ask('AllHeroRequest', {});
    const h2 = (heroes2.heroes || []).find((h) => h.heroId === heroId);
    if (!h2 || !h2.equips || !h2.equips.length) fail('hero did not receive the equipped item');
    else ok(`hero ${heroId} now wears ${h2.equips[0].equipId}, power ${h2.power}`);

    await ask('EquipRefineRequest', { uid: e.uid });
    const prev = await ask('EquipPreviewStarUpRequest', { uid: e.uid });
    if (!prev.equip || prev.equip.star !== e.star + 1) fail('EquipPreviewStarUpResponse wrong star');
    else ok(`preview star ${e.star}->${prev.equip.star}, attrs ${prev.equip.attr.length}`);

    await ask('EquipRerollAttrRequest', { uid: e.uid, specAttrs: [], lockedSlots: [] });
    const eq2 = await ask('EquipsRequest', {});
    const re = (eq2.equip || []).find((x) => Number(x.uid) === Number(e.uid));
    if (!re || !re.rerollAttrs || !re.rerollAttrs.length) fail('reroll produced no attributes');
    else ok(`rerolled ${re.rerollAttrs.map((a) => a.attr + ':' + a.value).join(' ')}`);

    await ask('SaveEquipRerollRequest', { uid: e.uid, saveOrNot: true });
    const eq3 = await ask('EquipsRequest', {});
    const re3 = (eq3.equip || []).find((x) => Number(x.uid) === Number(e.uid));
    if (!re3 || re3.attr.length <= e.attr.length) fail('saved reroll attrs not merged into equip');
    else ok(`equip attrs after save: ${re3.attr.length} (base ${e.attr.length})`);

    const reset = await ask('EquipResetRequest', { uid: e.uid });
    const eq4 = await ask('EquipsRequest', {});
    const re4 = (eq4.equip || []).find((x) => Number(x.uid) === Number(e.uid));
    if (!re4 || re4.attr.length !== e.attr.length) fail('EquipResetRequest did not restore base attrs');
    else ok(`reset refund: ${((reset.material && reset.material.asset) || []).map((a) => a.id + 'x' + a.num).join(', ') || 'none'}`);
  }

  // --- pets --------------------------------------------------------------
  console.log('\n[pet]');
  const p0 = await ask('AllPetRequest', {});
  if (!p0.pets || !p0.pets.length) fail('no starter pet');
  else {
    const p = p0.pets[0];
    ok(`pet ${p.petId} lv${p.level} attrs ${p.baseAttrs.length}`);
    if (!p.baseAttrs.length) fail('pet has no attributes');
    await ask('PetLevelUpRequest', { buildingId: '1海兽屋' });
    await ask('PetStarUpRequest', { buildingId: '1海兽屋' });
    const p1 = await ask('AllPetRequest', {});
    ok(`pet now lv${p1.pets[0].level} star${p1.pets[0].star}`);
    await ask('PetUpgradeFeedRequest', { buildingId: '1海兽屋' });
    const fed = await ask('AllPetRequest', {});
    const fp = fed.pets[0];
    const fedTimes = (fp.profFeed || []).reduce((s, j) => s + (j.attrFeed || []).reduce((a, x) => a + (x.times || 0), 0), 0);
    if (!fp.profFeed || !fp.profFeed.length || fedTimes <= 0) fail('PetUpgradeFeedRequest did not record feed progress');
    else ok(`pet grade ${fp.grade} feed progress ${fedTimes}, jobs ${fp.profFeed.length}`);
    await ask('PetUpgradeRequest', { buildingId: '1海兽屋' });
    ok('pet grade-up request accepted');
  }

  // --- badges ------------------------------------------------------------
  console.log('\n[badge]');
  const bd0 = await ask('BadgesRequest', {});
  ok(`badges before: ${(bd0.badge || []).length}`);
  await ask('BadgeExchangeRequest', { targetId: '绿法师徽章', selectPackId: '', num: 1 });
  const bd1 = await ask('BadgesRequest', {});
  if (!bd1.badge || !bd1.badge.length) fail('badge not created by BadgeExchangeRequest');
  else {
    const b = bd1.badge[0];
    ok(`badge ${b.badgeId} lv${b.level} attr ${b.attr.attr}:${b.attr.value}`);
    await ask('EnhanceBadgeRequest', { uid: b.uid, decomposeUid: [], expItemNum: 0 });
    await ask('PutOnBadgeRequest', { uid: b.uid, heroId: '小布', pos: 1 });
    await sleep(200);
    const h3 = (await ask('AllHeroRequest', {})).heroes.find((h) => h.heroId === '小布');
    if (!h3.badges || !h3.badges.length) fail('hero did not receive the badge');
    else ok(`hero wears ${h3.badges[0].badgeId} lv${h3.badges[0].level}, power ${h3.power}`);
  }

  // --- museum / antiques -------------------------------------------------
  console.log('\n[antique]');
  const an0 = await ask('AllAntiqueRequest', {});
  ok(`antiques before: ${(an0.antiques || []).length}, master ${an0.masterLv}`);
  const anR = await ask('AntiqueRecruitRequest', { type: 1, way: 10 });
  const an1 = await ask('AllAntiqueRequest', {});
  if (!an1.antiques || !an1.antiques.length) fail('antique recruit produced nothing');
  else {
    ok(`recruited: ${anR.reward.length}, owned ${an1.antiques.length}, first ${an1.antiques[0].id}★${an1.antiques[0].star}`);
    await ask('AntiqueStarUpRequest', { id: an1.antiques[0].id, universal: false });
    const an2 = await ask('AllAntiqueRequest', {});
    ok(`after star-up ${an2.antiques[0].id}★${an2.antiques[0].star}`);
  }

  // --- arena -------------------------------------------------------------
  console.log('\n[arena]');
  const ar = await ask('ArenaInfoRequest', {});
  if (!ar.myself || !ar.myself.rankNo) fail('ArenaInfoResponse.myself.rankNo missing');
  else if (!ar.challenges.length || !ar.challenges[0].id) fail('ArenaInfoResponse.challenges missing ids');
  else {
    ok(`rank ${ar.myself.rankNo}, ${ar.challenges.length} rivals, top3=${ar.top3.length}, point=${ar.arenaPoint}`);
    const target = ar.challenges[0];
    const ac = await ask('ArenaChallengeRequest', { rank: target.rankNo, challengeId: target.id });
    if (!ac.initialData || !ac.initialData.leftTeam.members.length) fail('ArenaChallengeResponse.initialData empty');
    else ok(`challenge rank ${ac.oldRankNo}->${ac.rankNo} win=${ac.isWin} vs ${ac.initialData.rightTeams[0].members.length}`);
    const rep = await ask('ArenaReportRequest', {});
    ok(`arena reports=${rep.reports.length}`);
    const af = await ask('ArenaFormationInfoRequest', { id: 0 });
    ok(`arena formation heroes=${af.hero.length}`);
  }

  // --- league ------------------------------------------------------------
  console.log('\n[league]');
  const lg = await ask('LeagueInfoRequest', {});
  ok(`league dan ${lg.dan} score ${lg.mine && lg.mine.score}, top10 ${(lg.top10 || []).length}`);
  const lr = await ask('LeagueRankRequest', { page: 1 });
  ok(`league rank page items ${(lr.items || []).length}`);
  const rr = await ask('LeagueRefreshRivalRequest', { isRefresh: true });
  if (!rr.rivals || !rr.rivals.length) fail('LeagueRefreshRivalResponse.rivals empty');
  else {
    const fight = await ask('LeagueFightRequest', { playerId: rr.rivals[0].playerId });
    if (!fight.lPlayer || !fight.rPlayer || !(fight.records || []).length) fail('LeagueFightResponse missing records');
    else ok(`league fight win=${fight.win} records=${fight.records.length} vs ${fight.rPlayer.nickname}`);
  }

  // --- supplies ----------------------------------------------------------
  console.log('\n[supply]');
  await ask('SupplyProduceRequest', { cost: [] });
  const sp1 = await ask('SuppliesRequest', {});
  if (!sp1.Supply || !sp1.Supply.length) fail('SupplyProduceRequest produced nothing');
  else {
    const s = sp1.Supply[0];
    ok(`produced ${s.supId} attr ${s.attr.attr}:${s.attr.value}`);
    await ask('PutOnSupplyRequest', { heroId: '小布', uid: s.uid, pos: 1 });
    await sleep(200);
    const h5 = (await ask('AllHeroRequest', {})).heroes.find((h) => h.heroId === '小布');
    if (!h5.sups || !h5.sups.length) fail('hero did not receive the supply');
    else ok(`hero wears ${h5.sups[0].supId}`);
  }

  // --- museum ------------------------------------------------------------
  console.log('\n[museum]');
  const mu = await ask('MuseumInfoRequest', {});
  if (!mu.exhibitions || !mu.exhibitions.length) fail('MuseumInfoResponse.exhibitions empty');
  else {
    ok(`museum popularity=${mu.popularity} cases=${mu.exhibitions[0].cases.length} revenue=${mu.uncollectedRevenue}`);
    const col = await ask('MuseumCollectRevenueRequest', {});
    ok(`collect revenue=${col.collected}`);
    const ex = await ask('MuseumStartExploreRequest', { stageId: 1, heroIds: ['小布'], factor: 1 });
    if (!ex.expedition) fail('MuseumStartExploreResponse.expedition missing');
    else ok(`expedition until ${ex.expedition.endTime}`);
  }

  // --- homeland ----------------------------------------------------------
  console.log('\n[homeland]');
  const hm = await ask('HomelandRequest', {});
  ok(`homeland lv${hm.level} floor${hm.floor} tech ${hm.techLevel}, tasks ${(hm.task || []).length}`);
  await ask('HomelandLevelUpRequest', {});
  await ask('HomelandTechUpRequest', {});
  const hm2 = await ask('HomelandRequest', {});
  if (hm2.level <= hm.level) fail('HomelandLevelUpRequest did not raise the level');
  else ok(`homeland now lv${hm2.level} tech ${hm2.techLevel}`);
  const hs = await ask('HomelandShopRequest', {});
  if (!hs.product || !hs.product.length) fail('HomelandShopResponse empty');
  else ok(`homeland shop ${hs.product.length} products, first ${hs.product[0].asset.id}`);
  await ask('HomelandFinishTaskRequest', { taskId: 1 });
  const hm3 = await ask('HomelandRequest', {});
  if (!(hm3.task || []).length) fail('HomelandFinishTaskRequest did not store the task');
  else ok(`cleaned home task, tasks now ${hm3.task.length}, feat ${hm3.feat}`);

  // --- chips -------------------------------------------------------------
  console.log('\n[chip]');
  await ask('PutOnChipRequest', { heroId: '小布', pos: 1, chipId: '1级万能芯片', downHeroId: '' });
  await sleep(200);
  const h6 = (await ask('AllHeroRequest', {})).heroes.find((h) => h.heroId === '小布');
  if (!h6.chips || !h6.chips.length) fail('hero did not receive the chip');
  else {
    ok(`chip equipped: ${h6.chips[0].chipId} @${h6.chips[0].pos}`);
    await ask('TakeOffChipRequest', { heroId: '小布', pos: 1 });
    const h7 = (await ask('AllHeroRequest', {})).heroes.find((h) => h.heroId === '小布');
    if (h7.chips && h7.chips.length) fail('chip not removed');
    else ok('chip removed');
  }

  // --- shop / achievements ------------------------------------------------
  console.log('\n[shop]');
  const shop = await ask('ShopInfoRequest', { type: 0 });
  if (!shop.product || !shop.product.length) fail('ShopInfoResponse.product empty');
  else {
    const p = shop.product[0];
    ok(`shop has ${shop.product.length} products; first ${p.asset.id}x${p.asset.num} for ${p.price.id}x${p.price.num}`);
    await ask('BuyShopProductRequest', { type: 0, id: p.id, num: 1 });
    const items3 = await ask('AllItemRequest', {});
    const got = (items3.items || []).find((it) => it.itemId === p.asset.id);
    if (!got) fail('bought item not in inventory');
    else ok(`after buy: ${got.itemId} x${got.num}`);
  }

  console.log('\n[achievement]');
  const ach = await ask('AchievementInfoRequest', {});
  if (!ach.task || !ach.task.length) fail('AchievementInfoResponse empty');
  else {
    const first = ach.task[0];
    ok(`${ach.task.length} achievements; #${first.id} ${first.progress}/${first.targetProgress}`);
    const done = ach.task.find((t) => t.progress >= t.targetProgress && !t.rewardClaimed);
    if (done) {
      await ask('GotAchievementRewardRequest', { id: done.id });
      const ach2 = await ask('AchievementInfoRequest', {});
      const again = ach2.task.find((t) => t.id === done.id);
      if (!again || !again.rewardClaimed) fail('achievement reward not marked claimed');
      else ok(`claimed #${done.id}`);
    } else ok('no claimable achievement yet (tutorial not built)');
  }

  // --- world map ---------------------------------------------------------
  console.log('\n[world]');
  const wi = await ask('WorldInfoRequest', { screenCenter: { x: 0, y: 0 } });
  if (!wi.cities || !wi.cities.length) fail('WorldInfoResponse.cities empty');
  else ok(`world: ${wi.cities.length} cities, ${wi.fleets.length} fleets, fortFund=${wi.fortFund}`);
  const mf = await ask('MyFleetsRequest', {});
  ok(`my fleets=${mf.fleets.length}`);
  const rf = await ask('MyResFieldsRequest', {});
  if (!rf.info || !rf.info.fields.length) fail('MyResFieldsResponse.fields empty');
  else ok(`res fields=${rf.info.fields.length}`);
  const pir = await ask('AllPirateRequest', {});
  ok(`pirates=${pir.pirates.length}`);
  const rad = await ask('RadarInfoRequest', {});
  if (!rad.radarInfo || !rad.radarInfo.events.length) fail('RadarInfoResponse.events empty');
  else ok(`radar lv${rad.radarInfo.level}, ${rad.radarInfo.events.length} events, refresh ${rad.radarInfo.nextRefreshTime}`);
  const season = await ask('SeasonTaskRequest', {});
  ok(`season stage=${season.stage}`);
  for (const name of ['WarDeclarationRequest', 'TreasureLootListRequest', 'UniteWorldsPlanRequest', 'TradeInfoRequest', 'FortListRequest', 'GuildShipRequest', 'LimitedBossInfoRequest', 'WorldBossInfoRequest']) {
    await ask(name, {});
  }
  ok('world scene batch replies ok');

  // --- guild -------------------------------------------------------------
  console.log('\n[guild]');
  const gd = await ask('GuildInfoRequest', {});
  if (!gd.guild || !gd.guild.guildId) fail('GuildInfoResponse.guild missing');
  else ok(`guild "${gd.guild.name}" lv${gd.guild.level} members=${gd.guild.memberCount} title=${gd.myTitle}`);
  const gm = await ask('GuildMemberRequest', {});
  ok(`guild member list total=${gm.total}`);
  const ga = await ask('AllGuildAbstractionRequest', {});
  ok(`guild directory ${ga.guilds.length}`);
  const gt = await ask('GuildTechInfoRequest', {});
  ok(`guild tech ${gt.tech.length}`);
  const techId = (gt.tech[0] || {}).techId;
  if (techId) {
    const up = await ask('UpgradeGuildTechRequest', { techId });
    if (!up.tech || up.tech.level !== (gt.tech[0].level || 0) + 1) fail('UpgradeGuildTechRequest did not raise the level');
    else ok(`guild tech ${techId} -> lv${up.tech.level}`);
  }
  const go = await ask('GuildOrderRequest', {});
  if (!go.order || !(go.order.requirements || []).length) fail('GuildOrderResponse has no requirements');
  else {
    ok(`guild order wants ${go.order.requirements.map((a) => a.id + 'x' + a.num).join(', ')}`);
    const fin = await ask('FinishGuildOrderRequest', {});
    ok(`guild order reward ${((fin.reward && fin.reward.asset) || []).map((a) => a.id + 'x' + a.num).join(', ') || 'none'}`);
  }

  // --- week order / activity rewards -------------------------------------
  console.log('\n[week order]');
  const wo = await ask('WeekOrderInfoRequest', {});
  ok(`week order items=${(wo.order || []).length} got=${(wo.gotRwdId || []).length}`);
  const wf = await ask('FinishWeekOrderRequest', {});
  ok(`finish week order -> rwd ${wf.randomRwdId}, next items ${(wf.newOrder || []).length}`);
  const dailyInfo = await ask('DailyTaskInfoRequest', {});
  if (!dailyInfo.dailyTask) fail('DailyTaskInfoResponse.dailyTask missing');
  const firstDone = (dailyInfo.dailyTask || []).find((t) => t.progress >= t.targetProgress && !t.rewardClaimed);
  if (firstDone) {
    await ask('DrawDailyRewardRequest', { index: 1 });
    ok(`claimed daily activity milestone 1 (activity ${dailyInfo.dailyActivity})`);
  }

  console.log('\n[profile]');
  await ask('UpdateNicknameRequest', { nickname: 'LocalPlayer' });
  const rank = await ask('RankRequest', { rankType: 1, page: 1 });
  ok(`rank page: ${(rank.rankData || []).length} entries, my rank ${rank.myRank && rank.myRank.rank}`);
  const other = await ask('OtherPlayerInfoRequest', { playerId: '2000000' });
  ok(`other player "${other.nickname}" lv${other.playerLevel} power ${other.power} topHero ${(other.topHero || []).length}`);
  const or = await ask('OpenRankInfoRequest', { type: 1 });
  ok(`open rank type1 progress=${or.progress} board=${(or.leaderBoard.item || []).length} myRank=${or.leaderBoard.myItem && or.leaderBoard.myItem.rank}`);
  const orr = await ask('GotOpenRankRewardRequest', { type: 1, id: 20 });
  ok(`open rank reward ${((orr.reward && orr.reward.asset) || []).map((a) => a.id + 'x' + a.num).join(', ') || 'none'}`);

  // --- cargo ships -------------------------------------------------------
  console.log('\n[cargo]');
  const cg = await ask('CargoShipsRequest', {});
  if (!cg.ship) fail('CargoShipsResponse.ship missing');
  else ok(`cargo ships: ${cg.ship.length} (unlock at player level 9)`);

  // --- trials / world boss -----------------------------------------------
  console.log('\n[trials]');
  const tr = await ask('TrialRaidInfoRequest', {});
  if (!tr.raid) fail('TrialRaidInfoResponse.raid missing');
  else ok(`trial raid ${tr.raid.raidId} passed=${tr.raid.passedStage}`);
  const trc = await ask('TrialRaidChallengeRequest', { raidId: 1, stageId: 1 });
  if (!trc.initialData || !trc.initialData.leftTeam.members.length) fail('TrialRaidChallengeResponse.initialData empty');
  else ok(`trial battle type=${trc.initialData.battleType} reward=${(trc.reward.asset || []).length}`);
  await ask('ChallengeWorldBossRequest', { bossId: 1, fleetBuildingIds: [] });
  ok('world boss challenge accepted');

  // --- trade -------------------------------------------------------------
  console.log('\n[trade]');
  const ti = await ask('TradeInfoRequest', {});
  ok(`trade coins=${ti.player.coins}/${ti.player.maxCoins} cargo city=${ti.cargo.cityId}`);
  const tb = await ask('TradeBuyRequest', { cityId: 1, goodsId: 1001, buyNum: 5 });
  if (!tb.player.goods.length) fail('trade buy did not add goods');
  else {
    const g = tb.player.goods[0];
    const ts = await ask('TradeSellRequest', { cityId: 1, pid: g.pid, sellNum: g.num });
    ok(`bought ${g.goodsId}x${g.num}, sold, coins=${ts.player.coins} profit=${ts.player.profit}`);
  }

  // --- expedition --------------------------------------------------------
  console.log('\n[expedition]');
  const ex0 = await ask('ExpeditionInfoRequest', {});
  ok(`expedition raid ${ex0.raidId} passed=${ex0.passedStage} heroes=${ex0.hero.length}`);
  const exb = await ask('ExpeditionChallengeRequest', { raidId: 1, stageId: 1 });
  if (!exb.initialData || !exb.initialData.leftTeam.members.length) fail('ExpeditionChallengeResponse.initialData empty');
  else ok(`expedition battle type=${exb.initialData.battleType}`);

  // --- ultra / limited boss ----------------------------------------------
  console.log('\n[ultra]');
  const ui = await ask('UltraInfoRequest', {});
  if (!ui.easyForm || !ui.easyForm.hero.length) fail('UltraInfoResponse.easyForm empty');
  else ok(`ultra easyForm power=${ui.easyForm.power} settle=${ui.settleTime}`);
  const ue = await ask('UltraEnemyRequest', { lv: 1, wave: 1 });
  ok(`ultra enemy heroes=${ue.form.hero.length}`);
  const uf = await ask('UltraFightRequest', { lv: 1, affixId: [] });
  ok(`ultra fight win=${uf.win} score=${uf.score}`);
  const lb = await ask('LimitedBossInfoRequest', {});
  if (!lb.bossInfo || !lb.bossInfo.bossId) fail('LimitedBossInfoResponse.bossInfo missing');
  else ok(`limited boss ${lb.bossInfo.bossId} hp ${lb.bossInfo.leftHp}/${lb.bossInfo.maxHp}`);

  // --- factory building --------------------------------------------------
  console.log('\n[factory]');
  await ask('BuildBuildingRequest', { buildingId: '1切鱼厂' });
  await ask('FinishUpgradeBuildingRequest', { buildingId: '1切鱼厂' });
  const wf0 = await ask('OnWaterRequest', {});
  const fishFactory = (wf0.building || []).find((b) => b.buildingId === '1切鱼厂');
  if (!fishFactory) fail('1切鱼厂 missing after build');
  else if (!fishFactory.factory || !Array.isArray(fishFactory.factory.factoryQ)) fail('1切鱼厂 factory is null (factory panel would crash)');
  else ok(`1切鱼厂 factory queue=${fishFactory.factory.factoryQ.length}`);
  await ask('StartFishingRequest', {});
  await ask('StartFishingRequest', {});
  await ask('StartFactoryProduceRequest', { buildingId: '1切鱼厂', productId: '生鱼片' });
  const wfp = await ask('OnWaterRequest', {});
  const ffp = (wfp.building || []).find((b) => b.buildingId === '1切鱼厂');
  if (!ffp || !ffp.factory || !ffp.factory.factoryQ.length) fail('StartFactoryProduceRequest did not queue a product');
  else ok(`cutting factory queue=${ffp.factory.factoryQ.length}, first ${ffp.factory.factoryQ[0].productId}`);

  // Finished queue entries must land in factory.finishedProducts: the panel's
  // reward tray and the "collect" button read that field, and stale finished
  // entries would keep all 6 slots blocked.
  await ask('SpeedUpFactoryProduceRequest', {
    buildingId: '1切鱼厂', index: 0, speedUp: { type: 2, useNum: 10 },
  });
  const wfs = await ask('OnWaterRequest', {});
  const ffs = (wfs.building || []).find((b) => b.buildingId === '1切鱼厂');
  const tray = ffs && ffs.factory && ffs.factory.finishedProducts;
  if (!tray || !tray.length) fail('finished product did not move to finishedProducts');
  else if (ffs.factory.factoryQ.length) fail('finished product stayed in factoryQ and blocks the slot');
  else ok(`finished tray=${tray.map((p) => p.id + 'x' + p.num).join(',')}, queue=${ffs.factory.factoryQ.length}`);
  const gain = await ask('GainFactoryProduceRequest', { buildingId: '1切鱼厂' });
  const gained = (gain.products && gain.products.asset) || [];
  if (!gained.some((a) => a.id === '生鱼片' && a.num >= 1)) fail('GainFactoryProduceResponse has no 生鱼片');
  else {
    const items = await ask('AllItemRequest', {});
    const raw = (items.items || []).find((i) => i.itemId === '生鱼片');
    if (!raw) fail('collected 生鱼片 not in inventory');
    else ok(`collected 生鱼片 x${raw.num}`);
  }

  // Residents now ask for batches, not single units, so stock the first-tier
  // product the same way a player would: fish, produce, speed up, collect.
  for (let i = 0; i < 8; i++) await ask('StartFishingRequest', {});
  for (let i = 0; i < 6; i++) {
    await ask('StartFactoryProduceRequest', { buildingId: '1切鱼厂', productId: '生鱼片' });
  }
  for (let i = 0; i < 6; i++) {
    await ask('SpeedUpFactoryProduceRequest', {
      buildingId: '1切鱼厂', index: 0, speedUp: { type: 2, useNum: 10 },
    });
  }
  await ask('GainFactoryProduceRequest', { buildingId: '1切鱼厂' });

  // --- worker orders (居民需求) -------------------------------------------
  console.log('\n[worker order]');
  let w1 = await ask('OnWaterRequest', {});
  let wOrders = w1.workerOrder || [];
  if (!wOrders.length) fail('OnWaterResponse.workerOrder is empty (居民需求 task cannot progress)');
  else ok(`worker orders=${wOrders.length}, first ${wOrders[0].requirements.map((r) => r.id + 'x' + r.num).join('+')}`);
  // The game ships exactly three worker bodies (Worker1..3, chosen by
  // workerId % 3) and four world slots, so there must be exactly three
  // residents on slots 1..3, one distinct body each.
  if (wOrders.length !== 3) fail('expected 3 residents, got ' + wOrders.length);
  const wIds = wOrders.map((o) => Number(o.workerId));
  if (new Set(wIds).size !== wIds.length) fail('resident ids are not unique: ' + wIds.join(','));
  else ok(`residents=${wIds.join(',')}`);
  const wBodies = wIds.map((id) => id % 3);
  if (new Set(wBodies).size !== wBodies.length) fail('worker bodies are not distinct: ' + wBodies.join(','));
  const wSlots = wOrders.map((o) => Number(o.index)).sort((a, b) => a - b);
  if (wSlots.join(',') !== '1,2,3') fail('resident slots must be 1,2,3, got ' + wSlots.join(','));
  const wTexts = wOrders.map((o) => Number(o.textId));
  if (new Set(wTexts).size !== wTexts.length) fail('duplicate request text among residents: ' + wTexts.join(','));
  const wNums = wOrders.reduce((acc, o) => acc.concat((o.requirements || []).map((r) => Number(r.num))), []);
  if (wNums.some((n) => !(n >= 2))) fail('worker order quantities still trivial: ' + wNums.join(','));
  else ok(`requirement sizes=${wNums.join(',')}`);
  if (!(w1.orderOfTheDay && typeof w1.orderOfTheDay.orderNum === 'number')) fail('orderOfTheDay missing');
  const wInv = async () => {
    const r = await ask('AllItemRequest', {});
    return new Map((r.items || []).map((i) => [i.itemId, Number(i.num) || 0]));
  };
  const wItems = await wInv();
  const wAffordable = (o) => (o.requirements || []).every((r) => (wItems.get(r.id) || 0) >= r.num);
  let wTarget = wOrders.find(wAffordable);
  for (let wTries = 0; !wTarget && wTries < 12; wTries++) {
    const wPushed = next('SCWorkerOrder', 5000);
    await ask('DenyOrderRequest', { index: wOrders[0].index });
    const wSc = await wPushed;
    wOrders = (wSc && wSc.order) || [];
    wTarget = wOrders.find(wAffordable);
  }
  if (!wTarget) fail('could not obtain a fillable worker order');
  else {
    const wNeed = wTarget.requirements[0];
    const wMark = inbox.length;
    const wFin = await ask('FinishWorkerOrderRequest', { index: wTarget.index });
    const wGained = (wFin.reward && wFin.reward.asset) || [];
    if (!wGained.length) fail('FinishWorkerOrderResponse.reward empty');
    const wAfter = await wInv();
    if ((wAfter.get(wNeed.id) || 0) !== (wItems.get(wNeed.id) || 0) - wNeed.num) fail('worker order did not consume ' + wNeed.id);
    // The item model merges pushes, so an exhausted stack has to arrive as
    // num=0; otherwise the client still believes it owns the items and keeps
    // re-sending an order the server already consumed.
    const itemPush = inbox.slice(wMark).find(([n]) => n === 'SCUpdateItem');
    if ((wAfter.get(wNeed.id) || 0) === 0) {
      const zero = itemPush && (itemPush[1].items || []).find((i) => i.itemId === wNeed.id);
      if (!zero || Number(zero.num) !== 0) fail('SCUpdateItem did not zero out depleted ' + wNeed.id);
      else ok(`depleted ${wNeed.id} pushed as num=0`);
    }
    const w2 = await ask('OnWaterRequest', {});
    if (!(w2.orderOfTheDay && w2.orderOfTheDay.orderNum === (w1.orderOfTheDay.orderNum + 1))) fail('orderOfTheDay.orderNum not incremented');
    else ok(`worker order finished: -${wNeed.num} ${wNeed.id}, +${wGained.map((a) => a.id + 'x' + a.num).join('+')}, daily=${w2.orderOfTheDay.orderNum}`);
    if (!(w2.workerOrder || []).length) fail('no replacement worker order');
    if (!(w2.workerOrder || []).some((o) => Number(o.workerId) === Number(wTarget.workerId))) fail('resident identity changed after finishing an order');
    else ok('replacement order came from the same resident');
  }

  // --- diamond shop (local, no payment) -----------------------------------
  // The shop requests a pay order from the server and would then open the
  // WeChat payment sheet; locally the server credits the pack immediately and
  // pushes SCEWorldOrderDelivery, which the client treats as a paid order.
  console.log('\n[diamond shop]');
  const rubyOf = async () => {
    const r = await ask('AllResourceRequest', {});
    const row = (r.list || []).find((x) => x.res === 4); // RUBY
    return row ? Number(row.amount) : 0;
  };
  const rubyBefore = await rubyOf();
  const pPay1 = next('SCEWorldOrderDelivery', 5000);
  const pay1 = await ask('EWorldPayOrderIdRequest', { productId: 'diamondCharge_01' });
  if (!pay1.orderNo) fail('EWorldPayOrderIdResponse.orderNo missing');
  const deliver1 = await pPay1;
  const d1 = ((deliver1.reward && deliver1.reward.assetPackage && deliver1.reward.assetPackage.asset) || []);
  const d1Ruby = d1.filter((a) => a.id === 'RUBY').reduce((s, a) => s + Number(a.num || 0), 0);
  if (d1Ruby !== 200) fail('first diamond purchase delivered ' + d1Ruby + ' RUBY (expected 100 + 100 first-time bonus)');
  const rubyMid = await rubyOf();
  if (rubyMid !== rubyBefore + 200) fail('RUBY not credited: ' + rubyBefore + ' -> ' + rubyMid);
  else ok(`bought 钻石直充 pack 1: +${d1Ruby} RUBY (total ${rubyMid})`);
  const pPay2 = next('SCEWorldOrderDelivery', 5000);
  await ask('EWorldPayOrderIdRequest', { productId: 'diamondCharge_01' });
  const deliver2 = await pPay2;
  const d2 = ((deliver2.reward && deliver2.reward.assetPackage && deliver2.reward.assetPackage.asset) || []);
  const d2Ruby = d2.filter((a) => a.id === 'RUBY').reduce((s, a) => s + Number(a.num || 0), 0);
  if (d2Ruby !== 110) fail('repeat diamond purchase delivered ' + d2Ruby + ' RUBY (expected 100 + 10)');
  else ok(`repeat purchase: +${d2Ruby} RUBY`);

  // --- buy missing goods with diamonds ------------------------------------
  // Worker orders and shops open a "buy missing goods" popup that sends
  // CommonBuyGoodsRequest; the server prices it from ItemPriceCfg and deducts
  // RUBY. Without this handler the popup closes but nothing is granted.
  console.log('\n[buy goods]');
  const bgItems = await ask('AllItemRequest', {});
  const bgBefore = ((bgItems.items || []).find((i) => i.itemId === '生鱼片') || {}).num || 0;
  const bgRuby = await rubyOf();
  const bgBuy = await ask('CommonBuyGoodsRequest', { goods: [{ itemId: '生鱼片', num: 2 }] });
  const bgGained = (bgBuy.reward && bgBuy.reward.asset) || [];
  if (!bgGained.some((a) => a.id === '生鱼片' && Number(a.num) >= 2)) fail('CommonBuyGoodsResponse did not grant 生鱼片');
  const bgAfter = ((await ask('AllItemRequest', {})).items || []).find((i) => i.itemId === '生鱼片');
  if (!bgAfter || Number(bgAfter.num) !== Number(bgBefore) + 2) fail('bought goods not in inventory: ' + bgBefore + ' -> ' + (bgAfter && bgAfter.num));
  const bgRubyAfter = await rubyOf();
  if (bgRubyAfter !== bgRuby - 20) fail('buy goods did not deduct 20 RUBY: ' + bgRuby + ' -> ' + bgRubyAfter);
  else ok(`bought 生鱼片 x2 for 20 RUBY`);

  // --- city war / chip mines ---------------------------------------------
  console.log('\n[city war]');
  const cf = await ask('CityFortInfoRequest', { cityId: 1 });
  ok(`fort state=${cf.fort.state} type='${cf.fort.type}' fund=${cf.fortFund}`);
  await ask('BuildFortRequest', { cityId: 1, type: '挖沙船' });
  const cf2 = await ask('CityFortInfoRequest', { cityId: 1 });
  if (cf2.fort.state !== 2) fail('fort not under construction after build');
  else ok(`fort building type=${cf2.fort.type}`);
  await ask('DeclareWarRequest', { cityId: 2 });
  const wd = await ask('WarDeclarationRequest', {});
  ok(`war declarations=${(wd.declarations || []).length} assemble=${wd.assembleCityId}`);
  const cml = await ask('ChipMineListRequest', {});
  if (!cml.chipMines || !cml.chipMines.length) fail('ChipMineListResponse empty');
  else ok(`chip mines=${cml.chipMines.length}`);
  const cmr = await ask('ChipMineRewardRequest', {});
  ok(`chip mine reward max=${cmr.rewardInfo.maxRewardTimes}`);

  // --- resources ---------------------------------------------------------
  console.log('\n[summary]');
  const res = await ask('AllResourceRequest', {});
  ok(`resources: ${(res.list || []).map((r) => r.res + ':' + r.amount).join(', ') || 'none'}`);
}

(async () => {
  try {
    const login = await next('LoginResponse');
    ok('LoginResponse');
    // VipUtil.effect() does levelCfg(playerInfo.vip.vipLevel).effects without a
    // guard and VipLevelCfg starts at level 1; a 0 level crashes factory panels.
    const vip = login && login.playerInfo && login.playerInfo.vip;
    if (!vip || !(vip.vipLevel >= 1)) fail(`bad vip in LoginResponse: ${JSON.stringify(vip)}`);
    else ok(`vip level=${vip.vipLevel}`);
    // WorldIdRule.getSeason() must land on a season that exists in the config
    // tables (they start at 1). Season 0 makes SeasonUtil lookups undefined and
    // crashes panels such as RecruitView._refreshTask.
    const worldId = Number(login && login.playerInfo && login.playerInfo.worldId) || 0;
    const season = Math.floor(worldId / 1e6) % 1000;
    if (season < 1) fail(`playerInfo.worldId=${worldId} maps to season ${season}`);
    else ok(`worldId=${worldId} -> season ${season}`);

    console.log('\n[pipeline] ' + PIPELINE.length + ' requests');
    const before = recvSeq;
    for (const [name, body] of PIPELINE) {
      const p = next(responseNameFor(name), 8000);
      send(name, body);
      await p;
    }
    ok(`pipeline complete, seq advanced ${before} -> ${recvSeq}`);

    // --- guide persistence (intro story must not replay) -----------------
    console.log('\n[guide]');
    const g1 = await ask('GuideInfoRequest', {});
    ok(`guide stage=${g1.guide.stage} step=${g1.guide.step}`);
    await ask('UpdateGuideRequest', { guide: { stage: 2, step: 1 } });
    const g2 = await ask('GuideInfoRequest', {});
    if (g2.guide.stage !== 2 || g2.guide.step !== 1) fail('guide progress not persisted');
    else ok('guide progress persisted');

    await walkGameplay();

    console.log('\n[result]');
    if (seqViolations) fail(`${seqViolations} receive-sequence gaps`);
    if (failures.length) {
      console.log(`FAILED (${failures.length})`);
      process.exit(1);
    }
    console.log('ALL PASS');
    process.exit(0);
  } catch (e) {
    console.error('\nERROR', e.message);
    process.exit(1);
  }
})();
