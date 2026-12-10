// Gameplay layer for the local fake gateway.
//
// Everything here is driven by the game's own config tables (loaded from the
// DevTools simulator cache), so ids, costs, rewards and task text all match
// what the client expects. State is persisted to save.json between runs.
const fs = require('fs');
const path = require('path');
const { loadTables } = require('./config');

const TABLES = loadTables().tables || {};

// ---- config indexes ------------------------------------------------------
function indexBy(table, key) {
  const m = new Map();
  for (const row of TABLES[table] || []) m.set(row[key], row);
  return m;
}

const BuildingUnlockCfg = indexBy('BuildingUnlockCfg', 'buildingId');
const MainTaskById = indexBy('MainTaskCfg', 'taskId');
const ItemCfg = indexBy('ItemCfg', 'id');
const ResourceCfg = indexBy('ResourceCfg', 'id');
const GarbageById = indexBy('GarbageProductionCfg', 'id');

// buildingType -> [BuildingUpgradeCfg rows sorted by level]
const BuildingUpgradeByType = new Map();
for (const row of TABLES.BuildingUpgradeCfg || []) {
  if (!BuildingUpgradeByType.has(row.buildingType)) BuildingUpgradeByType.set(row.buildingType, []);
  BuildingUpgradeByType.get(row.buildingType).push(row);
}
for (const list of BuildingUpgradeByType.values()) list.sort((a, b) => a.level - b.level);

// buildingType -> [BuildingProduceCfg rows]
const ProduceByType = new Map();
for (const row of TABLES.BuildingProduceCfg || []) {
  if (!ProduceByType.has(row.buildType)) ProduceByType.set(row.buildType, []);
  ProduceByType.get(row.buildType).push(row);
}

const PlayerUpgradeCfg = (TABLES.PlayerUpgradeCfg || []).slice().sort((a, b) => a.level - b.level);

// PlayerUpgradeCfg.costExp is the EXP needed to go from level-1 to level
// (the client shows playerInfo.exp / playerLvCfg(level+1).costExp, i.e. exp is
// reset every level). LEVEL_MODEL marks saves written under this model.
const LEVEL_MODEL = 2;
const LEVEL_COST = new Map(); // level -> exp needed to reach it
for (const row of PlayerUpgradeCfg) {
  if (!LEVEL_COST.has(row.level)) LEVEL_COST.set(row.level, Math.max(0, Number(row.costExp) || 0));
}
const MAX_PLAYER_LEVEL = PlayerUpgradeCfg.reduce((m, r) => Math.max(m, r.level), 1);

// Walk the per-level costs down from 1 with a lifetime EXP total.
function levelFromTotalExp(total) {
  let level = 1;
  let exp = Math.max(0, Math.floor(Number(total) || 0));
  while (level < MAX_PLAYER_LEVEL) {
    const need = LEVEL_COST.has(level + 1) ? LEVEL_COST.get(level + 1) : null;
    if (need === null || exp < need) break;
    exp -= need;
    level += 1;
  }
  return { level, exp };
}

const ITEM = 0;      // DisplayAssetType.ITEM
const RESOURCE = 1;  // DisplayAssetType.RESOURCE

// ---- small helpers -------------------------------------------------------
const nowSec = () => Math.floor(Date.now() / 1000);

function buildUpgradeCfg(buildingType, level) {
  const list = BuildingUpgradeByType.get(buildingType) || [];
  return list.find((r) => r.level === level) || null;
}

function isResource(id) {
  return ResourceCfg.has(id);
}

function assetTypeOf(id) {
  return isResource(id) ? RESOURCE : ITEM;
}

// ---- state ---------------------------------------------------------------
const SAVE_FILE = process.env.SAVE_FILE || path.join(__dirname, 'save.json');

function defaultState() {
  return {
    version: 2,
    player: {
      playerId: 1000001,
      name: 'LocalPlayer',
      level: 1,
      exp: 0,
      power: 0,
      mainlineStage: 1,
      createTime: nowSec(),
      guildId: 1001,
    },
    // Starter materials: the newbie guide immediately builds a fishing chair
    // (木材 15 + 塑料 15) before the player has collected that much plastic.
    // Starter kit: building materials plus enough gacha tickets to try the
    // hero/antique pools (the welcome mail hands out 10 more 抽卡券 later).
    items: { '木材': 60, '塑料': 60, '抽卡券': 10, '藏品券': 10 },
    resources: { EXP: 0, GOLD: 0, RUBY: 0 },
    // level 0 + buildFinishTime > 0 means "under construction".
    buildings: [{ buildingId: '1基地', level: 1, buildStartTime: 0, buildFinishTime: 0 }],
    // Starter debris so the sea is not empty on a fresh save.
    floaters: [
      { floaterId: '木材垃圾1', num: 5 },
      { floaterId: '木材垃圾2', num: 5 },
      { floaterId: '木材垃圾3', num: 5 },
      { floaterId: '木材垃圾4', num: 5 },
      { floaterId: '塑料垃圾1', num: 3 },
      { floaterId: '塑料垃圾2', num: 3 },
    ],
    nextFloaterAt: 0,
    floaterSeq: 0,
    task: { taskId: 1, rewardClaimed: false, counters: {} },
    // Fishing / diving / salvage minigame progression (FishLevelCfg etc).
    fishing: { level: 1, gotStageId: 0, score: 0, caught: {} },
    diving: { level: 1 },
    salvage: { level: 1 },
    // heroId -> { level, star }; formation is a list of { heroId, pos }.
    heroes: {},
    formation: [],
    // Crafted equipment; equipMaking is the single factory job in progress.
    equips: [],
    equipMaking: null,
    badges: [],
    pets: [],
    supplies: [],
    heroChips: {},
    antiques: {},
    antiqueSuits: {},
    antiqueMaster: { level: 0, exp: 0 },
    shops: {},
    uidSeq: 0,
    recruit: { times: 0, freeEndTimeSeconds: 0 },
    daily: { date: '', tasks: {}, activity: 0, claimedTasks: [], claimedActivity: [] },
    afk: { start: 0 },
    // Newbie guide progress, mirrored from UpdateGuideRequest. Once the client
    // reports stage 2 the tutorial is over and must not replay on relogin.
    guide: { stage: 0, step: 0, triggers: [] },
    emails: [],
    mailSeeded: false,
    stats: { pickups: 0, shipsBuilt: 0 },
  };
}

function loadState() {
  try {
    if (fs.existsSync(SAVE_FILE)) {
      const s = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
      if (s && s.version === 2) {
        const st = Object.assign(defaultState(), s);
        // Saves written before guide progress was persisted: if the player has
        // already moved past the first tasks, the tutorial was completed and
        // must not replay the intro story on the next login.
        if (!s.guide) {
          const progressed = (st.task && st.task.taskId > 1) || (st.buildings || []).length > 1;
          if (progressed) st.guide = { stage: 2, step: 1, triggers: [] };
        }
        // Saves written before the per-level EXP model stored a cumulative
        // total in player.exp (and the EXP resource), which the old code then
        // compared against each row's costExp - that inflated the level (a
        // player with 1.8k EXP was reported as level 13 and every building
        // unlocked at once). Convert the lifetime total once.
        if (s.levelModel !== LEVEL_MODEL) {
          const total = Math.max(Number(st.player.exp) || 0, Number(st.resources && st.resources.EXP) || 0);
          const lv = levelFromTotalExp(total);
          st.player.level = lv.level;
          st.player.exp = lv.exp;
          st.levelModel = LEVEL_MODEL;
        }
        // The EXP resource mirrors the current level's exp bar.
        st.resources = st.resources || {};
        st.resources.EXP = st.player.exp;
        // Older rolls could hand out NPC boss rows from HeroCfg; drop anything
        // that is not a playable hero so power totals stay sane.
        const playable = new Set((TABLES.HeroCfg || []).filter((r) => r.type === '英雄').map((r) => r.id));
        for (const id of Object.keys(st.heroes || {})) if (!playable.has(id)) delete st.heroes[id];
        st.formation = (st.formation || []).filter((f) => st.heroes[f.heroId]);
        return st;
      }
    }
  } catch (e) {
    console.error('[game] save load failed:', e.message);
  }
  return defaultState();
}

const state = loadState();

// Formation presets/positions must be usable from the first request: older
// saves carry presetId 0 and free-form positions, which make the client's
// formation panel look up an empty FormationTypePositionCfg list.
if (!Array.isArray(state.formation)) state.formation = [];
if (!Array.isArray(state.formationPresets) || !state.formationPresets.length) state.formationPresets = [1];
normalizeFormationPositions();
// The VIP shop (and every other shop tab) is gated on having the 商店
// building; it normally unlocks at player level 13. Add it directly so the
// local sandbox can open the shop UI at any level.
if (Array.isArray(state.buildings) && !state.buildings.some((b) => b.buildingId === '1商店')) {
  state.buildings.push({ buildingId: '1商店', level: 1, buildStartTime: 0, buildFinishTime: 0, productStartTime: nowSec() });
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.writeFileSync(SAVE_FILE, JSON.stringify(state, null, 1)); } catch (e) {
      console.error('[game] save failed:', e.message);
    }
  }, 300);
}

// ---- assets / items / resources -----------------------------------------
function asset(id, num) {
  return { type: assetTypeOf(id), id: String(id), num: Math.round(num) };
}

function countOf(id) {
  return isResource(id) ? (state.resources[id] || 0) : (state.items[id] || 0);
}

function grantAsset(id, num, changed) {
  if (num === 0) return;
  if (isResource(id)) {
    state.resources[id] = (state.resources[id] || 0) + num;
    // Player EXP is the same pool as the EXP resource: level up as it grows.
    if (id === 'EXP' && num > 0) addExp(num);
    if (changed) changed.resources.add(id);
  } else {
    state.items[id] = (state.items[id] || 0) + num;
    if (state.items[id] <= 0) delete state.items[id];
    if (changed) changed.items.add(id);
  }
}

// Convert a config reward/consume list ([["EXP",5],["塑料",15]] or
// ["EXP",20]) into assets and apply it. Returns the DisplayAsset list.
function grantList(list, changed) {
  if (!list) return [];
  let entries;
  if (Array.isArray(list) && list.length === 2 && !Array.isArray(list[0])) entries = [list];
  else entries = list;
  const out = [];
  for (const e of entries) {
    if (!Array.isArray(e) || e.length < 2) continue;
    const id = e[0];
    const num = Number(e[1]);
    if (!id || !num) continue;
    grantAsset(id, num, changed || null);
    out.push(asset(id, num));
  }
  return out;
}

function canAfford(list) {
  if (!list) return true;
  for (const e of list) {
    if (!Array.isArray(e)) continue;
    if (countOf(e[0]) < Number(e[1])) return false;
  }
  return true;
}

function spendList(list) {
  if (!list) return true;
  if (!canAfford(list)) return false;
  for (const e of list) grantAsset(e[0], -Number(e[1]), null);
  return true;
}

function itemList() {
  return Object.entries(state.items)
    .filter(([, n]) => n > 0)
    .map(([itemId, num]) => ({ itemId, num }));
}

function resourceList() {
  return Object.entries(state.resources)
    .filter(([id]) => ResourceCfg.has(id))
    .map(([id, amount]) => ({ res: resourceEnum(id), amount }));
}

function resourceEnum(id) {
  const ENUM = { EXP: 1, GOLD: 3, RUBY: 4, ARENA_POINT: 5, LEAGUE_POINT: 6, SNOWBALL_STAMINA: 7, DUAL_COMBINE_STAMINA: 8 };
  return ENUM[id] || 0;
}

// Serialise the "what changed" sets produced by a handler into pushes.
// Items are merged on the client: a stack that hit zero disappears from
// state.items, so it must be sent explicitly as num=0 or the client keeps the
// stale amount (it then thinks it can still hand in an order that the server
// already consumed).
function changePushes(changed) {
  const pushes = [];
  if (changed.items.size) {
    const items = itemList();
    const sent = new Set(items.map((i) => i.itemId));
    for (const id of changed.items) if (!sent.has(id) && !(state.items[id] > 0)) items.push({ itemId: id, num: 0 });
    pushes.push({ name: 'SCUpdateItem', body: { items } });
  }
  if (changed.resources.size) pushes.push({ name: 'SCUpdateResource', body: { list: resourceList() } });
  if (changed.resources.has('EXP')) {
    pushes.push({ name: 'SCPlayerExpUpdate', body: { level: state.player.level, exp: state.player.exp } });
  }
  return pushes;
}

function newChangeSet() {
  return { items: new Set(), resources: new Set() };
}

// ---- player level / exp --------------------------------------------------
// exp is level-local: costExp(L+1) is what it takes to go from L to L+1, and
// the leftover carries into the next level.
function addExp(n) {
  if (!n) return;
  state.player.exp = Math.max(0, (state.player.exp || 0) + n);
  if (n > 0) {
    let guard = 0;
    while (guard++ < MAX_PLAYER_LEVEL + 10) {
      const next = state.player.level + 1;
      if (next > MAX_PLAYER_LEVEL) break;
      const need = LEVEL_COST.has(next) ? LEVEL_COST.get(next) : null;
      if (need === null || state.player.exp < need) break;
      state.player.exp -= need;
      state.player.level = next;
    }
  }
  // The EXP resource doubles as the exp bar value.
  state.resources = state.resources || {};
  state.resources.EXP = state.player.exp;
  save();
}

// ---- main task chain -----------------------------------------------------
const MAIN_TASK_LAST = (TABLES.MainTaskCfg || []).reduce((m, r) => Math.max(m, r.taskId), 0);

function taskCfg(taskId) {
  return MainTaskById.get(taskId) || null;
}

// Same rule the client uses in TaskUtil.taskProgress().
function taskNeed(cfg) {
  if (!cfg) return 0;
  switch (cfg.type) {
    case '升级建筑': {
      const parts = String(cfg.params[1] || '1|1').split('|');
      return parseInt(parts[0], 10) || 1;
    }
    case '拥有指定资源':
    case '获取资源':
    case '生产物品':
    case '种植作物':
    case '占领资源地':
    case '击败野怪':
    case '英雄升星':
    case '英雄万能升星':
    case '藏品万能升星':
    case '强化装备':
    case '分解装备':
    case '分解海兽':
      return parseInt(cfg.params[1], 10) || 1;
    case '试炼挑战':
      return 1;
    default:
      return parseInt(cfg.params[0], 10) || 1;
  }
}

function taskProgress(cfg) {
  if (!cfg) return 0;
  if (cfg.type === '拥有指定资源' || cfg.type === '获取资源') {
    return Math.min(countOf(cfg.params[0]), taskNeed(cfg));
  }
  if (cfg.type === '升级建筑') {
    const parts = String(cfg.params[1] || '1|1').split('|');
    const gate = parseInt(parts[1], 10) || 1;
    const have = state.buildings.filter((b) => {
      const unlock = BuildingUnlockCfg.get(b.buildingId);
      return unlock && unlock.buildingType === cfg.params[0] && b.level >= gate;
    }).length;
    return Math.min(have, taskNeed(cfg));
  }
  return Math.min(state.task.counters[cfg.taskId] || 0, taskNeed(cfg));
}

function mainTaskBody() {
  const cfg = taskCfg(state.task.taskId);
  return {
    taskId: state.task.taskId,
    progress: taskProgress(cfg),
    rewardClaimed: state.task.rewardClaimed,
  };
}

// ---- storm tasks ---------------------------------------------------------
// DisplayStorm.task must contain one entry per StormTaskCfg row of that
// group; the storm popup indexes it by taskId without a guard.
function stormTaskProgress(row) {
  const t = row.type;
  const p = row.params || [];
  if (t === '拥有指定资源') return Math.min(countOf(p[0]) || 0, Number(p[1]) || 1);
  if (t === '关卡进度') return Math.min(state.player.mainlineStage || 1, Number(p[0]) || 1);
  if (t === '升级建筑') {
    const name = String(p[0] || '');
    const need = Number(String(p[1] || '').split('|')[0]) || 1;
    const b = state.buildings.find((x) => x.level > 0 && String(x.buildingId).replace(/^\d+/, '') === name);
    return b ? Math.min(b.level, need) : 0;
  }
  return 0;
}

function stormBody() {
  if (!state.stormStart) {
    state.stormStart = nowSec() - 86400;
    save();
  }
  const startTime = state.stormStart;
  return [1, 2, 3, 4].map((groupId) => ({
    groupId,
    task: (TABLES.StormTaskCfg || [])
      .filter((r) => Number(r.groupId) === groupId)
      .map((r) => ({ taskId: Number(r.taskId), progress: stormTaskProgress(r) })),
    gotReward: !!(state.stormGot && state.stormGot[groupId]),
    startTime,
  }));
}

function claimStormReward(groupId) {
  state.stormGot = state.stormGot || {};
  const changed = newChangeSet();
  const id = Number(groupId) || 1;
  if (state.stormGot[id]) return { assets: [], changed };
  const row = (TABLES.StormTaskRewardCfg || []).find((r) => Number(r.groupId) === id);
  const assets = row ? grantList(row.reward, changed) : [];
  state.stormGot[id] = true;
  save();
  return { assets, changed };
}

// ---- pass-stage (通关奖励) ----------------------------------------------
// PassStagePackCfg groups rows by `stage` (1-based tab) and gates each row on
// `needStage` (mainline progress). The client's welfare "通关奖励" tab lists
// these packs, red-dots groups in PassStageResponse.rwdStage and pays
// freeReward through PassStageGotRewardRequest.
const PASS_STAGE_GROUPS = [...new Set((TABLES.PassStagePackCfg || []).map((r) => Number(r.stage)))]
  .filter((n) => n > 0)
  .sort((a, b) => a - b);

function passStageRows(group) {
  return (TABLES.PassStagePackCfg || [])
    .filter((r) => Number(r.stage) === Number(group))
    .sort((a, b) => Number(a.needStage) - Number(b.needStage));
}

function passStageClaimed() {
  if (!state.passStage) state.passStage = { free: {} };
  if (!state.passStage.free) state.passStage.free = {};
  return state.passStage.free;
}

function passStageClaimable(group) {
  const mainline = Number(state.player.mainlineStage) || 1;
  const claimed = passStageClaimed()[group] || {};
  return passStageRows(group).some((r) => mainline >= Number(r.needStage) && !claimed[r.rwdId]);
}

function passStageGotList() {
  const claimed = passStageClaimed();
  return PASS_STAGE_GROUPS.map((g) => {
    const rows = passStageRows(g);
    const c = claimed[g] || {};
    return { id: g, freeGot: rows.length > 0 && rows.every((r) => c[r.rwdId]), payGot: false };
  });
}

function passStageBody() {
  return {
    got: passStageGotList(),
    activePay: false,
    maxOpenStage: Number(state.player.mainlineStage) || 1,
    rwdStage: PASS_STAGE_GROUPS.filter((g) => passStageClaimable(g)),
  };
}

function claimPassStage(group) {
  const changed = newChangeSet();
  const assets = [];
  const g = Number(group) || 1;
  const mainline = Number(state.player.mainlineStage) || 1;
  const claimed = passStageClaimed();
  claimed[g] = claimed[g] || {};
  for (const r of passStageRows(g)) {
    if (mainline < Number(r.needStage) || claimed[g][r.rwdId]) continue;
    for (const e of r.freeReward || []) {
      if (!e || !e[0]) continue;
      const num = Number(e[1]) || 0;
      if (!num) continue;
      grantAsset(e[0], num, changed);
      assets.push(asset(e[0], num));
    }
    claimed[g][r.rwdId] = true;
  }
  save();
  return {
    // PassStageGotRewardResponse.reward is a DisplayAssetPackage (asset[]),
    // unlike DispRewardPackage which nests it under assetPackage.
    body: { got: passStageGotList(), reward: { asset: assets }, nextStage: 0, nextActivePay: false },
    changed,
  };
}

// Most task progress is derived from state (item counts, building levels), so
// callers snapshot before an action and compare after it to decide whether a
// SCMainTaskUpdate push is warranted.
function taskSnapshot() {
  const cfg = taskCfg(state.task.taskId);
  return { taskId: state.task.taskId, progress: cfg ? taskProgress(cfg) : 0 };
}

function taskChangedSince(snap) {
  if (!snap) return false;
  if (snap.taskId !== state.task.taskId) return true;
  const cfg = taskCfg(state.task.taskId);
  return (cfg ? taskProgress(cfg) : 0) !== snap.progress;
}

// Record an event that may satisfy the current task when progress is not
// derivable from state alone (produced items, stages cleared, ...).
function bumpTask(kind, id, delta) {
  const cfg = taskCfg(state.task.taskId);
  if (!cfg || state.task.rewardClaimed) return false;
  if (kind === 'produce' && cfg.type === '生产物品' && cfg.params[0] === id) {
    state.task.counters[cfg.taskId] = (state.task.counters[cfg.taskId] || 0) + (delta || 1);
  } else if (kind === 'stage' && cfg.type === '关卡进度') {
    state.task.counters[cfg.taskId] = Math.max(state.task.counters[cfg.taskId] || 0, Number(id) || 0);
  } else if (kind === 'workerOrder' && cfg.type === '累计居民需求') {
    state.task.counters[cfg.taskId] = (state.task.counters[cfg.taskId] || 0) + (delta || 1);
  } else if (kind === 'counter') {
    state.task.counters[cfg.taskId] = (state.task.counters[cfg.taskId] || 0) + (delta || 1);
  } else {
    return false;
  }
  save();
  return true;
}

function claimMainTask() {
  const cfg = taskCfg(state.task.taskId);
  const changed = newChangeSet();
  if (!cfg || state.task.rewardClaimed) return { changed, assets: [] };
  if (taskProgress(cfg) < taskNeed(cfg)) return { changed, assets: [] };
  const assets = [];
  for (const e of cfg.reward || []) {
    if (!Array.isArray(e)) continue;
    grantAsset(e[0], Number(e[1]), changed);
    assets.push(asset(e[0], Number(e[1])));
  }
  state.task.rewardClaimed = true;
  save();
  return { changed, assets };
}

// Advance to the next main task once the previous reward was claimed.
function advanceTaskIfDone() {
  while (true) {
    const cfg = taskCfg(state.task.taskId);
    if (!cfg || !state.task.rewardClaimed) return false;
    if (state.task.taskId >= MAIN_TASK_LAST) return false;
    state.task.taskId += 1;
    state.task.rewardClaimed = false;
    if (taskProgress(taskCfg(state.task.taskId)) > 0) return true;
  }
}

// ---- water: buildings ----------------------------------------------------
// A finished queue entry becomes a collectable product. The client's reward
// tray (and its "collect all" HUD) reads factory.finishedProducts, so
// completed entries have to be moved there - leaving them in factoryQ both
// hides the reward and keeps the 6 production slots occupied forever.
function settleFactory(b) {
  if (!b || !b.factory) return false;
  const q = b.factory.factoryQ || [];
  if (!q.length) return false;
  const t = nowSec();
  const fp = b.factory.finishedProducts = b.factory.finishedProducts || [];
  const rest = [];
  let changed = false;
  for (const j of q) {
    if (j.finishTime && t >= j.finishTime) {
      const row = fp.find((x) => x.id === j.productId);
      if (row) row.num += 1;
      else fp.push({ id: j.productId, num: 1 });
      changed = true;
    } else {
      rest.push(j);
    }
  }
  if (changed) {
    // Keep idx dense: the panel uses it as the queue position and cancel/speed
    // up requests reference it.
    b.factory.factoryQ = rest.map((j, i) => Object.assign({}, j, { idx: i }));
    save();
  }
  return changed;
}

// Server-driven settlement for connected clients: factory timers finish
// without any request from the client, so the gateway polls this and pushes
// SCUpdateWaterBuilding when a queue entry lands in the reward tray.
function tickFactories() {
  const changed = [];
  for (const b of state.buildings) {
    if (b.factory && b.factory.factoryQ && b.factory.factoryQ.length && settleFactory(b)) {
      changed.push(buildingBody(b));
    }
  }
  return changed;
}

function produceQueueCap() {
  const row = (TABLES.BuildingProduceParamCfg || []).find((r) => r.paramName === '制造位上限');
  return row ? Number(row.paramValue) || 6 : 6;
}

function buildingBody(b) {
  settleFactory(b);
  const unlock = BuildingUnlockCfg.get(b.buildingId);
  const body = { buildingId: b.buildingId, level: b.level };
  // Always send the timers: protobuf decoding leaves absent fields undefined
  // and BuildingHud snapshots them into its countdown, which then renders
  // "NaN秒" and never reaches zero.
  body.buildStartTime = b.buildStartTime || 0;
  body.buildFinishTime = b.buildFinishTime || 0;
  if (b.factory) body.factory = b.factory;
  else if (unlock && ProduceByType.has(unlock.buildingType)) {
    // Factory panels read building.factory.factoryQ without a guard.
    body.factory = { factoryQ: [], finishedProducts: [], autoProductId: '' };
  }
  if (b.auto) body.auto = true;
  if (b.skinId) body.skinId = b.skinId;
  if (b.moveFxId) body.moveFxId = b.moveFxId;
  if (b.streakFxId) body.streakFxId = b.streakFxId;
  if (b.product) body.product = b.product;
  // The world scene looks up `building.fleet` for every own fleet model.
  if (b.level > 0 && isFleetBuilding(b.buildingId)) body.fleet = {};
  // Panels read these sub-objects without guards, so pet/farm/supply buildings
  // must always carry one.
  const kind = String(b.buildingId).replace(/^\d+/, '');
  if (b.level > 0) {
    if (kind === '宠物战备室') {
      const pet = firstPet();
      body.petServe = {
        petUid: pet ? pet.uid : 0,
        upgradeRequirements: petUpgradeRequirements(pet ? pet.grade || 0 : 0),
      };
    } else if (kind === '宠物培育室') {
      body.petBreed = { breedQ: [], maturePets: [], maxQLength: 3 };
    } else if (kind === '农田') {
      body.farm = b.farm ? Object.assign({}, b.farm) : { productId: '', ripeTime: 0, plantTime: 0 };
    } else if (kind === '补给厂') {
      body.supply = { process: 0, normal: 0 };
    }
  }
  const making = state.equipMaking;
  if (making && making.buildingId === b.buildingId) {
    body.equipMaking = {
      makeId: making.makeId,
      finishTime: making.finishTime,
      equipId: making.equipId,
      star: making.star || 0,
    };
  }
  return body;
}

function buildingPush(list) {
  return { name: 'SCUpdateWaterBuilding', body: { building: list.map(buildingBody) } };
}

function findBuilding(id) {
  return state.buildings.find((b) => b.buildingId === id) || null;
}

// Resolve construction timers lazily - the server has no tick loop.
// Returns the set of items/resources granted by finished buildings so the
// caller can push them to the client.
function settleBuildings() {
  const t = nowSec();
  const changed = newChangeSet();
  for (const b of state.buildings) {
    if (b.buildFinishTime && t >= b.buildFinishTime) {
      const unlock = BuildingUnlockCfg.get(b.buildingId);
      b.level = b.buildTargetLevel || Math.max(1, b.level);
      b.buildStartTime = 0;
      b.buildFinishTime = 0;
      b.buildTargetLevel = 0;
      // production starts accruing as soon as the building is usable
      if (!b.productStartTime) b.productStartTime = t;
      if (unlock) grantList(unlock.reward, changed);
      changed.buildings = changed.buildings || new Set();
      changed.buildings.add(b.buildingId);
    }
  }
  if (changed.buildings) save();
  return changed;
}

function startBuild(buildingId) {
  const unlock = BuildingUnlockCfg.get(buildingId);
  const changed = newChangeSet();
  if (!unlock) return { ok: false, changed };
  if (findBuilding(buildingId)) return { ok: false, changed };
  if (state.player.level < (unlock.playerLevel || 1)) return { ok: false, changed };
  for (const cond of unlock.condition || []) {
    const other = findBuilding(cond[0]);
    if (!other || other.level < Number(cond[1])) return { ok: false, changed };
  }
  if (!spendList(unlock.consume)) return { ok: false, changed };
  const t = nowSec();
  const b = {
    buildingId,
    level: 0,
    buildStartTime: t,
    buildFinishTime: t + (unlock.costTime || 0),
    buildTargetLevel: 1,
  };
  state.buildings.push(b);
  save();
  return { ok: true, changed, building: b };
}

function startUpgrade(buildingId) {
  const b = findBuilding(buildingId);
  const changed = newChangeSet();
  if (!b || b.level <= 0) return { ok: false, changed };
  if (b.buildFinishTime) return { ok: false, changed };
  const unlock = BuildingUnlockCfg.get(buildingId);
  const cfg = buildUpgradeCfg(unlock.buildingType, b.level + 1);
  if (!cfg) return { ok: false, changed };
  if (state.player.level < (cfg.playerLevel || 1)) return { ok: false, changed };
  if (!spendList(cfg.consume)) return { ok: false, changed };
  const t = nowSec();
  b.buildStartTime = t;
  b.buildFinishTime = t + (cfg.costTime || 0);
  b.buildTargetLevel = cfg.level;
  save();
  return { ok: true, changed, building: b };
}

function finishUpgrade(buildingId) {
  const b = findBuilding(buildingId);
  if (!b || !b.buildFinishTime) return null;
  b.buildFinishTime = nowSec();
  const changed = settleBuildings();
  return { building: b, changed };
}

// Accumulated product of a building, from its level's `product` list.
const PRODUCT_CYCLE_SECS = 60;
const PRODUCT_CYCLES_CAP = 8;

function buildingProduct(b) {
  const unlock = BuildingUnlockCfg.get(b.buildingId);
  if (!unlock || b.level <= 0) return null;
  const cfg = buildUpgradeCfg(unlock.buildingType, b.level);
  if (!cfg || !cfg.product || !cfg.product.length) return null;
  const since = b.productStartTime || b.buildFinishTime || nowSec();
  const elapsed = Math.max(0, nowSec() - since);
  const cycles = Math.min(PRODUCT_CYCLES_CAP, Math.floor(elapsed / PRODUCT_CYCLE_SECS));
  if (cycles <= 0) return null;
  const assets = cfg.product.map(([id, num]) => asset(id, Number(num) * cycles));
  return { assets, cycles };
}

function waterBuildings() {
  settleBuildings();
  return state.buildings.map(buildingBody);
}

// ---- water: floaters -----------------------------------------------------
const PICKABLE = (TABLES.GarbageProductionCfg || []).filter((r) => r.type === '拾取');
const MAX_FLOATERS = 16;
const FLOATER_INTERVAL = 10;
// Wood and plastic are the two bottleneck materials (every early building
// costs them), so they appear more often and each node yields a full stack
// (the 4-6 per node from the first pass was still too slow to build with).
const FLOATER_WEIGHT = { '木材': 3, '塑料': 3 };
const FLOATER_AMOUNT = { '木材': 10, '塑料': 10 };

function floaterItemId(floaterId) {
  const cfg = GarbageById.get(floaterId);
  if (cfg && cfg.production && cfg.production.length >= 2) return cfg.production[0];
  return null;
}

function pickFloaterTemplate() {
  let total = 0;
  for (const r of PICKABLE) total += FLOATER_WEIGHT[r.production[0]] || 1;
  let roll = Math.random() * total;
  for (const r of PICKABLE) {
    roll -= FLOATER_WEIGHT[r.production[0]] || 1;
    if (roll <= 0) return r;
  }
  return PICKABLE[PICKABLE.length - 1];
}

function floaterAmount(itemId) {
  const base = FLOATER_AMOUNT[itemId] || 2;
  return base + Math.floor(Math.random() * 6);
}

function refillFloaters() {
  if (!PICKABLE.length) return;
  const t = nowSec();
  if (!state.nextFloaterAt) state.nextFloaterAt = t;
  let changed = false;
  // Nodes spawned before the yield tuning carried only 1 unit; lift them to
  // the current per-node amount so an existing sea is not starved.
  for (const f of state.floaters) {
    const item = floaterItemId(f.floaterId);
    const base = FLOATER_AMOUNT[item] || 2;
    if (f.num < base) { f.num = base; changed = true; }
  }
  while (t >= state.nextFloaterAt && state.floaters.length < MAX_FLOATERS) {
    const pick = pickFloaterTemplate();
    state.floaterSeq += 1;
    if (!state.floaters.find((f) => f.floaterId === pick.id)) {
      state.floaters.push({ floaterId: pick.id, num: floaterAmount(pick.production[0]) });
      changed = true;
    }
    state.nextFloaterAt += FLOATER_INTERVAL;
  }
  if (t >= state.nextFloaterAt) state.nextFloaterAt = t + FLOATER_INTERVAL;
  if (changed) save();
  return changed;
}

function waterFloaters() {
  refillFloaters();
  return state.floaters.map((f) => ({ floaterId: f.floaterId, num: f.num }));
}

function pickFloaters(ids) {
  const changed = newChangeSet();
  const got = {};
  const denied = [];
  for (const id of ids || []) {
    const idx = state.floaters.findIndex((f) => f.floaterId === id);
    if (idx < 0) { denied.push(id); continue; }
    const item = floaterItemId(id);
    if (!item) { denied.push(id); continue; }
    const f = state.floaters[idx];
    state.floaters.splice(idx, 1);
    got[item] = (got[item] || 0) + f.num;
    state.stats.pickups += f.num;
  }
  const assets = [];
  for (const [id, n] of Object.entries(got)) {
    grantAsset(id, n, changed);
    assets.push(asset(id, n));
  }
  const taskChanged = bumpTask('pickup', Object.keys(got)[0], 1);
  save();
  return { assets, denied, changed, taskChanged };
}

// ---- worker orders (居民需求) ---------------------------------------------
// The village workers ask for crafted items and pay EXP/GOLD. The client
// reads OnWaterResponse.workerOrder / orderOfTheDay and never falls back when
// the list is empty, so without generated orders the "累计居民需求" main
// task can never advance.
const WorkerOrderRows = TABLES.WorkerOrderCfg || [];
const WorkerOrderItemById = new Map(WorkerOrderRows.map((r) => [r.itemId, r]));
const ProduceByItem = new Map();
for (const row of TABLES.BuildingProduceCfg || []) ProduceByItem.set(row.itemId, row);
const WorkerBaseIds = (TABLES.WorkerBaseCfg || []).map((r) => Number(r.id)).filter((n) => n > 0);
const WorkerTextIds = (TABLES.WorkerOrderTextCfg || []).map((r) => Number(r.textId)).filter((n) => n > 0);
const WorkerSpecById = new Map((TABLES.WorkerSpecOrderCfg || []).map((r) => [Number(r.times), r]));
const OrderDailyRows = (TABLES.OrderDailyRewardCfg || [])
  .filter((r) => Number(r.season) === 1)
  .map((r) => ({ reqNum: Number(r.reqNum), reward: r.reward || [] }))
  .sort((a, b) => a.reqNum - b.reqNum);
const WORKER_ORDER_MAX = 3;
// Bumped when the order generator changes in a way that makes old saved
// orders obsolete (single-unit requests, repeated avatars). Old lists are
// regenerated once; daily counters are kept.
const WORKER_GENERATION = 3;
// One resident per active order: five fixed villagers per day, each keeps
// their name *and* avatar until the day rolls over. The IconWorker atlas only
// ships worker_001..014 and worker_019, so only those rows can be shown.
const WORKER_ICON_SET = new Set([
  'worker_001', 'worker_002', 'worker_003', 'worker_004', 'worker_005',
  'worker_006', 'worker_007', 'worker_008', 'worker_009', 'worker_010',
  'worker_011', 'worker_012', 'worker_013', 'worker_014', 'worker_019',
]);
const WorkerRosterPool = (TABLES.WorkerBaseCfg || [])
  .map((r) => ({ id: Number(r.id), name: String(r.showName || ''), icon: String(r.icon || '') }))
  .filter((r) => r.id > 0 && r.name && WORKER_ICON_SET.has(r.icon));
const WORKER_ROSTER_SIZE = 3;
const WorkerBaseById = new Map((TABLES.WorkerBaseCfg || []).map((r) => [Number(r.id), r]));

function dayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

// Deterministic per-day shuffle so the roster survives restarts without
// having to be saved (it is saved anyway, for in-flight orders).
function seedFromString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rosterForDay(day) {
  const rnd = mulberry32(seedFromString('worker-roster-' + day));
  const pool = WorkerRosterPool.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  const ids = [];
  const icons = new Set();
  const names = new Set();
  const bodies = new Set();
  for (const row of pool) {
    // The client only ships buildingOther/worker/Worker1..3, picked by
    // workerId % 3, so the roster must also use three different bodies.
    const body = row.id % 3;
    if (icons.has(row.icon) || names.has(row.name) || bodies.has(body)) continue;
    ids.push(row.id);
    icons.add(row.icon);
    names.add(row.name);
    bodies.add(body);
    if (ids.length >= WORKER_ROSTER_SIZE) break;
  }
  if (ids.length < WORKER_ROSTER_SIZE) {
    for (const id of WorkerBaseIds) {
      if (ids.includes(id)) continue;
      ids.push(id);
      if (ids.length >= WORKER_ROSTER_SIZE) break;
    }
  }
  return ids;
}
function freeRosterWorker(w) {
  const used = new Set((w.orders || []).map((o) => Number(o.workerId)));
  const id = (w.roster || []).find((x) => !used.has(x));
  return id || (w.roster && w.roster[0]) || WorkerBaseIds[0] || 1;
}
// Order index doubles as the world slot: the client places the citizen at
// grid c[(index-1) % 4], so keeping indices 1..3 stable keeps the three
// residents on three different tiles (a 4th or 5th order would overlap).
function freeOrderSlot(w) {
  const used = new Set((w.orders || []).map((o) => Number(o.index)));
  for (let i = 1; i <= WORKER_ORDER_MAX; i++) if (!used.has(i)) return i;
  return WORKER_ORDER_MAX;
}

// Prefer items the player can actually craft right now: the factory for the
// item's buildType must be standing and the produce row unlocked for the level.
// Otherwise early orders would be impossible to fill (and at level < 12 the
// client hides the deny button). Items whose production takes far longer than
// the player's progress are also held back - asking a level-3 player for five
// barrels of fish oil (50 fish + 30 glass each) is not "hard", it is filler.
function workerItemPool() {
  const level = state.player.level || 1;
  const maxProduceTime = 120 * level;
  const pool = [];
  for (const row of WorkerOrderRows) {
    const p = ProduceByItem.get(row.itemId);
    if (!p || Number(p.unlockLevel || 0) > level) continue;
    if (Number(p.produceTime || 0) > maxProduceTime) continue;
    const has = state.buildings.some((b) => {
      if (!(b.level > 0)) return false;
      const unlock = BuildingUnlockCfg.get(b.buildingId);
      return unlock && unlock.buildingType === p.buildType;
    });
    if (has) pool.push(row);
  }
  if (!pool.length) pool.push(...WorkerOrderRows.filter((r) => r.itemId === '生鱼片'));
  if (!pool.length) pool.push(...WorkerOrderRows.slice(0, 4));
  return pool;
}

// How many different items a single resident asks for. Early orders ask for a
// single item; from level 12 on they combine two, and high-level residents
// want three different products at once.
function workerRequirementKinds(pool) {
  const level = state.player.level || 1;
  const distinct = new Set(pool.map((r) => r.itemId)).size;
  if (distinct <= 1) return 1;
  if (level < 6) return 1;
  if (level < 12) return Math.min(distinct, 1 + (Math.random() < 0.5 ? 1 : 0));
  if (level < 20) return Math.min(distinct, 2);
  return Math.min(distinct, 3);
}

// Slow, material-hungry products are requested in smaller amounts; the quick
// first-tier products can be asked for in batches. This keeps "harder" from
// turning into "impossible".
function workerBaseQuantity(itemId, level) {
  const p = ProduceByItem.get(itemId);
  const t = p ? Number(p.produceTime || 0) : 0;
  if (t <= 120) return 3 + Math.floor(level / 8);
  return 2 + Math.floor(level / 12);
}

// Two active residents should not show the same request text (the panel just
// looks duplicated otherwise). Prefer an unused text from the active list.
function pickWorkerTextId(w, special) {
  const used = new Set(((w && w.orders) || []).map((o) => Number(o.textId)));
  const pool = special ? [1, 2, 3] : WorkerTextIds;
  const free = pool.filter((x) => !used.has(Number(x)));
  const src = free.length ? free : pool;
  return Number(src[Math.floor(Math.random() * src.length)]) || 1;
}

function newWorkerOrder(w, workerId, index) {
  const pool = workerItemPool();
  const special = Math.random() < 0.12;
  const level = state.player.level || 1;
  const textId = pickWorkerTextId(w, special);
  const kinds = special ? 1 : workerRequirementKinds(pool);
  // Shuffle a copy of the pool and take `kinds` distinct items from it.
  const rows = pool.slice();
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = rows[i]; rows[i] = rows[j]; rows[j] = t;
  }
  const requirements = [];
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.itemId)) continue;
    seen.add(row.itemId);
    // Special orders double up, and a little randomness keeps repeats apart.
    const num = workerBaseQuantity(row.itemId, level) * (special ? 2 : 1)
      + Math.floor(Math.random() * 3);
    requirements.push({ type: ITEM, id: row.itemId, num });
    if (requirements.length >= kinds) break;
  }
  if (!requirements.length) requirements.push({ type: ITEM, id: '生鱼片', num: workerBaseQuantity('生鱼片', level) });
  const roster = (w && Array.isArray(w.roster) && w.roster.length) ? w.roster : WorkerBaseIds;
  const wid = roster.includes(Number(workerId)) ? Number(workerId) : freeRosterWorker(w || { orders: [] });
  return {
    index: Number(index) > 0 ? Number(index) : freeOrderSlot(w),
    workerId: wid || WorkerBaseIds[0] || 1,
    textId,
    isSpecial: special,
    requirements,
  };
}

function ensureWorkerState() {
  if (!state.worker) state.worker = { orders: [], nextIndex: 1, day: '', orderNum: 0, rewardedNum: 0 };
  const w = state.worker;
  const day = dayKey();
  if (w.day !== day) {
    w.day = day;
    w.orderNum = 0;
    w.rewardedNum = 0;
    w.orders = [];
    // The three villagers are permanent: the roster is rolled once and kept
    // across days, so names/avatars do not change under the same resident.
  }
  if (!Array.isArray(w.orders)) w.orders = [];
  if (!Array.isArray(w.roster) || w.roster.length < WORKER_ROSTER_SIZE) w.roster = rosterForDay(w.day || day);
  else if (w.roster.length > WORKER_ROSTER_SIZE) w.roster = w.roster.slice(0, WORKER_ROSTER_SIZE);
  // Older rosters could hold two ids with the same workerId%3: the client shows
  // the island model Worker1..3 by that remainder and the portrait follows it,
  // so duplicates look like the same villager standing twice. Reroll once.
  let rosterOk = w.roster.length === WORKER_ROSTER_SIZE;
  if (rosterOk) {
    const bodies = new Set();
    const names = new Set();
    for (const id of w.roster) {
      const cfg = WorkerBaseById.get(Number(id));
      const body = Number(id) % 3;
      if (!cfg || !cfg.showName || bodies.has(body) || names.has(cfg.showName)) { rosterOk = false; break; }
      bodies.add(body);
      names.add(cfg.showName);
    }
  }
  if (!rosterOk) w.roster = rosterForDay(w.day || day);
  if (w.generation !== WORKER_GENERATION) {
    w.generation = WORKER_GENERATION;
    w.orders = [];
  }
  if (!Number.isFinite(w.nextIndex) || w.nextIndex < 1) w.nextIndex = 1;
  // Drop entries whose item no longer exists in WorkerOrderCfg: the panel
  // looks the reward up by itemId without a guard.
  w.orders = w.orders.filter((o) => o && o.requirements && o.requirements[0]
    && WorkerOrderItemById.has(o.requirements[0].id));
  // Old saves (and orders generated before the roster existed) can carry any
  // of the 50 worker ids, including ones whose avatar is not in the atlas or
  // duplicates of another resident. Snap each order onto the day's roster,
  // one distinct resident per order.
  const used = new Set();
  for (const o of w.orders) {
    let wid = Number(o.workerId);
    if (!w.roster.includes(wid) || used.has(wid)) {
      wid = w.roster.find((id) => !used.has(id)) || w.roster[0];
      o.workerId = wid;
    }
    used.add(Number(o.workerId));
  }
  // The order index is also the citizen's world slot (client: grid
  // c[(index-1)%4]); older saves can carry arbitrary/large indices, which
  // makes two residents stand on the same tile. Renumber them to 1..3.
  const slots = new Set();
  for (const o of w.orders) {
    let s = Number(o.index);
    if (!(s >= 1 && s <= WORKER_ORDER_MAX) || slots.has(s)) {
      s = 1;
      while (slots.has(s)) s += 1;
      o.index = s;
    }
    slots.add(Number(o.index));
  }
  while (w.orders.length < WORKER_ORDER_MAX) {
    w.orders.push(newWorkerOrder(w, freeRosterWorker(w), freeOrderSlot(w)));
  }
  return w;
}

// OnWaterResponse.adv feeds WaterModel.advEffectData, which ad buttons read
// (RecruitView._updateAdBtn does advEffectData(id).gotTimes without a guard).
// Every DispAdvEffect field is `required` in the proto, so all three must be
// present for every AdvEffectCfg row.
function advEffectBody() {
  const got = (state.adv && state.adv.gotTimes) || {};
  return (TABLES.AdvEffectCfg || []).map((r) => ({
    id: Number(r.id),
    gotTimes: Number(got[r.id]) || 0,
    reward: false,
  }));
}

function workerOrderBody() {
  return ensureWorkerState().orders.map((o) => ({
    index: o.index,
    requirements: (o.requirements || []).map((r) => ({
      type: r.type == null ? assetTypeOf(r.id) : r.type,
      id: String(r.id),
      num: Number(r.num) || 1,
    })),
    workerId: o.workerId,
    textId: o.textId,
    isSpecial: !!o.isSpecial,
    refreshTime: o.refreshTime || 0,
  }));
}

function orderOfTheDayBody() {
  const w = ensureWorkerState();
  return { orderNum: w.orderNum || 0, rewardedNum: w.rewardedNum || 0 };
}

function workerOrderReward(o) {
  const out = [];
  if (o.isSpecial) {
    const cfg = WorkerSpecById.get(Number(o.textId));
    for (const e of (cfg && cfg.reward) || []) out.push([e[0], Number(e[1])]);
  } else {
    for (const req of o.requirements || []) {
      const cfg = WorkerOrderItemById.get(req.id);
      for (const e of (cfg && cfg.reward) || []) out.push([e[0], Number(e[1]) * (Number(req.num) || 1)]);
    }
  }
  return out;
}

function finishWorkerOrder(index) {
  const w = ensureWorkerState();
  const pos = w.orders.findIndex((o) => o.index === Number(index));
  const changed = newChangeSet();
  if (pos < 0) return { changed, assets: [], ok: false };
  const o = w.orders[pos];
  for (const req of o.requirements || []) {
    if (countOf(req.id) < Number(req.num)) return { changed, assets: [], ok: false };
  }
  for (const req of o.requirements || []) grantAsset(req.id, -Number(req.num), changed);
  const assets = [];
  for (const [id, num] of workerOrderReward(o)) {
    grantAsset(id, num, changed);
    assets.push(asset(id, num));
  }
  const residentId = o.workerId;
  const slot = o.index;
  w.orders.splice(pos, 1);
  w.orders.push(newWorkerOrder(w, residentId, slot));
  w.orderNum = (w.orderNum || 0) + 1;
  if (!state.stats) state.stats = {};
  state.stats.workerOrders = (state.stats.workerOrders || 0) + 1;
  const taskChanged = bumpTask('workerOrder', null, 1);
  save();
  return { changed, assets, ok: true, taskChanged };
}

function denyWorkerOrder(index) {
  const w = ensureWorkerState();
  const pos = w.orders.findIndex((o) => o.index === Number(index));
  if (pos < 0) return false;
  const residentId = w.orders[pos].workerId;
  const slot = w.orders[pos].index;
  w.orders.splice(pos, 1);
  w.orders.push(newWorkerOrder(w, residentId, slot));
  save();
  return true;
}

function speedUpWorkerOrder(index) {
  const w = ensureWorkerState();
  const o = w.orders.find((x) => x.index === Number(index));
  if (!o || !(o.refreshTime > 0)) return false;
  o.refreshTime = 0;
  save();
  return true;
}

function claimOrderDailyReward() {
  const w = ensureWorkerState();
  const changed = newChangeSet();
  const assets = [];
  const next = OrderDailyRows.find((r) => r.reqNum > (w.rewardedNum || 0));
  if (!next || (w.orderNum || 0) < next.reqNum) return { changed, assets, ok: false };
  for (const e of next.reward) {
    grantAsset(e[0], Number(e[1]), changed);
    assets.push(asset(e[0], Number(e[1])));
  }
  w.rewardedNum = next.reqNum;
  save();
  return { changed, assets, ok: true };
}

// ---- minigames: fishing / diving / salvage -------------------------------
const FishLevelCfg = TABLES.FishLevelCfg || [];
const SalvageLevelCfg = TABLES.SalvageLevelCfg || [];
const FishStageCfg = TABLES.FishStageCfg || [];
const FishBaseCfg = TABLES.FishBaseCfg || [];
const FISH_ITEM = '鱼';
function miniRow(kind, level) {
  const list = kind === 'salvage' ? SalvageLevelCfg : FishLevelCfg;
  return list.find((r) => r.level === level) || null;
}

function miniLevelInfo(kind, level) {
  const row = miniRow(kind, level);
  return { level, enhance: row ? row.enhance : 10, criticalRate: row ? row.enhanceCrit : 0.01 };
}

function miniLevelUp(kind) {
  const st = state[kind];
  if (!st) return { ok: false, changed: newChangeSet() };
  const row = miniRow(kind, st.level);
  if (!row) return { ok: false, changed: newChangeSet() };
  const changed = newChangeSet();
  if (row.cost && !spendList([row.cost])) return { ok: false, changed };
  if (row.cost) changed.resources.add(row.cost[0]);
  st.level += 1;
  save();
  return { ok: true, changed, info: miniLevelInfo(kind, st.level) };
}

// One cast of the rod. The client needs reward.asset[0].num to be non-zero:
// it reads that number unconditionally for the floating "+N" text.
// A cast never yields fewer than 5 fish; the amount creeps up with the
// fishing level and a critical catch applies the level's multiplier.
function catchFish() {
  const info = miniLevelInfo('fishing', state.fishing.level);
  const row = miniRow('fishing', state.fishing.level) || { bigFishRate: 0.01, enhanceRate: 3, enhanceCrit: 0.01 };
  const changed = newChangeSet();
  const base = 5 + Math.floor((state.fishing.level - 1) / 2) + Math.floor(Math.random() * 3);
  const critical = Math.random() < (info.criticalRate || 0);
  const mult = critical ? (row.enhanceRate || 3) : 1;
  grantAsset(FISH_ITEM, base * mult, changed);
  state.fishing.score += base * mult;
  let fishId = 0;
  if (Math.random() < (row.bigFishRate || 0)) {
    fishId = 1 + Math.floor(Math.random() * FishBaseCfg.length);
    state.fishing.caught[fishId] = (state.fishing.caught[fishId] || 0) + 1;
  }
  save();
  return {
    body: { reward: { asset: [asset(FISH_ITEM, base)] }, critical, fishId },
    changed,
  };
}

// Encyclopedia score: every distinct fish contributes its configured score.
function fishScore() {
  let total = 0;
  for (const id of Object.keys(state.fishing.caught)) {
    const cfg = FishBaseCfg.find((f) => f.fishId === Number(id));
    if (cfg) total += cfg.score || 0;
  }
  return total;
}

function fishEncyclopedia() {
  state.fishing.score = Math.max(state.fishing.score, fishScore());
  return { fishList: [], score: state.fishing.score, gotStageId: state.fishing.gotStageId };
}

function drawFishReward() {
  const next = FishStageCfg.find((r) => r.stage === state.fishing.gotStageId + 1);
  const changed = newChangeSet();
  if (!next || state.fishing.score < next.star) return { body: { rewardId: state.fishing.gotStageId, reward: { asset: [] } }, changed };
  const assets = [];
  for (const e of next.reward || []) {
    grantAsset(e[0], Number(e[1]), changed);
    assets.push(asset(e[0], Number(e[1])));
  }
  state.fishing.gotStageId = next.stage;
  save();
  return { body: { rewardId: next.stage, reward: { asset: assets } }, changed };
}


// ---- newbie guide --------------------------------------------------------
// The client asks for (stage, step) on every login and resumes from it, so
// persisting what it reports is what keeps the intro story from replaying.
function guideBody() {
  return {
    guide: { stage: state.guide.stage, step: state.guide.step },
    triggerGuideId: state.guide.triggers.slice(),
  };
}

function updateGuide(stage, step) {
  state.guide.stage = Number(stage) || 0;
  state.guide.step = Number(step) || 0;
  save();
}

function triggerGuide(id) {
  const n = Number(id) || 0;
  if (n && state.guide.triggers.indexOf(n) < 0) {
    state.guide.triggers.push(n);
    save();
  }
}

// ---- daily tasks ---------------------------------------------------------
const DailyTaskCfg = TABLES.DailyTaskCfg || [];
const DailyActivityRewardCfg = TABLES.DailyActivityRewardCfg || [];

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function ensureDaily() {
  if (!state.daily || state.daily.date !== todayStr()) {
    state.daily = { date: todayStr(), tasks: {}, activity: 0, claimedTasks: [], claimedActivity: [] };
    save();
  }
  return state.daily;
}

function dailyTarget(cfg) {
  const p = cfg.descParams && cfg.descParams[0];
  const n = parseInt(p, 10);
  return n > 0 ? n : 1;
}

function dailyTaskList() {
  const d = ensureDaily();
  return DailyTaskCfg.map((cfg) => ({
    id: cfg.taskId,
    progress: Math.min(d.tasks[cfg.taskId] || 0, dailyTarget(cfg)),
    targetProgress: dailyTarget(cfg),
    rewardClaimed: d.claimedTasks.indexOf(cfg.taskId) >= 0,
  }));
}

function dailyEvent(type, n) {
  const d = ensureDaily();
  let hit = false;
  for (const cfg of DailyTaskCfg) {
    if (cfg.type !== type) continue;
    const cur = d.tasks[cfg.taskId] || 0;
    const next = Math.min(dailyTarget(cfg), cur + (n || 1));
    if (next !== cur) { d.tasks[cfg.taskId] = next; hit = true; }
  }
  if (hit) save();
  return hit;
}

function drawDailyTask(id) {
  const d = ensureDaily();
  const cfg = DailyTaskCfg.find((c) => c.taskId === Number(id));
  if (!cfg) return { ok: false, changed: newChangeSet(), activity: d.activity };
  if (d.claimedTasks.indexOf(cfg.taskId) >= 0) return { ok: false, changed: newChangeSet(), activity: d.activity };
  if ((d.tasks[cfg.taskId] || 0) < dailyTarget(cfg)) return { ok: false, changed: newChangeSet(), activity: d.activity };
  d.claimedTasks.push(cfg.taskId);
  d.activity += cfg.point || 0;
  const w = ensureWeekly();
  w.activity += cfg.point || 0;
  const changed = newChangeSet();
  // grant through grantAsset so the EXP resource and player level both move
  if (cfg.exp) grantAsset('EXP', cfg.exp, changed);
  save();
  return { ok: true, changed, activity: d.activity, task: { id: cfg.taskId, progress: d.tasks[cfg.taskId] || 0, targetProgress: dailyTarget(cfg), rewardClaimed: true } };
}

function dailyBody() {
  const d = ensureDaily();
  const w = ensureWeekly();
  return {
    dailyTask: dailyTaskList(),
    dailyActivity: d.activity,
    weeklyActivity: w.activity,
    dailyRewardClaimed: d.claimedActivity.slice(),
    weeklyRewardClaimed: w.claimed.slice(),
    // Without a future reset time the client re-requests this every second.
    dailyResetTime: nowSec() + 86400,
    weeklyResetTime: nowSec() + 7 * 86400,
  };
}

function ensureWeekly() {
  if (!state.weekly) state.weekly = { activity: 0, claimed: [] };
  return state.weekly;
}

// Daily / weekly activity milestone rewards (claim by index).
function activityMilestones(kind) {
  const table = kind === 'weekly' ? 'WeeklyActivityRewardCfg' : 'DailyActivityRewardCfg';
  const rows = (TABLES[table] || []).filter((r) => Number(r.season || 1) === 1);
  return rows;
}

function drawActivityReward(kind, index) {
  const weekly = kind === 'weekly';
  const w = ensureWeekly();
  const d = ensureDaily();
  const claimed = weekly ? w.claimed : d.claimedActivity;
  const points = weekly ? w.activity : d.activity;
  const cfg = activityMilestones(kind).find((r) => Number(r.id) === Number(index));
  const changed = newChangeSet();
  if (!cfg) return { ok: false, changed, assets: [], claimed };
  if (claimed.indexOf(Number(cfg.id)) >= 0) return { ok: false, changed, assets: [], claimed };
  if (points < (cfg.activity || 0)) return { ok: false, changed, assets: [], claimed };
  const assets = grantList(cfg.reward, changed);
  claimed.push(Number(cfg.id));
  save();
  return { ok: true, changed, assets, claimed };
}

// ---- week orders ---------------------------------------------------------
// Weekly "trade orders": submit a few materials, get one random reward from
// the period's pool. Kept intentionally simple - the client renders the order
// list from `order` and the claimed ids from `gotRwdId`.
function weekOrderState() {
  if (!state.weekOrder) {
    state.weekOrder = { gotRwdId: [], order: pickWeekOrderItems(), isGotFinal: false };
  }
  return state.weekOrder;
}

function pickWeekOrderItems() {
  const items = ['小麦', '玉米', '土豆', '塑料', '木材'];
  return items.slice(0, 3).map((id) => asset(id, 10));
}

function weekOrderBody() {
  const w = weekOrderState();
  const d = ensureDaily();
  return {
    gotRwdId: w.gotRwdId.slice(),
    order: w.order.slice(),
    isGotFinal: !!w.isGotFinal,
    dailyActivity: d.activity,
    weeklyActivity: ensureWeekly().activity,
  };
}

function finishWeekOrder() {
  const w = weekOrderState();
  const changed = newChangeSet();
  const rows = (TABLES.WeekOrderRwdCfg || []).filter((r) => Number(r.periodId) === 1001);
  const row = rows.length ? rows[Math.floor(Math.random() * rows.length)] : null;
  let assets = [];
  if (row) {
    assets = grantList([row.reward], changed);
    if (w.gotRwdId.indexOf(Number(row.rwdId)) < 0) w.gotRwdId.push(Number(row.rwdId));
  }
  w.order = pickWeekOrderItems();
  save();
  return { randomRwdId: row ? Number(row.rwdId) : 0, newOrder: w.order, assets, changed };
}

function finishWeekOrderFinal() {
  const w = weekOrderState();
  const changed = newChangeSet();
  const d = ensureDaily();
  const assets = grantList([['GOLD', 2000], ['EXP', 200]], changed);
  w.isGotFinal = true;
  d.activity += 20;
  save();
  return { assets, changed };
}

// ---- afk (idle) rewards --------------------------------------------------
const AFK_MAX_MINUTES = 720; // 12h cap
const AFK_GOLD_PER_MIN = 10;
const AFK_EXP_PER_MIN = 2;

function afkBody() {
  const t = nowSec();
  const start = state.afk.start || (t - 60);
  return {
    afkInfo: {
      level: state.afk.level || 0,
      afkStartTime: start,
      afkFinishTime: t,
      rewardedLevel: state.afk.rewardedLevel || 0,
    },
    clickGoldInfo: {
      freeTimes: 5,
      paidTimes: 0,
      minGold: 50,
      resetTime: t + 86400,
      maxPaidTimes: 10,
    },
  };
}

function drawAfk() {
  const t = nowSec();
  const start = state.afk.start || (t - 60);
  const minutes = Math.max(0, Math.min(AFK_MAX_MINUTES, Math.floor((t - start) / 60)));
  const changed = newChangeSet();
  const assets = [];
  if (minutes > 0) {
    const gold = minutes * AFK_GOLD_PER_MIN;
    const exp = minutes * AFK_EXP_PER_MIN;
    // Hero EXP is otherwise only available from the starter mail; AFK is the
    // repeatable source the hero level-up panel expects.
    const heroExp = minutes * 3;
    grantAsset('GOLD', gold, changed);
    grantAsset('EXP', exp, changed);
    grantAsset('英雄经验', heroExp, changed);
    assets.push(asset('GOLD', gold), asset('EXP', exp), asset('英雄经验', heroExp));
  }
  state.afk.start = t;
  save();
  return {
    body: { reward: { assetPackage: { asset: assets } }, afkStartTime: t, afkFinishTime: t },
    changed,
  };
}

function upgradeAfkLevel(level) {
  const t = nowSec();
  const lv = Math.max(0, Number(level) || 0);
  state.afk.level = Math.max(state.afk.level || 0, lv);
  if (!state.afk.start) state.afk.start = t;
  save();
  return { level: state.afk.level, afkStartTime: state.afk.start, afkFinishTime: t };
}

function drawAfkLevelReward(level) {
  const t = nowSec();
  const lv = Math.max(1, Number(level) || 1);
  const changed = newChangeSet();
  const gold = 100 * lv;
  grantAsset('GOLD', gold, changed);
  state.afk.rewardedLevel = Math.max(state.afk.rewardedLevel || 0, lv - 1);
  save();
  return { rewardedLevel: state.afk.rewardedLevel, reward: { asset: [asset('GOLD', gold)] }, changed };
}

function clickGold(times, free) {
  const stateOk = state.afk || {};
  const n = Math.max(1, Math.min(10, Number(times) || 1));
  const changed = newChangeSet();
  const result = [];
  for (let i = 0; i < n; i++) {
    const gold = 50 + Math.floor(Math.random() * 100);
    result.push({ gold, ratio: 1 });
    grantAsset('GOLD', gold, changed);
  }
  stateOk.clickFreeTimes = Math.max(0, (stateOk.clickFreeTimes === undefined ? 5 : stateOk.clickFreeTimes) - (free ? n : 0));
  save();
  return { result, changed };
}

// ---- mail ----------------------------------------------------------------
function seedMail() {
  if (state.mailSeeded) return false;
  state.mailSeeded = true;
  state.emails = state.emails || [];
  state.emails.push({
    emailId: 1,
    subject: '欢迎来到水世界',
    emailType: 1,
    status: 2, // ES_NEW
    sender: '系统',
    sendTime: nowSec(),
    content: '基地重建需要大量物资，这些是给你的应急补给。祝你好运！',
    attachment: {
      assets: {
        asset: [
          asset('抽卡券', 10),
          asset('GOLD', 5000),
          asset('建筑蓝图', 10),
          asset('加速器', 20),
          // One blue craft of each equip slot, so the factory can be tried out.
          asset('蓝武器材料', 40),
          asset('蓝防具材料', 40),
          asset('蓝饰品材料', 40),
          asset('1级万能芯片', 5),
        ],
      },
      heroes: [],
      equips: [],
      antiques: [],
    },
    got: false,
  });
  save();
  return true;
}

function mailBox() {
  seedMail();
  const emails = (state.emails || []).map((e) => ({
    emailId: e.emailId,
    subject: e.subject,
    emailType: e.emailType,
    status: e.status,
    sender: e.sender,
    sendTime: e.sendTime,
    content: e.content,
    attachment: e.attachment,
    got: e.got,
  }));
  return { email: emails, total: emails.length };
}

function claimMail(ids, all) {
  seedMail();
  const changed = newChangeSet();
  const assets = [];
  for (const e of state.emails || []) {
    const selected = all ? true : (ids || []).map(Number).indexOf(e.emailId) >= 0;
    if (!selected) continue;
    if (!e.got && e.attachment && e.attachment.assets) {
      for (const a of e.attachment.assets.asset || []) {
        grantAsset(a.id, Number(a.num), changed);
        assets.push(a);
      }
      e.got = true;
    }
    e.status = 1; // ES_READ
  }
  save();
  return { assets, changed };
}

function deleteMail(ids, allRead) {
  const before = (state.emails || []).length;
  if (allRead) state.emails = (state.emails || []).filter((e) => e.status !== 1 || !e.got);
  else state.emails = (state.emails || []).filter((e) => (ids || []).map(Number).indexOf(e.emailId) < 0);
  save();
  return before - state.emails.length;
}

// ---- mainline battle -----------------------------------------------------
// The client replays the fight locally from BattleInitialData, so the server
// only has to supply both teams. Positions use the battle grid's (col,row):
// attackers sit on the left half, defenders on the right half.
const STARTER_HERO = '小布';

function ensureStarterHero() {
  if (Object.keys(state.heroes).length) return false;
  unlockHero(STARTER_HERO);
  save();
  return true;
}

function scaledHero(heroId, mul) {
  const h = displayHero(heroId);
  if (!h) return null;
  if (mul === 1) return h;
  return Object.assign({}, h, {
    attributes: h.attributes.map((a) => ({ attr: a.attr, value: a.value * mul })),
    power: Math.round(h.power * mul),
  });
}

// Enemies are not owned by the player, so build them straight from config.
function enemyHero(heroId, mul) {
  const attrs = heroCombatAttrs(heroId, 1, 1).map((a) => ({ attr: a.attr, value: a.value * mul }));
  return {
    heroId,
    level: 1,
    star: 1,
    power: heroPower(attrs),
    attributes: attrs,
    equips: [],
    heroFates: [],
    skillLevels: [],
    exStar: 0,
    skinId: 0,
  };
}

function teamFromHeroes(heroIds, side, mul, enemy) {
  const members = [];
  heroIds.slice(0, 6).forEach((heroId, i) => {
    const hero = enemy ? enemyHero(heroId, mul) : scaledHero(heroId, mul);
    if (!hero) return;
    // Grid positions seen in the game's own ability preview: player side sits
    // around column 1-3, enemies around column 11-13, rows 3 (front) and 2.
    members.push({
      pos: { x: (side === 'left' ? 1 : 11) + (i % 3), y: 3 - Math.floor(i / 3) },
      hero,
      boss: false,
      hp: 0,
      buff: [],
    });
  });
  return { power: members.reduce((s, m) => s + (m.hero.power || 0), 0), presetId: 0, members };
}

// Generic battle payload for modes outside the mainline. BattleType values
// come from the game's own enum: 1 mainline, 2 arena, 5 world boss,
// 9 hero raid, 11 trial raid, 12 pirate, 14 res field, 16 radar.
function buildBattle(battleType, stage, enemyMul, enemyName) {
  ensureStarterHero();
  let ids = state.formation.map((f) => f.heroId).filter((id) => state.heroes[id]);
  if (!ids.length) ids = Object.keys(state.heroes).slice(0, 6);
  const leftTeam = teamFromHeroes(ids, 'left', 1);
  const pool = HERO_LIST.map((h) => h.id);
  const enemyIds = [];
  for (let i = 0; i < 3 && pool.length; i++) enemyIds.push(pool[Math.floor(Math.random() * pool.length)]);
  const rightTeam = teamFromHeroes(enemyIds, 'right', enemyMul || 0.35, true);
  return {
    randomSeed: Math.floor(Math.random() * 1e6),
    battleType,
    limitSeconds: 90,
    mainlineStage: stage || state.player.mainlineStage,
    skill: { attackDamage: 1, attackFreq: 0, attackItemId: '', incAttackFrequency: 0 },
    leftPlayer: { nickname: state.player.name, avatar: { image: 0, frame: 0 } },
    rightPlayer: { nickname: enemyName || '', avatar: { image: 0, frame: 0 } },
    leftTeam,
    rightTeams: [rightTeam],
  };
}

function challengeStage(stage) {
  ensureStarterHero();
  const level = state.player.level;
  let ids = state.formation.map((f) => f.heroId).filter((id) => state.heroes[id]);
  if (!ids.length) ids = Object.keys(state.heroes).slice(0, 6);
  // The player's heroes are shown at their real level; enemies get a scaled
  // team so the replay ends in a win without needing a real matchmaker.
  const leftTeam = teamFromHeroes(ids, 'left', 1);
  const enemyIds = [];
  const pool = HERO_LIST.map((h) => h.id);
  for (let i = 0; i < 3 && pool.length; i++) {
    enemyIds.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  const rightTeam = teamFromHeroes(enemyIds, 'right', 0.35, true);
  const initialData = {
    randomSeed: Math.floor(Math.random() * 1e6),
    battleType: 1, // BT_MAINLINE
    limitSeconds: 90,
    mainlineStage: stage,
    skill: { attackDamage: 1, attackFreq: 0, attackItemId: '', incAttackFrequency: 0 },
    leftPlayer: { nickname: state.player.name, avatar: { image: 0, frame: 0 } },
    rightPlayer: { nickname: '', avatar: { image: 0, frame: 0 } },
    leftTeam,
    rightTeams: [rightTeam],
  };
  const win = true;
  const changed = newChangeSet();
  let rewardAssets = [];
  if (win && stage >= state.player.mainlineStage) {
    state.player.mainlineStage = stage + 1;
    // The client renders whatever reward package comes back, so pay out a
    // reward that grows with the stage (StageCfg itself carries none).
    rewardAssets = [
      asset('GOLD', 50 + stage * 10),
      asset('EXP', 10 + stage * 2),
      asset('英雄经验', 20 + stage * 5),
    ];
    if (stage % 5 === 0) rewardAssets.push(asset('抽卡券', 1));
    grantList(rewardAssets.map((a) => [a.id, a.num]), changed);
    save();
  }
  if (win) {
    state.task.counters = state.task.counters || {};
    bumpTask('stage', stage, 1);
  }
  return {
    body: {
      initialData,
      stats: { isLeftWin: win },
      reward: { assetPackage: { asset: rewardAssets } },
    },
    changed,
  };
}

// ---- heroes --------------------------------------------------------------
const HERO_LIST = (TABLES.HeroCfg || []).filter((r) => r.type === '英雄');
const HeroCfg = indexBy('HeroCfg', 'id');
const HeroAttrCfg = indexBy('HeroAttributeCfg', 'id');

// BattleAttr enum values used by DisplayHero.attributes.
const ATTR = {
  HP: 1, AD: 2, AP: 3, ATK_SPEED: 4, ATK_RANGE: 6, MOVE_SPEED: 7,
  MANA: 8, MANA_INIT: 9, ARMOR: 12, MR: 14, CRIT_DMG: 18, HIT: 19,
};

const STAR_MUL = 1.15;

function heroCombatAttrs(heroId, level, star) {
  const base = HeroAttrCfg.get(heroId);
  if (!base) return [];
  const lv = Math.max(0, level - 1);
  const mul = Math.pow(STAR_MUL, Math.max(0, star - 1));
  const hp = (base.hp + (base.hpGrowth || 0) * lv) * mul;
  const ad = (base.ad + (base.adGrowth || 0) * lv) * mul;
  const ap = (base.ap + (base.apGrowth || 0) * lv) * mul;
  return [
    { attr: ATTR.HP, value: hp },
    { attr: ATTR.AD, value: ad },
    { attr: ATTR.AP, value: ap },
    { attr: ATTR.ATK_SPEED, value: base.atkSpeed || 1 },
    { attr: ATTR.ATK_RANGE, value: base.atkRange || 1 },
    { attr: ATTR.MOVE_SPEED, value: base.moveSpeed || 200 },
    { attr: ATTR.MANA, value: base.maxMp || 0 },
    { attr: ATTR.MANA_INIT, value: base.mp || 0 },
    { attr: ATTR.ARMOR, value: base.ar || 0 },
    { attr: ATTR.MR, value: base.mr || 0 },
    { attr: ATTR.HIT, value: base.hit || 1 },
    { attr: ATTR.CRIT_DMG, value: base.critDmg || 2 },
  ];
}

function heroPower(attrs) {
  let p = 0;
  for (const a of attrs) {
    if (a.attr === ATTR.HP) p += a.value * 0.2;
    else if (a.attr === ATTR.AD || a.attr === ATTR.AP) p += a.value * 2;
  }
  return Math.round(p);
}

function mergeAttrs(base, equipList) {
  const acc = new Map();
  for (const a of base) acc.set(a.attr, a.value);
  for (const eq of equipList) {
    for (const a of eq.attr || []) acc.set(a.attr, (acc.get(a.attr) || 0) + Number(a.value));
  }
  return [...acc].map(([attr, value]) => ({ attr, value: Math.round(value * 100) / 100 }));
}

function displayHero(heroId) {
  const owned = state.heroes[heroId];
  if (!owned) return null;
  const equips = heroEquips(heroId);
  const badges = heroBadges(heroId);
  let attrs = heroCombatAttrs(heroId, owned.level, owned.star);
  if (equips.length || badges.length) {
    const extras = equips.concat(badges.map((b) => ({ attr: [b.attr] })));
    attrs = mergeAttrs(attrs, extras);
  }
  return {
    heroId,
    level: owned.level,
    star: owned.star,
    power: heroPower(attrs),
    attributes: attrs,
    equips,
    badges,
    sups: heroSupplies(heroId),
    chips: heroChips(heroId),
    heroFates: (owned.fates || []).map((f) => ({ fateId: f.fateId, level: f.level })),
    // Per-skill levels (DisplayHero.skillLevels). The client indexes
    // starCfg(star).maxSkillLevel[t] and HeroSkillUpCfg "quality_level"; an
    // empty list made isSkillLevelUp read skillLevels[t] === undefined and
    // HeroDetail crashed on costArr of a null "BLUE_NaN" row.
    skillLevels: heroSkillLevels(owned),
    skillUpgrades: (owned.skillUpgrades || []).slice(),
    exStar: 0,
    skinId: owned.skinId || 0,
    exclusive: owned.exclusive
      ? { level: owned.exclusive.level || 0, star: owned.exclusive.star || 0 }
      : undefined,
  };
}

function allHeroes() {
  return Object.keys(state.heroes).map(displayHero).filter(Boolean);
}

// ---- formation -----------------------------------------------------------
// FormationTypePositionCfg rows are keyed by preset id (1..24); the client
// sorts them and maps the placed heroes onto those slots. presetId must be a
// real preset id: 0 makes FormationTypePositionCfg lookups empty and
// switchPresetFormation crash on n[h].position.
function formationPresetId() {
  const id = Number(state.formationPresetId) || 1;
  return id >= 1 ? id : 1;
}

function formationPresetSlots(presetId) {
  return (TABLES.FormationTypePositionCfg || [])
    .filter((r) => Number(r.id) === Number(presetId))
    .sort((a, b) => Number(a.index) - Number(b.index))
    .map((r) => ({ x: Number(r.position && r.position[0]) || 0, y: Number(r.position && r.position[1]) || 0 }));
}

function normalizeFormationPositions() {
  const preset = formationPresetId();
  const slots = formationPresetSlots(preset);
  if (!slots.length) return;
  const used = new Set();
  const keyOf = (p) => p.x + ',' + p.y;
  const list = [];
  for (const f of state.formation || []) {
    if (!f || !f.heroId || !state.heroes[f.heroId]) continue;
    let slot = f.pos ? slots.find((s) => keyOf(s) === keyOf(f.pos) && !used.has(keyOf(s))) : null;
    if (!slot) slot = slots.find((s) => !used.has(keyOf(s)));
    if (!slot) break;
    used.add(keyOf(slot));
    list.push({ heroId: f.heroId, pos: { x: slot.x, y: slot.y } });
  }
  state.formation = list;
}

function formationBody() {
  return {
    heroPositions: state.formation.map((f) => ({ heroId: f.heroId, pos: { x: f.pos.x, y: f.pos.y } })),
    presetId: formationPresetId(),
    petUid: state.formationPetUid || 0,
  };
}

function activeFormationPresets() {
  if (!Array.isArray(state.formationPresets) || !state.formationPresets.length) state.formationPresets = [1];
  if (!state.formationPresets.includes(1)) state.formationPresets.unshift(1);
  return state.formationPresets.slice();
}

function unlockFormationPreset(id) {
  const preset = Number(id) || 0;
  const cfg = (TABLES.FormationTypeUnlockCfg || []).find((r) => Number(r.id) === preset);
  if (!cfg) return { ok: false, ids: activeFormationPresets() };
  if (activeFormationPresets().includes(preset)) return { ok: true, ids: activeFormationPresets() };
  if (cfg.unlockCost && !spendList([cfg.unlockCost])) return { ok: false, ids: activeFormationPresets() };
  state.formationPresets.push(preset);
  save();
  return { ok: true, ids: activeFormationPresets() };
}

const HERO_WEIGHTS = [50, 30, 15, 4, 1]; // GREEN..RED

function rollHero() {
  if (!HERO_LIST.length) return null;
  const byQuality = new Map();
  for (const h of HERO_LIST) {
    const q = Math.min(4, Math.max(0, h.qualityIndex || 0));
    if (!byQuality.has(q)) byQuality.set(q, []);
    byQuality.get(q).push(h);
  }
  let total = 0;
  for (const [q, list] of byQuality) if (list.length) total += HERO_WEIGHTS[q];
  let roll = Math.random() * total;
  for (const [q, list] of byQuality) {
    if (!list.length) continue;
    roll -= HERO_WEIGHTS[q];
    if (roll <= 0) return list[Math.floor(Math.random() * list.length)];
  }
  return HERO_LIST[Math.floor(Math.random() * HERO_LIST.length)];
}

function unlockHero(heroId) {
  if (state.heroes[heroId]) return false;
  state.heroes[heroId] = { level: 1, star: 1 };
  // Auto-place into the first free formation slot (front column first).
  if (state.formation.length < 6) {
    const i = state.formation.length;
    state.formation.push({ heroId, pos: { x: Math.floor(i / 3), y: i % 3 } });
  }
  return true;
}

// RecruitWay enum (proto): 1 FREE, 2 SINGLE, 3 BATCH_10, 4 BATCH_50, 5 ADV.
// FREE/ADV still pull once but cost no ticket (the ad path is the same pull).
// Older callers used the batch size directly (10 / 50), keep both.
const RECRUIT_ITEM = '抽卡券';
const ANTIQUE_RECRUIT_ITEM = '藏品券';
function recruitPullInfo(way) {
  switch (Number(way)) {
    case 1: return { count: 1, cost: 0 };   // RECRUIT_FREE
    case 2: return { count: 1, cost: 1 };   // RECRUIT_SINGLE
    case 3: return { count: 10, cost: 10 }; // RECRUIT_BATCH_10
    case 4: return { count: 50, cost: 50 }; // RECRUIT_BATCH_50
    case 5: return { count: 1, cost: 0 };   // RECRUIT_ADV
    case 0: return { count: 1, cost: 0 };   // legacy free
    case 10: return { count: 10, cost: 10 };
    case 50: return { count: 50, cost: 50 };
    default: return { count: 1, cost: 1 };
  }
}

function recruitHeroes(way) {
  const { count, cost } = recruitPullInfo(way);
  const changed = newChangeSet();
  const reward = [];
  const newHeroes = [];
  // Free / ad pulls cost nothing; singles and batches are paid in 抽卡券.
  if (cost > 0) {
    if (countOf(RECRUIT_ITEM) < cost) return { body: { recruitData: recruitDataBody(), reward: [] }, changed, heroes: [] };
    grantAsset(RECRUIT_ITEM, -cost, changed);
  }
  for (let i = 0; i < count; i++) {
    const h = rollHero();
    if (!h) break;
    const isNew = unlockHero(h.id);
    if (isNew) newHeroes.push(h.id);
    // New hero: leave `frag` unset. The client treats any non-null frag as an
    // "already owned, converted to fragments" result and reads frag.asset[0]
    // (RecruitUtil.buildHeroRecruitRewardVoList), so an empty asset package
    // crashed HeroRecruitPop with "Cannot read property 'id' of undefined".
    let frag = null;
    if (!isNew) {
      const num = h.heroFrag || 10;
      // Grant the hero's own fragment item; fall back to the universal one.
      const own = h.id + '碎片';
      const grantId = ItemCfg.has(own) ? own : (h.universalItemId || '');
      if (grantId) grantAsset(grantId, num, changed);
      // Display contract: HeroUtil.heroFragReturn(rewardVo.id) builds
      // "<id>碎片" with HeroCfg.heroFrag, so the asset id here must be the
      // HERO id - sending the fragment item id made heroFragReturn(null).heroFrag
      // throw inside HeroRecruitPop._showCompTrans.
      frag = { asset: [asset(h.id, num)] };
    }
    reward.push({ heroId: h.id, frag, trans: !isNew });
  }
  state.recruit.times += count;
  state.recruit.freeEndTimeSeconds = nowSec() + 86400;
  save();
  return {
    body: { recruitData: recruitDataBody(), reward },
    changed,
    heroes: newHeroes.map(displayHero).filter(Boolean),
  };
}

function recruitDataBody() {
  return {
    freeEndTimeSeconds: state.recruit.freeEndTimeSeconds,
    nextLuck: 0,
    recruitTimes: state.recruit.times,
    task: { times: state.recruit.times, gotId: 0 },
  };
}

function recruitInfoBody() {
  return {
    hero: {
      freeEndTimeSeconds: state.recruit.freeEndTimeSeconds,
      nextLuck: 0,
      recruitTimes: state.recruit.times,
      task: { times: state.recruit.times, gotId: 0 },
    },
    antique: { freeEndTimeSeconds: 0, nextLuck: 0, recruitTimes: 0, task: { times: 0, gotId: 0 } },
  };
}

// ---- hero progression ----------------------------------------------------
// HeroUpgradeCfg is one row per hero level (exp + required player level),
// HeroStarCfg per star (up to 25), and HeroSkillAdvanceCfg only exists for a
// handful of heroes — those are the ones the skill-advance panel can upgrade.
const HERO_EXP_ITEM = '英雄经验';
const HeroUpgradeByLevel = indexBy('HeroUpgradeCfg', 'level');
const HeroStarCfg = indexBy('HeroStarCfg', 'star');
const HERO_MAX_STAR = 25;
// HeroSkillUpCfg rows are keyed "quality_level" and carry one cost per skill
// slot; skill levels are per-slot and capped by starCfg.maxSkillLevel.
const HERO_SKILL_SLOTS = 5;
const HeroSkillUpCfg = new Map((TABLES.HeroSkillUpCfg || [])
  .map((r) => [String(r.quality) + '_' + r.level, r]));

function heroSkillLevels(owned) {
  const src = owned && Array.isArray(owned.skillLevels) ? owned.skillLevels : [];
  const out = [];
  for (let i = 0; i < HERO_SKILL_SLOTS; i += 1) out.push(Math.max(1, Number(src[i]) || 1));
  return out;
}

function levelUpHeroSkill(heroId, skillIdx) {
  const owned = state.heroes[heroId];
  if (!owned) return null;
  const cfg = HeroCfg.get(heroId);
  const idx = Number(skillIdx) - 1;
  if (!cfg || !(idx >= 0 && idx < HERO_SKILL_SLOTS)) return { hero: displayHero(heroId), changed: newChangeSet() };
  const levels = heroSkillLevels(owned);
  const cur = levels[idx];
  const starRow = HeroStarCfg.get(Number(owned.star) || 1);
  const cap = starRow && Array.isArray(starRow.maxSkillLevel) ? Number(starRow.maxSkillLevel[idx] || 0) : 0;
  const changed = newChangeSet();
  if (!(cur < cap)) return { hero: displayHero(heroId), changed };
  const row = HeroSkillUpCfg.get(String(cfg.quality) + '_' + (cur + 1));
  const cost = row && Array.isArray(row.costArr) ? row.costArr[idx] : null;
  if (Array.isArray(cost) && cost.length >= 2) {
    const id = cost[0];
    const num = Number(cost[1]) || 0;
    if (num > 0) {
      if (countOf(id) < num) return { hero: displayHero(heroId), changed };
      grantAsset(id, -num, changed);
    }
  }
  levels[idx] = cur + 1;
  owned.skillLevels = levels;
  save();
  return { hero: displayHero(heroId), changed };
}
const HeroSkillAdvanceByHero = new Map();
for (const r of TABLES.HeroSkillAdvanceCfg || []) {
  if (!HeroSkillAdvanceByHero.has(r.heroId)) HeroSkillAdvanceByHero.set(r.heroId, []);
  HeroSkillAdvanceByHero.get(r.heroId).push(r);
}
for (const list of HeroSkillAdvanceByHero.values()) list.sort((a, b) => a.skillLv - b.skillLv);

function heroMaxLevel() {
  let max = 1;
  for (const lv of HeroUpgradeByLevel.keys()) if (lv > max) max = lv;
  return max;
}

function ensureHeroExpSupply() {
  const owned = Object.values(state.heroes);
  if (!owned.length) return false;
  if (countOf(HERO_EXP_ITEM) > 0) return false;
  if (!owned.every((h) => (h.level || 1) <= 1)) return false;
  grantAsset(HERO_EXP_ITEM, 20000, newChangeSet());
  save();
  return true;
}

function levelUpHero(heroId) {
  const owned = state.heroes[heroId];
  if (!owned) return null;
  const changed = newChangeSet();
  const cfg = HeroUpgradeByLevel.get(owned.level + 1);
  if (!cfg) return { hero: displayHero(heroId), changed };
  grantAsset(HERO_EXP_ITEM, -(cfg.exp || 0), changed);
  owned.level = Math.min(cfg.level, heroMaxLevel());
  save();
  return { hero: displayHero(heroId), changed };
}

function starUpHero(heroId) {
  const owned = state.heroes[heroId];
  if (!owned) return null;
  if (owned.star < HERO_MAX_STAR) owned.star += 1;
  save();
  return displayHero(heroId);
}

function heroPreview(heroId, type) {
  const hero = displayHero(heroId);
  if (!hero) return null;
  // Only the star-up preview needs a different hero: next star, recomputed.
  if (type === 1 && hero.star < HERO_MAX_STAR) {
    const owned = state.heroes[heroId];
    const attrs = heroCombatAttrs(heroId, owned.level, owned.star + 1);
    return Object.assign({}, hero, { star: hero.star + 1, attributes: attrs, power: heroPower(attrs) });
  }
  return hero;
}

function skillAdvanceUp(heroId) {
  const owned = state.heroes[heroId];
  if (!owned) return null;
  const list = HeroSkillAdvanceByHero.get(heroId) || [];
  const cur = (owned.skillUpgrades && owned.skillUpgrades[0]) || 0;
  const next = cur + 1;
  if (list.some((r) => r.skillLv === next)) {
    owned.skillUpgrades = [next];
    save();
  }
  return displayHero(heroId);
}

function levelUpExclusive(heroId) {
  const h = state.heroes[heroId];
  if (!h) return null;
  h.exclusive = h.exclusive || { level: 0, star: 0 };
  h.exclusive.level = (h.exclusive.level || 0) + 1;
  save();
  return displayHero(heroId);
}

function starUpExclusive(heroId) {
  const h = state.heroes[heroId];
  if (!h) return null;
  h.exclusive = h.exclusive || { level: 0, star: 0 };
  h.exclusive.star = (h.exclusive.star || 0) + 1;
  save();
  return displayHero(heroId);
}

function activateHeroFate(heroId, fateId, level) {
  const h = state.heroes[heroId];
  if (!h) return null;
  h.fates = h.fates || [];
  const existing = h.fates.find((f) => Number(f.fateId) === Number(fateId));
  if (existing) existing.level = Number(level) || existing.level + 1;
  else h.fates.push({ fateId: Number(fateId) || 0, level: Number(level) || 1 });
  save();
  return displayHero(heroId);
}

function switchHeroSkin(heroId, skinId) {
  const h = state.heroes[heroId];
  if (!h) return null;
  h.skinId = Number(skinId) || 0;
  save();
  return displayHero(heroId);
}

function heroShowSkillReward(heroId) {
  state.showSkills = state.showSkills || {};
  const changed = newChangeSet();
  if (state.showSkills[heroId]) return { assets: [], changed };
  const row = (TABLES.HeroAbilityShowCfg || []).find((r) => r.id === heroId && Number(r.star || 0) === 0);
  const assets = row ? grantList(row.reward, changed) : [];
  state.showSkills[heroId] = true;
  save();
  return { assets, changed };
}

function recruitSpecificHero(heroId) {
  if (!HeroCfg.get(heroId)) return null;
  if (state.heroes[heroId]) return { hero: displayHero(heroId), changed: newChangeSet() };
  const changed = newChangeSet();
  const cfg = HeroCfg.get(heroId);
  grantAsset(heroId + '碎片', -(cfg.recruitFrag || 10), changed);
  unlockHero(heroId);
  save();
  return { hero: displayHero(heroId), changed };
}

function exchangeHeroFrag(heroId, fragItemId, num) {  num = Math.max(0, Math.floor(Number(num) || 0));
  if (!num || !fragItemId) return { changed: newChangeSet(), hero: null };
  const changed = newChangeSet();
  grantAsset(fragItemId, -num, changed);
  grantAsset(heroId + '碎片', num, changed);
  save();
  return { changed, hero: state.heroes[heroId] ? displayHero(heroId) : null };
}

// ---- profile / ranking ---------------------------------------------------
function playerAvatar() {
  const p = state.player;
  return { image: p.avatarImage || 0, frame: p.avatarFrame || 0 };
}

function updatePlayerField(field, value) {
  if (value === undefined || value === null) return;
  state.player[field] = value;
  save();
}

function playerPower() {
  let power = 0;
  for (const id of Object.keys(state.heroes)) {
    const h = displayHero(id);
    if (h) power += h.power || 0;
  }
  return Math.round(power);
}

function otherPlayerInfo(playerId) {
  const heroes = Object.keys(state.heroes)
    .map(displayHero)
    .filter(Boolean)
    .sort((a, b) => (b.power || 0) - (a.power || 0));
  const pet = firstPet();
  return {
    nickname: state.player.name,
    avatar: playerAvatar(),
    playerLevel: state.player.level,
    power: playerPower(),
    topHero: heroes.slice(0, 3),
    guildIdx: 1,
    blocked: false,
    pet: pet ? petBody(pet) : null,
    worldId: 1,
    title: state.player.title || 0,
    homeland: false,
  };
}

const RANK_BOT_NAMES = ['海风', '浪花', '深蓝', '珊瑚', '灯塔', '贝壳', '潮汐', '远帆', '鲸歌', '海胆'];

function rankBody(rankType, page) {
  const pageNo = Math.max(1, Number(page) || 1);
  const power = playerPower();
  const entries = RANK_BOT_NAMES.map((name, i) => ({
    playerId: 2000000 + i,
    nickname: name,
    avatar: { image: 0, frame: 0 },
    rank: i + 1,
    rankValue: Math.round(power * (2.5 - i * 0.15)),
    guildIdx: i % 3,
    playerLevel: Math.max(1, state.player.level + 5 - i),
    title: 0,
  }));
  const myRank = {
    playerId: state.player.playerId,
    nickname: state.player.name,
    avatar: playerAvatar(),
    rank: 11,
    rankValue: power,
    guildIdx: 1,
    playerLevel: state.player.level,
    title: state.player.title || 0,
  };
  return { rankData: pageNo === 1 ? entries : [], myRank, maxPage: 1 };
}
// ---- league (ladder PvP) -------------------------------------------------
// The client resolves a fight from pre-computed per-team records, so we just
// hand out a winning record set. Ranking is cosmetic.
function leagueState() {
  if (!state.league) {
    state.league = { dan: 1, score: 1000, ownFormations: [], rivals: null, reports: [], gotBonusDan: 0, refreshTimes: 0 };
  }
  return state.league;
}

function leagueRankItem(rank, name, score, power, isMe) {
  return {
    rank,
    playerId: isMe ? state.player.playerId : 900000 + rank,
    nickname: name,
    score,
    power,
    avatar: playerAvatar(),
    worldId: 1,
    title: 0,
  };
}

function leagueRivals() {
  const l = leagueState();
  if (!l.rivals || !l.rivals.length) {
    l.rivals = RANK_BOT_NAMES.slice(0, 3).map((name, i) => ({
      playerId: 910000 + i,
      nickname: name,
      score: l.score - 20 + i * 20,
      power: Math.round(playerPower() * (0.9 + i * 0.1)),
      avatar: { image: 0, frame: 0 },
      worldId: 1,
    }));
  }
  return l.rivals;
}

function leagueInfoBody() {
  const l = leagueState();
  const power = playerPower();
  const top10 = RANK_BOT_NAMES.slice(0, 10).map((n, i) => leagueRankItem(i + 1, n, 2000 - i * 100, Math.round(power * (2 - i * 0.1)), false));
  return {
    dan: l.dan,
    settleTime: nowSec() + 7 * 86400,
    top10,
    mine: leagueRankItem(11, state.player.name, l.score, power, true),
    ownFormations: l.ownFormations,
    bonusItemNum: 0,
    nextPointTime: nowSec() + 300,
    predictDan: l.dan,
    maxPage: 1,
    gotBonusDan: l.gotBonusDan,
    roomDan: l.dan,
    dailyPointTimes: 0,
    tournamentRanked: false,
    adjustHero: [],
    nextTournamentTime: nowSec() + 86400,
  };
}

function leagueRankBody(page) {
  const power = playerPower();
  const items = RANK_BOT_NAMES.map((n, i) => leagueRankItem(i + 1, n, 2000 - i * 100, Math.round(power * (2 - i * 0.1)), false));
  return { items: Math.max(1, Number(page) || 1) === 1 ? items : [], maxPage: 1 };
}

function leagueRefreshRivals() {
  const l = leagueState();
  l.refreshTimes = (l.refreshTimes || 0) + 1;
  l.rivals = null;
  return { rivals: leagueRivals(), refreshTimes: l.refreshTimes };
}

function leagueHeroOf(heroId) {
  const h = state.heroes[heroId];
  if (!h) return { heroId, star: 1, level: 1, skinId: 0, exStar: 0 };
  return { heroId, star: h.star || 1, level: h.level || 1, skinId: h.skinId || 0, exStar: 0 };
}

function leagueFight(playerId) {
  const l = leagueState();
  const rivals = leagueRivals();
  const rival = rivals.find((r) => Number(r.playerId) === Number(playerId)) || rivals[0];
  const myHeroes = Object.keys(state.heroes);
  const recs = [];
  const power = playerPower();
  for (let i = 0; i < 3; i++) {
    const hp = 100000 + i * 50000;
    recs.push({
      isLWin: true,
      lHero: leagueHeroOf(myHeroes[i] || myHeroes[0] || ''),
      rHero: leagueHeroOf(myHeroes[(i + 1) % Math.max(1, myHeroes.length)] || ''),
      lPower: power,
      lInitHp: hp,
      lHp: hp,
      reportId: Date.now() + i,
      rPower: rival ? rival.power : power,
      rInitHp: hp,
      rHp: 0,
    });
  }
  l.score += 20;
  l.dan = Math.min(20, Math.max(1, Math.floor(l.score / 500) + 1));
  l.reports.unshift({
    score: l.score - 20, finalScore: l.score,
    rvScore: rival ? rival.score : 0, rvFinalScore: rival ? rival.score - 20 : 0,
    rvAvatar: { image: 0, frame: 0 }, rvName: rival ? rival.nickname : '',
    rvPower: rival ? rival.power : 0, rvWorldId: 1,
    fightTime: nowSec(), win: 1,
  });
  l.reports = l.reports.slice(0, 20);
  save();
  return {
    lPlayer: {
      playerId: state.player.playerId, worldId: 1, nickname: state.player.name,
      avatar: playerAvatar(), score: l.score - 20, finalScore: l.score,
    },
    rPlayer: rival ? {
      playerId: rival.playerId, worldId: 1, nickname: rival.nickname,
      avatar: rival.avatar, score: rival.score, finalScore: rival.score - 20,
    } : null,
    records: recs,
    win: 1,
  };
}

function leagueSaveFormation(formation) {
  const l = leagueState();
  if (formation) {
    l.ownFormations = l.ownFormations.filter((f) => Number(f.index) !== Number(formation.index));
    l.ownFormations.push(formation);
    save();
  }
  return l.ownFormations;
}

// ---- open-server rankings (开服冲榜) --------------------------------------
const OPEN_RANK_TABLES = {
  1: 'OpenRankStageTaskCfg',
  2: 'OpenRankOrderTaskCfg',
  3: 'OpenRankPirateTaskCfg',
  4: 'OpenRankWarTaskCfg',
};

function openRankState() {
  if (!state.openRank) state.openRank = { got: {} };
  return state.openRank;
}

function openRankProgress(type) {
  const t = Number(type) || 1;
  const stats = state.stats || {};
  if (t === 1) return state.player.mainlineStage || 1;
  if (t === 2) return stats.produced || 0;
  if (t === 3) return stats.pirateKills || 0;
  return stats.warKills || 0;
}

function openRankBody(type) {
  const t = Number(type) || 1;
  const power = playerPower();
  const value = openRankProgress(t);
  const got = openRankState().got[t] || [];
  const item = (rank, name, v) => ({
    rank,
    playerId: 920000 + rank,
    nickname: name,
    avatar: { image: 0, frame: 0 },
    power: Math.round(power * (2 - rank * 0.1)),
    value: Math.max(0, v - rank * 3),
    guildIdx: 0,
    playerLevel: Math.max(1, state.player.level + 3 - rank),
    title: 0,
  });
  const board = {
    item: RANK_BOT_NAMES.slice(0, 10).map((n, i) => item(i + 1, n, value)),
    myItem: item(11, state.player.name, value),
    page: 1,
    totalPage: 1,
  };
  return { endTime: nowSec() + 7 * 86400, gotRewardId: got.slice(), progress: value, leaderBoard: board };
}

function claimOpenRankReward(type, id) {
  const t = Number(type) || 1;
  const st = openRankState();
  st.got[t] = st.got[t] || [];
  const changed = newChangeSet();
  if (st.got[t].indexOf(Number(id)) >= 0) return { assets: [], changed };
  const row = (TABLES[OPEN_RANK_TABLES[t]] || []).find((r) => Number(r.score) === Number(id));
  const assets = row ? grantList(row.reward, changed) : [];
  st.got[t].push(Number(id));
  save();
  return { assets, changed };
}

// ---- equipment -----------------------------------------------------------
// Crafted in the equip-factory building (BuildingEquipMakeCfg), stored in
// state.equips and worn through heroId. Attributes come from EquipAttrCfg,
// which carries one row per (equipId, star) with base + per-level growth.
const EquipMakeCfg = indexBy('BuildingEquipMakeCfg', 'makeId');
const EquipAttrByKey = new Map();
for (const r of (TABLES.EquipAttrCfg || [])) EquipAttrByKey.set(r.id + '|' + r.star, r);
const EquipMakeLibByLib = new Map();
for (const r of (TABLES.EquipMakeLibCfg || [])) {
  if (!EquipMakeLibByLib.has(r.libId)) EquipMakeLibByLib.set(r.libId, []);
  EquipMakeLibByLib.get(r.libId).push(r);
}

// BattleAttr enum used by DisplayHero.attributes. Config tables name the
// attributes in Chinese and reference the attri_* key from
// BattleAttrOverviewCfg, so keep both lookups.
const ATTR_KEY_ID = {
  attri_healthPoint: 1, attri_attackDamage: 2, attri_abilityPower: 3,
  attri_attackSpeed: 4, attri_attackSpeedIncrease: 5, attri_attackRange: 6,
  attri_moveSpeed: 7, attri_mana: 8, attri_manaInit: 9, attri_damageIncrease: 10,
  attri_damageReduction: 11, attri_armor: 12, attri_armorPenetration: 13,
  attri_magicResistance: 14, attri_mgResisPenetration: 15, attri_critChance: 16,
  attri_critResistance: 17, attri_criticalStrike: 18, attri_hitChance: 19,
  attri_dodge: 20, attri_lifeSteal: 21, attri_hpRegeneration: 22,
  attri_effectEnhancement: 23, attri_manaRegeneration: 24,
  attri_pctArmorPenetration: 25, attri_pctmgResisPenetration: 26,
  attri_dmgInc_PVP: 27, attri_dmgRd_PVP: 28,
};
const ATTR_NAME_KEY = new Map();
for (const r of (TABLES.BattleAttrOverviewCfg || [])) {
  if (r.id) ATTR_NAME_KEY.set(r.id, r.battleAttr);
  if (r.name) ATTR_NAME_KEY.set(r.name, r.battleAttr);
}

function attrIdByName(name) {
  if (!name) return 0;
  const ALIAS = { '最终生命': 1, '最终攻击': 2, '最终法强': 3 };
  if (ALIAS[name]) return ALIAS[name];
  const key = ATTR_NAME_KEY.get(name) || ATTR_NAME_KEY.get(String(name).replace(/^基础/, ''));
  return (key && ATTR_KEY_ID[key]) || 0;
}

function equipAttrs(equipId, star, level) {
  const row = EquipAttrByKey.get(equipId + '|' + (star || 0)) || EquipAttrByKey.get(equipId + '|0');
  if (!row) return [];
  const lv = Math.max(0, (level || 1) - 1);
  const acc = new Map();
  for (const e of row.baseAttrs || []) {
    const id = attrIdByName(e[0]);
    if (id) acc.set(id, (acc.get(id) || 0) + Number(e[1]));
  }
  for (const e of row.growAttrs || []) {
    const id = attrIdByName(e[0]);
    if (id) acc.set(id, (acc.get(id) || 0) + Number(e[1]) * lv);
  }
  return [...acc].map(([attr, value]) => ({ attr, value: Math.round(value * 100) / 100 }));
}

function nextUid() {
  state.uidSeq = (state.uidSeq || 0) + 1;
  return 100000 + state.uidSeq;
}

function equipBody(e) {
  const attrs = equipAttrs(e.equipId, e.star || 0, e.level || 1);
  const extra = (e.extraAttrs || []).map((a) => ({ attr: a.attr, value: a.value }));
  return {
    uid: e.uid,
    equipId: e.equipId,
    level: e.level || 1,
    star: e.star || 0,
    attr: attrs.concat(extra),
    rerollAttrs: e.rerollAttrs || [],
    refineLv: e.refineLv || 0,
  };
}

// EnhanceAttr (the reroll attribute enum) lives in the game's proto bundle;
// AdditionAttrOverviewCfg maps the Chinese names used by the config tables to
// those enum keys.
const PROTO_ENUMS = (() => {
  try {
    return require('./loader').load('chunks:///_virtual/proto-bundle.js').protocol;
  } catch (e) {
    return {};
  }
})();
const ENHANCE_ATTR = PROTO_ENUMS.EnhanceAttr || {};
const AdditionAttrById = new Map((TABLES.AdditionAttrOverviewCfg || []).map((r) => [r.id, r]));
const RandomAttrByLib = new Map();
for (const r of TABLES.EquipRandomAttrLibCfg || []) {
  if (!RandomAttrByLib.has(r.libId)) RandomAttrByLib.set(r.libId, []);
  RandomAttrByLib.get(r.libId).push(r);
}

function enhanceAttrIdByName(name) {
  const ov = AdditionAttrById.get(name);
  return ov ? (ENHANCE_ATTR[ov.enhanceAttr] || 0) : 0;
}

function rollRerollAttrs(equip, count) {
  const row = EquipAttrByKey.get(equip.equipId + '|' + (equip.star || 0)) || EquipAttrByKey.get(equip.equipId + '|0');
  const libId = row && row.extraAtts && row.extraAtts[0];
  const lib = RandomAttrByLib.get(Number(libId)) || RandomAttrByLib.get(20001) || [];
  const want = count || (row && row.baseAttrs ? row.baseAttrs.length : 3) || 3;
  const out = [];
  for (let i = 0; i < want && lib.length; i++) {
    const r = lib[Math.floor(Math.random() * lib.length)];
    const attr = enhanceAttrIdByName(r.baseAttr[0]);
    if (!attr) continue;
    const mul = 0.8 + Math.random() * 0.7;
    out.push({
      attr,
      value: Math.round(Number(r.baseAttr[1]) * mul * 1000) / 1000,
      rating: 1 + Math.floor(Math.random() * 3),
    });
  }
  return out;
}

function refineEquip(uid) {
  const e = findEquip(uid);
  if (!e) return null;
  const row = EquipAttrByKey.get(e.equipId + '|' + (e.star || 0));
  const maxRefine = Math.max(1, (row && row.maxRefineLv) || 10);
  if ((e.refineLv || 0) < maxRefine) e.refineLv = (e.refineLv || 0) + 1;
  save();
  return e;
}

function rerollEquipAttrs(uid, locks) {
  const e = findEquip(uid);
  if (!e) return null;
  const keep = Array.isArray(locks) ? locks.length : 0;
  const prev = (e.rerollAttrs || []).slice(0, keep);
  const fresh = rollRerollAttrs(e, 3);
  e.rerollAttrs = prev.concat(fresh.slice(0, Math.max(0, 3 - keep)));
  save();
  return e;
}

function saveEquipReroll(uid, saveOrNot) {
  const e = findEquip(uid);
  if (!e) return null;
  if (saveOrNot && e.rerollAttrs && e.rerollAttrs.length) {
    e.extraAttrs = e.rerollAttrs.slice();
  }
  e.rerollAttrs = [];
  save();
  return e;
}

function previewStarUpEquip(uid) {
  const e = findEquip(uid);
  if (!e) return null;
  const next = Math.min(5, (e.star || 0) + 1);
  return Object.assign({}, equipBody(e), {
    star: next,
    attr: equipAttrs(e.equipId, next, 1),
  });
}

function resetEquip(uid) {
  const e = findEquip(uid);
  if (!e) return { equip: null, material: { asset: [] } };
  const refund = [];
  const spent = Math.max(0, (e.level || 1) - 1) * 20 + (e.refineLv || 0) * 10;
  if (spent) refund.push(asset('精铁', spent));
  e.level = 1;
  e.refineLv = 0;
  e.rerollAttrs = [];
  e.extraAttrs = [];
  save();
  return { equip: e, material: { asset: refund } };
}

function equipList() {
  return (state.equips || []).map(equipBody);
}

function heroEquips(heroId) {
  return (state.equips || []).filter((e) => e.heroId === heroId).map(equipBody);
}

function findEquip(uid) {
  return (state.equips || []).find((e) => Number(e.uid) === Number(uid)) || null;
}

function rollEquipFromLib(libId) {
  const list = EquipMakeLibByLib.get(libId) || [];
  if (!list.length) return null;
  let total = 0;
  for (const r of list) total += Number(r.rate) || 1;
  let roll = Math.random() * total;
  for (const r of list) {
    roll -= Number(r.rate) || 1;
    if (roll <= 0) return r.equipId;
  }
  return list[list.length - 1].equipId;
}

function startEquipMake(buildingId, makeId) {
  const cfg = EquipMakeCfg.get(Number(makeId));
  if (!cfg) return { ok: false };
  if (state.equipMaking && state.equipMaking.finishTime > nowSec()) return { ok: false, busy: true };
  if (!spendList(cfg.costItem)) return { ok: false, poor: true };
  const equipId = rollEquipFromLib(cfg.libId);
  state.equipMaking = {
    buildingId,
    makeId: cfg.makeId,
    equipId,
    star: 0,
    finishTime: nowSec() + (cfg.seconds || 60),
  };
  save();
  return { ok: true, making: state.equipMaking };
}

function speedMakeEquip(buildingId) {
  const m = state.equipMaking;
  if (!m || (buildingId && m.buildingId !== buildingId)) return { ok: false };
  m.finishTime = nowSec();
  save();
  return { ok: true, equipId: m.equipId, star: m.star };
}

function pickMadeEquip(buildingId) {
  const m = state.equipMaking;
  if (!m || (buildingId && m.buildingId !== buildingId)) return { ok: false };
  if (m.finishTime > nowSec()) return { ok: false, notReady: true };
  const e = { uid: nextUid(), equipId: m.equipId, level: 1, star: m.star || 0, heroId: '' };
  state.equips = state.equips || [];
  state.equips.push(e);
  state.equipMaking = null;
  save();
  return { ok: true, equip: e };
}

function putOnEquip(uid, heroId) {
  const e = findEquip(uid);
  if (!e || !state.heroes[heroId]) return null;
  e.heroId = heroId;
  save();
  return e;
}

function takeOffEquip(uid) {
  const e = findEquip(uid);
  if (!e) return null;
  e.heroId = '';
  save();
  return e;
}

// Equip A takes the slot of equip B (the client's "replace" flow).
function replaceEquip(downUid, upUid) {
  const down = findEquip(downUid);
  const up = findEquip(upUid);
  if (!down || !up) return null;
  const t = down.heroId;
  down.heroId = up.heroId;
  up.heroId = t;
  save();
  return [down, up];
}

function enhanceEquip(uid) {
  const e = findEquip(uid);
  if (!e) return null;
  const row = EquipAttrByKey.get(e.equipId + '|' + (e.star || 0));
  const maxLv = (row && row.maxLv) || 65;
  if ((e.level || 1) >= maxLv) return { equip: e, max: true };
  e.level = (e.level || 1) + 1;
  save();
  return { equip: e };
}

function starUpEquip(uid) {
  const e = findEquip(uid);
  if (!e) return null;
  if ((e.star || 0) >= 5) return { equip: e, max: true };
  e.star = (e.star || 0) + 1;
  e.level = 1;
  save();
  return { equip: e };
}

function decomposeEquip(uid) {
  const e = findEquip(uid);
  if (!e) return { assets: [] };
  state.equips = (state.equips || []).filter((x) => x !== e);
  const cfg = (TABLES.EquipDecomposeCfg || []).find((r) => Number(r.star) === (e.star || 0));
  save();
  return { assets: cfg && cfg.items ? cfg.items.map((it) => asset(it[0], it[1])) : [] };
}

// ---- hero badges ---------------------------------------------------------
// Badges are per-career items worn in up to four slots; each grants one main
// attribute that grows with its level (HeroBadgeAttrCfg keyed by id + star).
const BadgeAttrByKey = new Map();
for (const r of (TABLES.HeroBadgeAttrCfg || [])) BadgeAttrByKey.set(r.id + '|' + r.star, r);

function badgeAttr(badgeId, star, level) {
  const row = BadgeAttrByKey.get(badgeId + '|' + (star || 0)) || BadgeAttrByKey.get(badgeId + '|0');
  const first = row && (row.baseAttrs || [])[0];
  if (!first) return { attr: 0, value: 0, rating: 0 };
  const grow = (row.growAttrs || []).find((g) => g[0] === first[0]);
  const value = Number(first[1]) + (grow ? Number(grow[1]) : 0) * Math.max(0, (level || 1) - 1);
  return { attr: attrIdByName(first[0]), value: Math.round(value * 100) / 100, rating: 0 };
}

function badgeBody(b) {
  return {
    uid: b.uid,
    badgeId: b.badgeId,
    level: b.level || 1,
    exp: b.exp || 0,
    star: b.star || 0,
    attr: badgeAttr(b.badgeId, b.star || 0, b.level || 1),
  };
}

function badgeList() {
  return (state.badges || []).map(badgeBody);
}

function heroBadges(heroId) {
  return (state.badges || []).filter((b) => b.heroId === heroId).map((b) => ({
    pos: b.pos || 1,
    uid: b.uid,
    badgeId: b.badgeId,
    level: b.level || 1,
    star: b.star || 0,
    attr: badgeAttr(b.badgeId, b.star || 0, b.level || 1),
  }));
}

function findBadge(uid) {
  return (state.badges || []).find((b) => Number(b.uid) === Number(uid)) || null;
}

function addBadge(badgeId, star) {
  if (!badgeId) return null;
  const b = { uid: nextUid(), badgeId, level: 1, exp: 0, star: star || 0, heroId: '', pos: 0 };
  state.badges = state.badges || [];
  state.badges.push(b);
  save();
  return b;
}

function putOnBadge(uid, heroId, pos) {
  const b = findBadge(uid);
  if (!b || !state.heroes[heroId]) return null;
  const slot = Number(pos) || 1;
  // One badge per slot: swap out whatever occupied it.
  const prev = (state.badges || []).find((x) => x !== b && x.heroId === heroId && x.pos === slot);
  if (prev) { prev.heroId = ''; prev.pos = 0; }
  b.heroId = heroId;
  b.pos = slot;
  save();
  return b;
}

function takeOffBadge(uid) {
  const b = findBadge(uid);
  if (!b) return null;
  b.heroId = '';
  b.pos = 0;
  save();
  return b;
}

function enhanceBadge(uid) {
  const b = findBadge(uid);
  if (!b) return null;
  const row = BadgeAttrByKey.get(b.badgeId + '|' + (b.star || 0));
  const maxLv = (row && row.maxLevel) || 5;
  if ((b.level || 1) >= maxLv) return { badge: b, max: true };
  b.level = (b.level || 1) + 1;
  b.exp = (row && row.exp) || 0;
  save();
  return { badge: b };
}

function starUpBadge(uid) {
  const b = findBadge(uid);
  if (!b) return null;
  if ((b.star || 0) >= 3) return { badge: b, max: true };
  b.star = (b.star || 0) + 1;
  b.level = 1;
  save();
  return { badge: b };
}

// ---- sea pets ------------------------------------------------------------
// Pets live in the pet-serve building and are leveled with 宠物经验. Their
// combat stats come from PetBaseCfg keyed by petId + star, scaled by the
// level's baseAttrAdd multiplier from PetLevelCfg.
const PetBaseByKey = new Map();
for (const r of (TABLES.PetBaseCfg || [])) PetBaseByKey.set(r.petId + '|' + r.star, r);
const PetLevelById = new Map();
for (const r of (TABLES.PetLevelCfg || [])) PetLevelById.set(r.level, r);
const PET_MAX_STAR = 5;

function petAttrs(petId, star, level) {
  const row = PetBaseByKey.get(petId + '|' + (star || 0)) || PetBaseByKey.get(petId + '|0');
  if (!row) return [];
  const grow = Math.max(0, (Number((PetLevelById.get(level) || {}).baseAttrAdd) || 1) - 1);
  return [
    { attr: ATTR.HP, value: Math.round(row.hp + (row.hpGrowth || 0) * grow) },
    { attr: ATTR.AD, value: Math.round((row.ad + (row.adGrowth || 0) * grow) * 10) / 10 },
    { attr: ATTR.AP, value: Math.round((row.ap + (row.apGrowth || 0) * grow) * 10) / 10 },
  ];
}

function petBody(p) {
  return {
    uid: p.uid,
    petId: p.petId,
    level: p.level || 1,
    star: p.star || 0,
    baseAttrs: petAttrs(p.petId, p.star || 0, p.level || 1),
    extAttrs: [],
    grade: p.grade || 0,
    profFeed: petProfFeed(p.grade || 0, p.feed || 0),
    rerollAttrs: [],
    extAttrIdx: 0,
    extAttrs2: [],
  };
}

// A pet is "fed" up to the requirement count of its current grade; once full
// and its level is high enough the client unlocks the grade-up button.
function petFeedRows(grade) {
  return (TABLES.PetFeedAttrCfg || []).filter((r) => Number(r.level) === Number(grade));
}

function petFeedMaxCount(grade) {
  let total = 0;
  for (const r of petFeedRows(grade)) {
    for (const c of r.attrCounts || []) total += Number(c) || 0;
  }
  return total;
}

function petProfFeed(grade, feed) {
  let left = Math.max(0, Number(feed) || 0);
  return petFeedRows(grade).map((r) => ({
    heroProf: r.job,
    attrFeed: (r.attrCounts || []).map((count, i) => {
      const times = Math.max(0, Math.min(Number(count) || 0, left));
      left -= times;
      return {
        attr: (r.baseAttrs && r.baseAttrs[i]) || 0,
        times,
        value: times * 100,
      };
    }),
  }));
}

function petUpgradeRequirements(grade) {
  return [asset('宠物经验', 200 * ((Number(grade) || 0) + 1))];
}

function petGradeMax() {
  let max = 0;
  for (const r of TABLES.PetAdvancedCfg || []) if (Number(r.grade) > max) max = Number(r.grade);
  return max;
}

function petFeed(pet) {
  const p = pet || firstPet();
  if (!p) return { pet: null, changed: newChangeSet() };
  const changed = newChangeSet();
  const max = petFeedMaxCount(p.grade || 0);
  if ((p.feed || 0) < max) p.feed = (p.feed || 0) + 1;
  // Consuming the visible requirement keeps the panel's "enough materials"
  // check in sync with the server state.
  const requirement = petUpgradeRequirements(p.grade || 0);
  for (const a of requirement) grantAsset(a.id, -a.num, changed);
  save();
  return { pet: p, changed };
}

function petUpgrade(pet) {
  const p = pet || firstPet();
  if (!p) return null;
  const next = (p.grade || 0) + 1;
  if (next <= petGradeMax() && (p.feed || 0) >= petFeedMaxCount(p.grade || 0)) {
    p.grade = next;
    p.feed = 0;
    save();
  }
  return p;
}

// ---- farm ----------------------------------------------------------------
// The 农田 building plants one crop at a time (FarmlandPlantCfg) and yields
// produceNum of it when ripe.
const FarmPlantById = indexBy('FarmlandPlantCfg', 'id');

function plantFarm(buildingId, productId) {
  const b = findBuilding(buildingId);
  const cfg = FarmPlantById.get(productId);
  if (!b || !cfg) return { ok: false, changed: newChangeSet() };
  const t = nowSec();
  b.farm = { productId, plantTime: t, ripeTime: t + (Number(cfg.time) || 60) };
  save();
  return { ok: true, building: b, changed: newChangeSet() };
}

function harvestFarm(buildingIds) {
  const changed = newChangeSet();
  const rewards = [];
  const buildings = [];
  for (const id of buildingIds || []) {
    const b = findBuilding(id);
    if (!b || !b.farm || !b.farm.productId) continue;
    if (nowSec() < (b.farm.ripeTime || 0)) continue;
    const cfg = FarmPlantById.get(b.farm.productId);
    const num = (cfg && Number(cfg.produceNum)) || 1;
    grantAsset(b.farm.productId, num, changed);
    rewards.push({ reward: asset(b.farm.productId, num), critical: 0 });
    b.farm = null;
    buildings.push(b);
  }
  if (buildings.length) save();
  return { rewards, buildings, changed };
}

function speedUpFarm(buildingId, useNum) {
  const b = findBuilding(buildingId);
  if (!b || !b.farm) return null;
  b.farm.ripeTime = Math.max(nowSec(), (b.farm.ripeTime || 0) - 60 * Math.max(1, Number(useNum) || 1));
  save();
  return b;
}

function setAutoFarming(on) {
  state.autoFarming = !!on;
  save();
  return state.autoFarming;
}

function setBuildingAutoWork(buildingId, on) {
  const b = findBuilding(buildingId);
  if (!b) return null;
  b.auto = !!on;
  save();
  return b;
}

function applyBuildingSkin(buildingId, skinId) {
  const b = findBuilding(buildingId);
  if (!b) return null;
  b.skinId = Number(skinId) || 0;
  save();
  return b;
}

function applyBuildingFx(buildingId, fxId, kind) {
  const b = findBuilding(buildingId);
  if (!b) return null;
  if (kind === 'streak') b.streakFxId = Number(fxId) || 0;
  else b.moveFxId = Number(fxId) || 0;
  save();
  return b;
}

function updateEnvSkin(skin) {
  if (!skin || !skin.objectId) return;
  state.envSkins = state.envSkins || {};
  state.envSkins[skin.objectId] = Number(skin.skinId) || 0;
  save();
}

function ensureStarterPet() {
  state.pets = state.pets || [];
  if (state.pets.length) return false;
  addPet('蓝宠物1', 0);
  return true;
}

function petList() {
  return (state.pets || []).map(petBody);
}

function addPet(petId, star) {
  const p = { uid: nextUid(), petId, level: 1, star: star || 0 };
  state.pets = state.pets || [];
  state.pets.push(p);
  save();
  return p;
}

// First pet doubles as the one the pet buildings act on.
function firstPet() {
  state.pets = state.pets || [];
  return state.pets[0] || null;
}

function levelUpPet() {
  const p = firstPet();
  if (!p) return null;
  const maxLv = Math.max(...(TABLES.PetLevelCfg || []).map((r) => r.level));
  if ((p.level || 1) >= maxLv) return { pet: p, max: true };
  p.level = (p.level || 1) + 1;
  save();
  return { pet: p };
}

function starUpPet() {
  const p = firstPet();
  if (!p) return null;
  if ((p.star || 0) >= PET_MAX_STAR) return { pet: p, max: true };
  p.star = (p.star || 0) + 1;
  p.level = 1;
  save();
  return { pet: p };
}

// Breed rolls a random pet species; duplicates hand back 宠物经验 instead.
function breedPet(petId, universal) {
  const changed = newChangeSet();
  const species = TABLES.PetSpeciesCfg || [];
  const chosen = petId || (species.length ? species[Math.floor(Math.random() * species.length)].spId : 1);
  const base = (TABLES.PetBaseCfg || []).find((r) => r.petId === '蓝宠物' + chosen && r.star === 0);
  const newPetId = base ? base.petId : '蓝宠物1';
  const p = addPet(newPetId, 0);
  grantAsset('宠物经验', 1000, changed);
  return { pet: p, changed };
}

// ---- homeland (home island) ---------------------------------------------
// A small decorating layer: levels, a furniture shop, placed ornaments and
// one-off cleaning tasks. All numbers come from Homeland*Cfg.
function homelandState() {
  if (!state.homeland) {
    state.homeland = {
      level: 1, floor: 1, techLevel: 0,
      task: [], hero: [], orna: [], feat: 0,
      unlocked: [1], bought: {},
    };
  }
  return state.homeland;
}

function homelandBody() {
  const h = homelandState();
  return {
    level: h.level,
    floor: h.floor,
    techLevel: h.techLevel,
    task: h.task.slice(),
    hero: h.hero.slice(),
    orna: h.orna.slice(),
    feat: h.feat,
  };
}

function homelandLevelUp() {
  const h = homelandState();
  const max = Math.max(...(TABLES.HomelandLevelCfg || []).map((r) => Number(r.level) || 1));
  h.level = Math.min(max, h.level + 1);
  // Floors unlock with the level.
  for (const f of TABLES.HomelandFloorCfg || []) {
    if (Number(f.unlockLevel) <= h.level && h.unlocked.indexOf(Number(f.floor)) < 0) h.unlocked.push(Number(f.floor));
  }
  save();
  return h.level;
}

function homelandTechUp() {
  const h = homelandState();
  h.techLevel += 1;
  save();
  return h.techLevel;
}

function homelandShop() {
  return {
    product: (TABLES.HomelandShopCfg || []).map((r) => ({
      id: Number(r.id),
      asset: asset(r.furnitureId, 1),
      price: asset(r.price[0], r.price[1]),
      discount: 0,
      buyTimes: homelandState().bought[Number(r.id)] || 0,
      limitBuyTimes: Number(r.limitCount) || 1,
      vipLevel: 0,
      dan: 0,
      sort: Number(r.sortId) || 0,
      homelandLv: Number(r.unlockLevel) || 1,
    })),
  };
}

function buyHomelandShop(id, num) {
  const h = homelandState();
  const row = (TABLES.HomelandShopCfg || []).find((r) => Number(r.id) === Number(id));
  const changed = newChangeSet();
  if (!row) return { ok: false, changed };
  const n = Math.max(1, Number(num) || 1);
  const cost = [row.price[0], Number(row.price[1]) * n];
  if (countOf(cost[0]) < cost[1]) return { ok: false, changed };
  grantAsset(cost[0], -cost[1], changed);
  grantAsset(row.furnitureId, n, changed);
  h.bought[Number(id)] = (h.bought[Number(id)] || 0) + n;
  save();
  return { ok: true, changed };
}

function homelandPut(ornaId, floor, pos, index) {
  const h = homelandState();
  const item = { ornaId: Number(ornaId) || 0, floor: Number(floor) || 1, pos: Number(pos) || 0, index: Number(index) || 0 };
  const existing = h.orna.findIndex((o) => o.floor === item.floor && o.index === item.index);
  if (existing >= 0) h.orna[existing] = item;
  else h.orna.push(item);
  save();
  return h;
}

function homelandRemove(floor, index) {
  const h = homelandState();
  h.orna = h.orna.filter((o) => !(o.floor === Number(floor) && o.index === Number(index)));
  save();
  return h;
}

function homelandPutHero(hero, on) {
  const h = homelandState();
  if (!hero || !hero.heroId) return h;
  h.hero = h.hero.filter((x) => x.heroId !== hero.heroId);
  if (on) h.hero.push({ heroId: hero.heroId, floor: Number(hero.floor) || 1 });
  save();
  return h;
}

function homelandFinishTask(taskId) {
  const h = homelandState();
  const changed = newChangeSet();
  let assets = [];
  if (h.task.indexOf(Number(taskId)) < 0) {
    const row = (TABLES.HomelandCleanTaskCfg || []).find((r) => Number(r.id) === Number(taskId));
    if (row) {
      assets = grantList(row.rewards, changed);
      h.task.push(Number(taskId));
      h.feat += 10;
    }
  }
  save();
  return { assets, changed };
}

function homelandVisit() {
  return homelandBody();
}

// ---- museum / antiques ---------------------------------------------------
// Antiques are collected by recruiting (AntiqueBaseCfg), starred up with
// duplicates and equipped to nothing - they feed suit levels and account-wide
// effects, which is why the client only needs the owned list.
const ANTIQUE_LIST = TABLES.AntiqueBaseCfg || [];
const AntiqueById = indexBy('AntiqueBaseCfg', 'antiqueId');
const AntiqueStarById = new Map();
for (const r of (TABLES.AntiqueStarCfg || [])) AntiqueStarById.set(r.star, r);
const ANTIQUE_MAX_STAR = Math.max(...(TABLES.AntiqueStarCfg || []).map((r) => r.star));

function antiqueState() {
  if (!state.antiques) state.antiques = {};
  if (!state.antiqueSuits) state.antiqueSuits = {};
  if (!state.antiqueMaster) state.antiqueMaster = { level: 0, exp: 0 };
  return state;
}

function antiqueListBody() {
  antiqueState();
  return {
    antiques: Object.entries(state.antiques).map(([id, star]) => ({ id, star })),
    suits: Object.entries(state.antiqueSuits).map(([id, level]) => ({
      id: Number(id),
      level,
      effectiveNum: 0,
      advEffectValue: 0,
    })),
    masterLv: state.antiqueMaster.level || 0,
  };
}

function addAntique(id) {
  antiqueState();
  if (!id || !AntiqueById.has(id)) return null;
  state.antiques[id] = Math.max(1, state.antiques[id] || 0);
  save();
  return { antiqueId: id, star: state.antiques[id] };
}

function antiqueRecruit(way) {
  const { count, cost } = recruitPullInfo(way);
  antiqueState();
  const changed = newChangeSet();
  const reward = [];
  // Same pricing as the hero pool: 藏品券 per pull, free/ad pulls cost nothing.
  if (cost > 0) {
    if (countOf(ANTIQUE_RECRUIT_ITEM) < cost) {
      return {
        body: { recruitData: { freeEndTimeSeconds: nowSec() + 86400, nextLuck: 0, recruitTimes: 0, task: { times: 0, gotId: 0 } }, reward: [] },
        changed,
      };
    }
    grantAsset(ANTIQUE_RECRUIT_ITEM, -cost, changed);
  }
  for (let i = 0; i < count; i++) {
    const row = ANTIQUE_LIST.length ? ANTIQUE_LIST[Math.floor(Math.random() * ANTIQUE_LIST.length)] : null;
    if (!row) break;
    const owned = state.antiques[row.antiqueId];
    // Same rule as hero recruit: no fragment package for a first-time antique,
    // otherwise AntiqueRecruitUtil.buildAntiqueRecruitRewardVoList reads
    // reward.asset[0] of an empty package and the pop fails to open.
    let frag = null;
    let trans = false;
    if (owned) {
      trans = true;
      const fragItem = row.universalItemId || '藏品碎片';
      grantAsset(fragItem, row.activeFrag || 10, changed);
      frag = { asset: [asset(fragItem, row.activeFrag || 10)] };
    } else {
      addAntique(row.antiqueId);
    }
    reward.push({ antiqueId: row.antiqueId, reward: frag, trans });
  }
  save();
  return {
    body: {
      recruitData: { freeEndTimeSeconds: nowSec() + 86400, nextLuck: 0, recruitTimes: reward.length, task: { times: reward.length, gotId: 0 } },
      reward,
    },
    changed,
  };
}

function starUpAntique(id) {
  antiqueState();
  const star = state.antiques[id];
  if (!star) return { ok: false };
  if (star >= ANTIQUE_MAX_STAR) return { ok: false, max: true };
  state.antiques[id] = star + 1;
  save();
  return { ok: true, antiques: antiqueListBody() };
}

function activateAntique(id) {
  antiqueState();
  if (!state.antiques[id]) {
    if (!AntiqueById.has(id)) return { ok: false };
    state.antiques[id] = 1;
    save();
  }
  return { ok: true, antiques: antiqueListBody() };
}

function levelUpAntiqueSuit(id) {
  antiqueState();
  const cur = state.antiqueSuits[id] || 0;
  const maxLevel = (TABLES.AntiqueSuitLvCfg || []).filter((r) => String(r.id) === String(id)).length || 10;
  if (cur >= maxLevel) return { ok: false, max: true };
  state.antiqueSuits[id] = cur + 1;
  save();
  return { ok: true, antiques: antiqueListBody() };
}

function levelUpAntiqueMaster() {
  antiqueState();
  const maxLevel = Math.max(...(TABLES.AntiqueMasterLvCfg || []).map((r) => r.level));
  if ((state.antiqueMaster.level || 0) >= maxLevel) return { ok: false, max: true };
  state.antiqueMaster.level = (state.antiqueMaster.level || 0) + 1;
  save();
  return { ok: true, antiques: antiqueListBody() };
}

// ---- achievements (the building-driven tutorial goals) -------------------
const AchievementById = indexBy('AchievementTaskCfg', 'taskId');

function achievementTarget(row) {
  const p = row.descParams || [];
  const n = Number(p[0]);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function achievementProgress(row) {
  const p = row.descParams || [];
  if (row.type === '升级建筑') {
    // descParams is either ["钓鱼椅"] or [2, "仓库"] (count + name).
    const name = typeof p[0] === 'number' ? String(p[1] || '') : String(p[0] || '').replace(/^\d+/, '');
    const need = achievementTarget(row);
    let count = 0;
    for (const b of state.buildings) {
      if (b.level > 0 && name && String(b.buildingId).indexOf(name) >= 0) count += 1;
    }
    return Math.min(need, count);
  }
  // Everything else is driven by the same counters the main task chain keeps.
  const counters = (state.task && state.task.counters) || {};
  return Math.min(achievementTarget(row), counters.stage || 0);
}

function achievementBody() {
  state.achievements = state.achievements || {};
  return (TABLES.AchievementTaskCfg || []).map((row) => ({
    id: row.taskId,
    progress: achievementProgress(row),
    targetProgress: achievementTarget(row),
    rewardClaimed: !!state.achievements[row.taskId],
  }));
}

function claimAchievement(id) {
  state.achievements = state.achievements || {};
  const row = AchievementById.get(Number(id));
  if (!row || state.achievements[row.taskId]) return { ok: false, changed: newChangeSet() };
  if (achievementProgress(row) < achievementTarget(row)) return { ok: false, changed: newChangeSet() };
  const changed = newChangeSet();
  const list = Array.isArray(row.reward) && Array.isArray(row.reward[0]) ? row.reward : [row.reward];
  const assets = grantList(list, changed);
  state.achievements[row.taskId] = true;
  save();
  return { ok: true, assets, changed };
}

// ---- shops ---------------------------------------------------------------
// One generic catalogue serves every shop tab the UI opens; each tab gets its
// own buy counters so the panels look independent. Prices are in GOLD.
const SHOP_GOODS = [
  { item: '木材', num: 50, price: 200, limit: 20 },
  { item: '塑料', num: 50, price: 200, limit: 20 },
  { item: '粗铁', num: 20, price: 400, limit: 20 },
  { item: '木板', num: 10, price: 600, limit: 10 },
  { item: '加速器', num: 5, price: 500, limit: 10 },
  { item: '抽卡券', num: 1, price: 800, limit: 5 },
  { item: '建筑蓝图', num: 1, price: 1000, limit: 5 },
  { item: '1级万能芯片', num: 1, price: 300, limit: 20 },
];

function shopState(type) {
  state.shops = state.shops || {};
  const key = String(type);
  if (!state.shops[key]) state.shops[key] = { buy: {}, refreshTimes: 0, refreshTime: 0 };
  const s = state.shops[key];
  if (!s.refreshTime || s.refreshTime <= nowSec()) {
    s.buy = {};
    s.refreshTime = nowSec() + 86400;
  }
  return s;
}

function shopProduct(type, index) {
  const st = shopState(type);
  const g = SHOP_GOODS[index];
  const id = Number(type) * 100 + index + 1;
  return {
    id,
    asset: asset(g.item, g.num),
    price: asset('GOLD', g.price),
    discount: 0,
    buyTimes: st.buy[id] || 0,
    limitBuyTimes: g.limit,
    vipLevel: 0,
    dan: 0,
    sort: index + 1,
    homelandLv: 0,
  };
}

function shopInfo(type) {
  const st = shopState(type);
  return {
    product: SHOP_GOODS.map((_, i) => shopProduct(type, i)),
    nextRefreshTime: st.refreshTime,
    refreshTimes: st.refreshTimes,
    halfEndTime: 0,
    preRefund: 0,
  };
}

function buyShopProduct(type, id, num) {
  const st = shopState(type);
  const index = SHOP_GOODS.findIndex((_, i) => Number(type) * 100 + i + 1 === Number(id));
  if (index < 0) return { ok: false, changed: newChangeSet() };
  const g = SHOP_GOODS[index];
  const count = Math.max(1, Number(num) || 1);
  const bought = st.buy[id] || 0;
  if (bought + count > g.limit) return { ok: false, changed: newChangeSet() };
  if (!spendList([['GOLD', g.price * count]])) return { ok: false, changed: newChangeSet() };
  const changed = newChangeSet();
  changed.resources.add('GOLD');
  grantAsset(g.item, g.num * count, changed);
  st.buy[id] = bought + count;
  save();
  return { ok: true, changed };
}

function refreshShop(type) {
  const st = shopState(type);
  st.buy = {};
  st.refreshTimes += 1;
  save();
  return shopInfo(type);
}

// ---- world map -----------------------------------------------------------
// The world scene renders cities from CityCfg (their positions live in the
// map asset), my fleets from fleet-pier buildings, plus res fields, pirates
// and radar events. Everything here is local: city ownership is neutral, so
// nothing needs a real guild or matchmaker.
const CityCfgList = TABLES.CityCfg || [];
const RadarLevelList = (TABLES.RadarLevelCfg || []).slice().sort((a, b) => a.level - b.level);
const RadarEventCfg = TABLES.RadarRandEventCfg || [];
const ResFieldTypeCfg = TABLES.ResFieldTypeCfg || [];

function worldState() {
  if (!state.world) {
    state.world = { radar: { level: 1, exp: 0, storedNum: 0, events: [], nextRefreshTime: 0 } };
  }
  state.world.radar = state.world.radar || { level: 1, exp: 0, storedNum: 0, events: [], nextRefreshTime: 0 };
  return state.world;
}

function worldCities() {
  return CityCfgList.map((c) => ({
    id: c.id,
    state: 0,
    guildIdx: 0,
    defenceFleetNum: 0,
    attackFleetNum: 0,
    battlePoints: [],
    priorityDefFleetNum: 0,
    priorityAtkFleetNum: 0,
  }));
}

function isFleetBuilding(id) {
  return /舰队码头/.test(String(id));
}

function worldFleets() {
  const power = arenaPower();
  return state.buildings
    .filter((b) => isFleetBuilding(b.buildingId) && b.level > 0)
    .map((b, i) => ({
      buildingId: b.buildingId,
      state: 0,
      durability: 0,
      owner: { playerId: state.player.playerId, nickname: state.player.name, guildId: 0, title: 0 },
      cityId: 0,
      moveStartTs: 0,
      moveEndTs: 0,
      startGridIdx: 0,
      targetGridIdx: 0,
      startCityId: 0,
      targetCityId: 0,
      // Spread them a little so several fleets do not stack on one tile.
      curGridIdx: 400 + i * 3,
      skinId: 0,
      power,
      maxDura: 0,
      petId: '',
    }));
}

// Resource fields sit around cities; the exact grid only matters for display,
// so hand out a few believable ones.
function worldResFields() {
  const types = ResFieldTypeCfg.map((r) => Number(r.id) || 0).filter(Boolean);
  const fields = [];
  for (let i = 0; i < 6; i++) {
    fields.push({
      gridIdx: 500 + i * 7,
      cityId: CityCfgList[i % Math.max(1, CityCfgList.length)] ? CityCfgList[i % CityCfgList.length].id : 0,
      type: types.length ? types[i % types.length] : 1,
    });
  }
  return { fields, maxNum: 6 };
}

function worldPirates() {
  return [0, 1, 2].map((i) => ({
    uid: 7000 + i,
    type: 1 + (i % 3),
    level: Math.max(1, state.player.level + i),
    gridIdx: 560 + i * 11,
    cityId: 0,
  }));
}

function radarEventValid(ev) {
  const cfg = RadarEventCfg.find((c) => Number(c.eventId) === Number(ev.eventId));
  if (!cfg) return false;
  if (cfg.type === '收集资源') return !!ev.collectRes;
  if (cfg.type === '击退海盗') return !!ev.pirate;
  if (cfg.type === '解救难民') return !!ev.refugee;
  if (cfg.type === '城战试探') return !!ev.citySpy;
  return false; // event types we cannot describe yet must not reach the client
}

function worldRadarInfo() {
  const w = worldState();
  const r = w.radar;
  if (!r.nextRefreshTime || r.nextRefreshTime <= nowSec() || (r.events || []).some((e) => !radarEventValid(e))) {
    r.events = [];
    // Only event types whose payload we can fill completely: a missing
    // collectRes/pirate sub-message makes the client read a null field.
    const safe = RadarEventCfg.filter((c) => ['收集资源', '击退海盗', '解救难民', '城战试探'].indexOf(c.type) >= 0);
    const fields = worldResFields().fields;
    for (let i = 0; i < Math.min(3, safe.length); i++) {
      const cfg = safe[(i * 3 + Math.floor(Math.random() * safe.length)) % safe.length];
      const ev = {
        uid: nextUid(),
        eventId: Number(cfg.eventId) || 0,
        color: i % 3,
        gridIdx: 600 + i * 9,
        reward: { asset: [asset('GOLD', 100), asset('木材', 10)] },
        startTime: 0,
        createTime: nowSec(),
        state: 1, // RADAR_EVENT_INIT
      };
      if (cfg.type === '收集资源') {
        ev.collectRes = { fieldId: fields.length ? fields[i % fields.length].gridIdx : 500 };
      } else if (cfg.type === '击退海盗') {
        ev.pirate = { type: Number(cfg.param1) || 1, level: Math.max(1, state.player.level) };
      } else if (cfg.type === '解救难民') {
        ev.refugee = { requirements: [] };
      } else if (cfg.type === '城战试探') {
        ev.citySpy = { cityId: CityCfgList.length ? CityCfgList[0].id : 1 };
      }
      r.events.push(ev);
    }
    const row = RadarLevelList.find((x) => x.level === r.level);
    r.nextRefreshTime = nowSec() + Math.max(600, Number(row && row.refreshTime) || 1800);
    save();
  }
  return {
    level: r.level,
    exp: r.exp,
    storedNum: r.events.length,
    events: r.events,
    nextRefreshTime: r.nextRefreshTime,
    fixedEvent: null,
  };
}

function radarRewards(changed) {
  const w = worldState();
  const events = w.radar.events || [];
  const assets = [];
  for (const e of events) {
    for (const a of (e.reward && e.reward.asset) || []) {
      grantAsset(a.id, a.num, changed);
      assets.push(a);
    }
  }
  w.radar.events = [];
  w.radar.exp += assets.length * 5;
  const row = RadarLevelList.filter((x) => w.radar.exp >= (x.exp || 0)).pop();
  if (row && row.level > w.radar.level) w.radar.level = row.level;
  save();
  return assets;
}

// ---- local guild ---------------------------------------------------------
// Guild content is local-only: the player is the founding president of a
// one-member guild, so every guild panel has real data to render.
function ensureGuild() {
  if (!state.guild) {
    state.guild = {
      id: 1001,
      name: '本地联盟',
      flag: { background: '', pattern: '' },
      announcement: '本机自娱联盟，欢迎回来。',
      level: 1,
      exp: 0,
      created: nowSec(),
    };
    if (state.player) state.player.guildId = state.guild.id;
    save();
  }
  return state.guild;
}

function guildMemberSelf(title) {
  return {
    playerId: state.player.playerId,
    nickname: state.player.name,
    power: arenaPower(),
    guildTitle: title === undefined ? 1 : title,
    online: true,
    contribute: 0,
    weeklyContribute: 0,
    avatar: { image: 0, frame: 0 },
    title: 0,
    grantBoxLv: 0,
  };
}

function guildDetail() {
  const g = ensureGuild();
  return {
    guildId: g.id,
    name: g.name,
    flag: g.flag,
    announcement: g.announcement,
    memberCount: 1,
    welfarePack: [],
    electionTime: 0,
    president: guildMemberSelf(1),
    gotWelfareTime: 0,
    level: g.level,
    exp: g.exp,
    nameplate: { id: 0, provider: '', expireTime: 0 },
  };
}

function guildAbstractions() {
  const g = ensureGuild();
  return [{ id: g.id, name: g.name, flagBackground: g.flag.background, flagPattern: g.flag.pattern, level: g.level, nameplate: 0 }];
}

function guildMembers() {
  return {
    titleList: [{ guildTitle: 1, members: [guildMemberSelf(1)] }],
    total: 1,
  };
}

function renameGuild(name) {
  const g = ensureGuild();
  if (name) { g.name = name; save(); }
  return guildDetail();
}

function setGuildFlag(flag) {
  const g = ensureGuild();
  if (flag) { g.flag = { background: flag.background || '', pattern: flag.pattern || '' }; save(); }
  return guildDetail();
}

// Guild tech: one level per tech, spent with tech points (we skip the cost
// check so the tree can be explored freely).
function guildTechList() {
  const g = ensureGuild();
  g.tech = g.tech || {};
  return (TABLES.GuildTechCfg || []).map((r) => ({ techId: Number(r.techId), level: g.tech[Number(r.techId)] || 0 }));
}

function upgradeGuildTech(techId) {
  const g = ensureGuild();
  g.tech = g.tech || {};
  const id = Number(techId);
  g.tech[id] = (g.tech[id] || 0) + 1;
  save();
  return { techId: id, level: g.tech[id] };
}

// Guild order: the guild asks for one farm product; submitting it pays out
// that row's reward and rolls to the next product.
function guildOrderState() {
  if (!state.guildOrder) state.guildOrder = { idx: 0 };
  return state.guildOrder;
}

function guildOrderRow() {
  const rows = TABLES.GuildOrderCfg || [];
  if (!rows.length) return null;
  return rows[guildOrderState().idx % rows.length];
}

function guildOrderBody() {
  const row = guildOrderRow();
  return {
    order: {
      requirements: row ? [asset(row.itemId, 10)] : [],
      nextRefreshTime: nowSec() + 86400,
    },
  };
}

function setGuildAnnouncement(text) {
  const g = ensureGuild();
  g.announcement = String(text || '');
  save();
  return guildDetail();
}

function setGuildMemberTitle(memberId, title) {
  const g = ensureGuild();
  g.memberTitle = Number(title) || 0;
  save();
  return guildMembers();
}

function guildWelfareReward() {
  const g = ensureGuild();
  const today = todayStr();
  const changed = newChangeSet();
  if (g.welfareDate === today) return { reward: { asset: [] }, lastGotTime: g.welfareTime || 0, changed };
  const cfg = (TABLES.GuildDailyRewardCfg || [])[0];
  const assets = cfg && cfg.reward ? grantList([cfg.reward], changed) : grantList([['GOLD', 200]], changed);
  g.welfareDate = today;
  g.welfareTime = nowSec();
  save();
  return { reward: { asset: assets }, lastGotTime: g.welfareTime, changed };
}

function finishGuildOrder() {  const changed = newChangeSet();
  const row = guildOrderRow();
  const assets = row ? grantList([row.reward], changed) : [];
  if (row) {
    const g = ensureGuild();
    g.exp = (g.exp || 0) + (row.guildExp || 0);
    guildOrderState().idx += 1;
  }
  save();
  return { reward: { asset: assets }, changed };
}

// ---- hero appointment ----------------------------------------------------
// Appointed heroes staff the base's production positions (up to four).
function appointState() {
  if (!state.appoint) state.appoint = { heroes: [], prior: [] };
  return state.appoint;
}

function appointBody() {
  const a = appointState();
  return { heroes: a.heroes.slice(), priorPosIds: a.prior.slice() };
}

function appointHero(heroId, posId) {
  const a = appointState();
  const pos = Number(posId) || 1;
  if (!state.heroes[heroId]) return null;
  a.heroes = a.heroes.filter((h) => h.heroId !== heroId && h.posId !== pos);
  a.heroes.push({ heroId, posId: pos });
  save();
  return appointBody();
}

function unappointHero(heroId) {
  const a = appointState();
  if (heroId) a.heroes = a.heroes.filter((h) => h.heroId !== heroId);
  else a.heroes = [];
  save();
  return appointBody();
}

function autoAppoint() {
  const a = appointState();
  const used = new Set(a.heroes.map((h) => h.posId));
  for (const heroId of Object.keys(state.heroes)) {
    if (a.heroes.some((h) => h.heroId === heroId)) continue;
    let pos = 0;
    for (let i = 1; i <= 4; i++) if (!used.has(i)) { pos = i; break; }
    if (!pos) break;
    used.add(pos);
    a.heroes.push({ heroId, posId: pos });
  }
  save();
  return appointBody();
}

function setAppointPrior(posIds) {
  const a = appointState();
  a.prior = (posIds || []).map(Number).filter(Boolean);
  save();
  return appointBody();
}

// ---- cargo ships (trade) -------------------------------------------------
// Each unlocked pier runs one ship: fill the three orders from the warehouse,
// the ship sails for a few minutes and pays out when it comes back. Status
// values match CargoShipStatus (0 IN_ORDER, 1 TRANSPORTING, 2 ARRIVED).
const CARGO_GOODS = ['木材', '塑料', '鱼'];

function cargoState() {
  if (!state.cargo) state.cargo = { ships: [] };
  const ships = state.cargo.ships;
  for (const row of (TABLES.CargoUnlockCfg || [])) {
    if (ships.some((s) => s.index === row.index)) continue;
    if ((state.player.level || 1) < (row.playerLevel || 1)) continue;
    ships.push({ index: row.index, status: 0, orderItem: [], arriveTime: 0, reward: [] });
  }
  for (const s of ships) {
    if (!s.orderItem.length) fillCargoOrders(s);
    if (s.status === 1 && s.arriveTime && s.arriveTime <= nowSec()) s.status = 2;
  }
  return state.cargo;
}

function fillCargoOrders(ship) {
  ship.orderItem = CARGO_GOODS.map((item, i) => {
    const num = 5 + ship.index * 3 + i * 2;
    return {
      asset: asset(item, num),
      filled: false,
      reward: { asset: [asset('GOLD', 40 + ship.index * 20 + i * 10)] },
    };
  });
  ship.reward = [asset('GOLD', 200 * ship.index), asset('EXP', 20 * ship.index)];
  ship.arriveTime = 0;
}

function cargoShipBody(ship) {
  if (!ship) return null;
  return {
    index: ship.index,
    status: ship.status,
    orderItem: ship.orderItem,
    arriveTime: ship.arriveTime,
    reward: ship.status === 2 ? ship.reward : [],
  };
}

function cargoShipsBody() {
  const c = cargoState();
  save();
  return { ship: c.ships.map(cargoShipBody) };
}

function fillCargoShip(shipIndex, cargoIndex) {
  const c = cargoState();
  const ship = c.ships.find((s) => s.index === Number(shipIndex));
  const changed = newChangeSet();
  if (!ship || ship.status !== 0) return { ok: false, changed, ship: null };
  const idx = (cargoIndex && cargoIndex.length ? cargoIndex : ship.orderItem.map((_, i) => i + 1))
    .map((n) => Number(n) - 1)
    .filter((i) => i >= 0 && i < ship.orderItem.length);
  const assets = [];
  for (const i of idx) {
    const order = ship.orderItem[i];
    if (!order || order.filled) continue;
    if (countOf(order.asset.id) < order.asset.num) continue;
    grantAsset(order.asset.id, -order.asset.num, changed);
    for (const a of order.reward.asset) grantAsset(a.id, a.num, changed);
    order.filled = true;
    assets.push(...order.reward.asset);
  }
  if (ship.orderItem.every((o) => o.filled)) {
    ship.status = 1;
    ship.arriveTime = nowSec() + 180;
  }
  save();
  return { ok: assets.length > 0, changed, ship, assets };
}

function drawShipReward(index) {
  const c = cargoState();
  const ship = c.ships.find((s) => s.index === Number(index));
  const changed = newChangeSet();
  if (!ship || ship.status !== 2) return { ok: false, changed, ship: null, assets: [] };
  const assets = ship.reward.slice();
  for (const a of assets) grantAsset(a.id, a.num, changed);
  ship.status = 0;
  fillCargoOrders(ship);
  save();
  return { ok: true, changed, ship, assets };
}

// ---- formation -----------------------------------------------------------
// The formation editor sends the whole team; keep only owned heroes and the
// six slots the battle grid supports.
function saveFormation(module, formation) {
  if (formation) {
    if (Number(formation.presetId) > 0) state.formationPresetId = Number(formation.presetId);
    if (formation.petUid !== undefined) state.formationPetUid = Number(formation.petUid) || 0;
    const slots = formationPresetSlots(formationPresetId());
    const cap = Math.max(1, slots.length || 6);
    state.formation = ((formation.heroPositions) || [])
      .filter((p) => p && p.heroId && state.heroes[p.heroId])
      .slice(0, cap)
      .map((p) => ({ heroId: p.heroId, pos: { x: Number(p.pos && p.pos.x) || 0, y: Number(p.pos && p.pos.y) || 0 } }));
    normalizeFormationPositions();
  }
  save();
  return formationBody();
}

function switchFormationHero(downId, upId) {
  const a = state.formation.find((f) => f.heroId === downId);
  const b = state.formation.find((f) => f.heroId === upId);
  if (a && b) {
    const t = a.heroId;
    a.heroId = b.heroId;
    b.heroId = t;
  } else if (a) {
    if (upId && state.heroes[upId]) a.heroId = upId;
    else state.formation = state.formation.filter((f) => f !== a);
  } else if (upId && state.heroes[upId]) {
    // Putting a hero on the field with no one going down: use a free slot.
    const slots = formationPresetSlots(formationPresetId());
    const used = new Set(state.formation.map((f) => f.pos.x + ',' + f.pos.y));
    const slot = slots.find((s) => !used.has(s.x + ',' + s.y));
    if (slot) state.formation.push({ heroId: upId, pos: { x: slot.x, y: slot.y } });
  }
  normalizeFormationPositions();
  save();
  return formationBody();
}

// ---- hero supplies (grid pieces) -----------------------------------------
// A supply is a grid piece that grants its first listed attribute. Producing
// rolls a level-1 piece; composing eats three of the same piece and yields the
// next tier exactly as HeroSupplyCfg's cost chain describes.
const HeroSupplyRows = TABLES.HeroSupplyCfg || [];
const HeroSupplyById = indexBy('HeroSupplyCfg', 'id');

function supplyAttr(supId) {
  const row = HeroSupplyById.get(supId);
  const first = row && row.baseAttrs && row.baseAttrs[0];
  if (!first) return { attr: 0, value: 0, rating: 0 };
  return { attr: attrIdByName(first[0]), value: Number(first[1]) || 0, rating: 0 };
}

function supplyState() {
  if (!state.supplies) state.supplies = [];
  return state.supplies;
}

function supplyBody(s) {
  return {
    uid: s.uid,
    supId: s.supId,
    shapeId: s.shapeId || 0,
    attr: supplyAttr(s.supId),
    lock: !!s.lock,
  };
}

function supplyList() {
  return supplyState().map(supplyBody);
}

function heroSupplies(heroId) {
  return supplyState().filter((s) => s.heroId === heroId).map((s) => ({
    pos: s.pos || 1,
    uid: s.uid,
    supId: s.supId,
    shapeId: s.shapeId || 0,
    attr: supplyAttr(s.supId),
  }));
}

function addSupply(supId) {
  const row = HeroSupplyById.get(supId);
  if (!row) return null;
  const s = {
    uid: nextUid(),
    supId,
    shapeId: Number(row.shapeLibId) ? Number(row.shapeLibId) % 100 + 100 : 101,
    lock: false,
    heroId: '',
    pos: 0,
  };
  supplyState().push(s);
  save();
  return s;
}

function produceSupply() {
  const base = HeroSupplyRows.filter((r) => (r.level || 1) === 1);
  const row = base.length ? base[Math.floor(Math.random() * base.length)] : HeroSupplyRows[0];
  if (!row) return null;
  return addSupply(row.id);
}

// Find the row whose cost is "three of this piece".
function nextSupplyTier(supId) {
  return HeroSupplyRows.find((r) => Array.isArray(r.cost) && r.cost[0] === supId && Number(r.cost[1]) === 3) || null;
}

function composeSupply(uids) {
  const list = supplyState();
  const picked = (uids || []).map((u) => list.find((s) => Number(s.uid) === Number(u))).filter(Boolean);
  if (picked.length !== 3) return { ok: false, supply: null };
  const supId = picked[0].supId;
  if (picked.some((s) => s.supId !== supId || s.heroId)) return { ok: false, supply: null };
  const next = nextSupplyTier(supId);
  if (!next) return { ok: false, supply: null };
  state.supplies = list.filter((s) => !picked.includes(s));
  const made = addSupply(next.id);
  save();
  return { ok: true, supply: made, removed: picked.map((s) => s.uid) };
}

function putOnSupply(heroId, uid, pos) {
  const s = supplyState().find((x) => Number(x.uid) === Number(uid));
  if (!s || !state.heroes[heroId]) return null;
  const slot = Number(pos) || 1;
  const prev = supplyState().find((x) => x !== s && x.heroId === heroId && x.pos === slot);
  if (prev) { prev.heroId = ''; prev.pos = 0; }
  s.heroId = heroId;
  s.pos = slot;
  save();
  return s;
}

function takeOffSupply(heroId, uid) {
  const s = supplyState().find((x) => Number(x.uid) === Number(uid));
  if (!s) return null;
  s.heroId = '';
  s.pos = 0;
  save();
  return s;
}

function takeOffAllSupplies(heroId) {
  const out = [];
  for (const s of supplyState()) {
    if (s.heroId === heroId) { s.heroId = ''; s.pos = 0; out.push(s); }
  }
  save();
  return out;
}

function lockSupply(uid, lock) {
  const s = supplyState().find((x) => Number(x.uid) === Number(uid));
  if (!s) return null;
  s.lock = !!lock;
  save();
  return s;
}

// ---- museum --------------------------------------------------------------
// One exhibition hall with six display cases and a handful of exploration
// stages. Exhibited antiques raise popularity, which turns into passive
// revenue; explorations are timed hero errands.
const MuseumStageCfg = TABLES.MuseumExpeditionStageCfg || [];
const MUSEUM_CASE_COUNT = 6;

function museumState() {
  if (!state.museum) {
    state.museum = {
      popularity: 0,
      revenue: 0,
      lastSettle: nowSec(),
      claimed: [],
      cases: {},
      exhibitionLevel: 1,
      keywordLevels: [],
      explore: {},
    };
  }
  return state.museum;
}

function settleMuseum() {
  const m = museumState();
  m.popularity = 0;
  for (const c of Object.values(m.cases)) if (c.antiqueId) m.popularity += 10 * (c.level + 1);
  const dt = Math.max(0, nowSec() - m.lastSettle);
  m.revenue += Math.floor(dt * m.popularity / 60);
  m.lastSettle = nowSec();
  return m;
}

function museumCaseBody(index) {
  const m = museumState();
  const key = '1:' + index;
  const c = m.cases[key] || (m.cases[key] = { level: 0, unlocked: index <= 2, antiqueId: '', upgradeFinishTime: 0 });
  if (c.upgradeFinishTime && c.upgradeFinishTime <= nowSec()) {
    c.level += 1;
    c.upgradeFinishTime = 0;
  }
  return {
    caseIndex: index,
    level: c.level,
    unlocked: !!c.unlocked,
    antiqueId: c.antiqueId || '',
    popularity: c.antiqueId ? 10 * (c.level + 1) : 0,
    upgradeFinishTime: c.upgradeFinishTime,
  };
}

function museumBody() {
  const m = settleMuseum();
  save();
  return {
    popularity: m.popularity,
    topPopularity: m.popularity,
    uncollectedRevenue: m.revenue,
    revenueLastSettleTime: m.lastSettle,
    exhibitions: [{
      exhibitionId: 1,
      level: m.exhibitionLevel,
      keywordLevels: m.keywordLevels,
      cases: Array.from({ length: MUSEUM_CASE_COUNT }, (_, i) => museumCaseBody(i + 1)),
    }],
    claimedAchievements: m.claimed,
    exploreStages: Object.entries(m.explore).map(([stageId, s]) => ({
      stageId: Number(stageId),
      progress: s.progress || 0,
      expedition: s.expedition || null,
    })),
  };
}

function museumCollect() {
  const m = settleMuseum();
  const got = m.revenue;
  m.revenue = 0;
  const changed = newChangeSet();
  if (got > 0) grantAsset('GOLD', got, changed);
  save();
  return { collected: got, changed, popularity: m.popularity };
}

function museumCasesBody() {
  return Array.from({ length: MUSEUM_CASE_COUNT }, (_, i) => museumCaseBody(i + 1));
}

function museumUpgradeCase(caseIndex) {
  const m = museumState();
  const key = '1:' + caseIndex;
  const c = m.cases[key] || (m.cases[key] = { level: 0, unlocked: caseIndex <= 2, antiqueId: '', upgradeFinishTime: 0 });
  if (!c.unlocked) return null;
  if (c.upgradeFinishTime) return { case: c, busy: true };
  c.upgradeFinishTime = nowSec() + 60;
  save();
  return { case: c };
}

function museumFinishCase(caseIndex) {
  const m = museumState();
  const c = m.cases['1:' + caseIndex];
  if (!c) return null;
  c.upgradeFinishTime = 0;
  c.level += 1;
  save();
  return { case: c };
}

function museumExhibit(caseIndex, antiqueId) {
  const m = museumState();
  const key = '1:' + caseIndex;
  const c = m.cases[key] || (m.cases[key] = { level: 0, unlocked: caseIndex <= 2, antiqueId: '', upgradeFinishTime: 0 });
  if (antiqueId) {
    if (!state.antiques[antiqueId]) return null;
    c.antiqueId = antiqueId;
  } else {
    c.antiqueId = '';
  }
  save();
  return { case: c };
}

function museumUpgradeExhibition() {
  const m = museumState();
  m.exhibitionLevel += 1;
  save();
  return m.exhibitionLevel;
}

function museumUpgradeKeyword() {
  const m = museumState();
  m.keywordLevels = (m.keywordLevels.length ? m.keywordLevels : [0]).map((l) => l + 1);
  save();
  return m.keywordLevels;
}

function museumStartExplore(stageId, heroIds, factor) {
  const m = museumState();
  const id = Number(stageId) || (MuseumStageCfg[0] && MuseumStageCfg[0].stageId) || 1;
  const rows = MuseumStageCfg.filter((r) => Number(r.stageId) === id);
  const seconds = (rows[0] && (Number(rows[0].exploreTime) || Number(rows[0].seconds))) || 300;
  const exp = {
    startTime: nowSec(),
    endTime: nowSec() + seconds,
    heroIds: heroIds || [],
    cost: { asset: [] },
    conditionId: 0,
    factor: Number(factor) || 1,
  };
  const s = m.explore[id] || (m.explore[id] = { progress: 0 });
  s.expedition = exp;
  save();
  return exp;
}

function museumCompleteExplore(stageId) {
  const m = museumState();
  const id = Number(stageId);
  const s = m.explore[id];
  if (!s || !s.expedition) return null;
  if (s.expedition.endTime > nowSec()) return { tooEarly: true, stageId: id };
  s.progress = (s.progress || 0) + s.expedition.factor;
  s.expedition = null;
  save();
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 200), asset('EXP', 20)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  return { stageId: id, progress: s.progress, changed, rewards };
}

function museumReward(stageId) {
  const m = museumState();
  const id = Number(stageId);
  const s = m.explore[id];
  if (!s) return null;
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 100)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  return { stageId: id, progress: s.progress || 0, changed, rewards };
}

// ---- trials / hero raids / world boss ------------------------------------
function trialState() {
  if (!state.trials) state.trials = { raidId: 1, passedStage: 0, sweepTimes: 0, buySweepTimes: 0 };
  return state.trials;
}

function trialInfo() {
  const t = trialState();
  return {
    raid: {
      raidId: t.raidId,
      passedStage: t.passedStage,
      sweepTimes: t.sweepTimes,
      buySweepTimes: t.buySweepTimes,
    },
  };
}

function trialChallenge(raidId, stageId) {
  const t = trialState();
  const stage = Number(stageId) || (t.passedStage + 1);
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 150 + stage * 20), asset('EXP', 15 + stage)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  if (stage > t.passedStage) t.passedStage = stage;
  save();
  return {
    body: { raidId: t.raidId, stageId: stage, initialData: buildBattle(11, stage, 0.35), reward: { asset: rewards } },
    changed,
  };
}

function trialSweep() {
  const t = trialState();
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 100), asset('EXP', 10)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  t.sweepTimes += 1;
  save();
  return { changed, rewards };
}

function heroRaidState() {
  if (!state.heroRaids) state.heroRaids = { raids: {} };
  return state.heroRaids;
}

function heroRaidChallenge(raidId, stageId) {
  const s = heroRaidState();
  const raid = Number(raidId) || 1;
  const stage = Number(stageId) || 1;
  const rec = s.raids[raid] || (s.raids[raid] = { passedStage: 0 });
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 120 + stage * 15), asset('抽卡券', 1)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  if (stage > rec.passedStage) rec.passedStage = stage;
  save();
  return {
    body: { raidId: raid, stageId: stage, initialData: buildBattle(9, stage, 0.35), reward: { asset: rewards } },
    changed,
  };
}

function worldBossState() {
  if (!state.worldBoss) state.worldBoss = { bossId: 1, bestDamage: 0, gotRewardLevel: 0 };
  return state.worldBoss;
}

function challengeWorldBoss(fleetIds) {
  const w = worldBossState();
  const power = arenaPower();
  const damage = Math.round(power * (3 + Math.random() * 2) * (1 + (fleetIds ? fleetIds.length : 0) * 0.2));
  const damaged = damage > (w.bestDamage || 0);
  if (damaged) w.bestDamage = damage;
  save();
  return {
    angry: false,
    bestDamage: w.bestDamage,
    damage,
    initialData: buildBattle(5, state.player.mainlineStage, 0.35),
    changed: newChangeSet(),
  };
}

// ---- trade ---------------------------------------------------------------
// Buy goods in one city, sail to another and sell for a margin. Prices come
// straight from TradeGoodsCfg.unitPrice; the city only affects the sell price.
const TradeGoodsById = indexBy('TradeGoodsCfg', 'goodsId');

function tradeState() {
  if (!state.trade) {
    state.trade = {
      coins: 0,
      maxCoins: 100000,
      profit: 0,
      goods: [],
      nextPid: 1,
      cityId: 1,
      cargo: { cargoLv: 1, cityId: 1, moveStartTime: 0, moveEndTime: 0, moveToCityId: 0 },
    };
  }
  if (!state.trade.cargo) state.trade.cargo = { cargoLv: 1, cityId: 1, moveStartTime: 0, moveEndTime: 0, moveToCityId: 0 };
  return state.trade;
}

function tradeBody() {
  const t = tradeState();
  return {
    period: 0,
    player: {
      coins: t.coins,
      maxCoins: t.maxCoins,
      profit: t.profit,
      goods: t.goods.slice(),
      buySpeedTimes: 0,
    },
    cargo: t.cargo,
    gotAchieveRwdId: 0,
    gotReportRwdId: 0,
    guildReportNum: 0,
    worldCargo: [],
    guildTask: null,
  };
}

function tradeBuy(cityId, goodsId, buyNum) {
  const t = tradeState();
  const cfg = TradeGoodsById.get(Number(goodsId));
  const num = Math.max(1, Number(buyNum) || 1);
  const changed = newChangeSet();
  if (!cfg) return { ok: false, changed };
  const cost = Number(cfg.unitPrice) * num;
  if (!spendList([['GOLD', cost]])) return { ok: false, changed };
  changed.resources.add('GOLD');
  t.goods.push({
    pid: t.nextPid++,
    goodsId: Number(goodsId),
    num,
    buyPrice: Number(cfg.unitPrice),
    cityId: Number(cityId) || t.cityId,
  });
  save();
  return { ok: true, changed };
}

function tradeSell(pid, sellNum) {
  const t = tradeState();
  const g = t.goods.find((x) => x.pid === Number(pid));
  const changed = newChangeSet();
  if (!g) return { ok: false, changed, gain: 0 };
  const num = Math.min(g.num, Math.max(1, Number(sellNum) || g.num));
  // Selling in a different city pays 20% more - a stand-in for market prices.
  const ratio = Number(t.cargo.cityId) && Number(t.cargo.cityId) !== g.cityId ? 1.2 : 1;
  const gain = Math.round(g.buyPrice * num * ratio);
  grantAsset('GOLD', gain, changed);
  changed.resources.add('GOLD');
  t.profit += Math.max(0, gain - g.buyPrice * num);
  t.coins = Math.min(t.maxCoins, t.coins + gain);
  g.num -= num;
  t.goods = t.goods.filter((x) => x.num > 0);
  save();
  return { ok: true, changed, gain };
}

function tradeMove(cityId, mvToCityId) {
  const t = tradeState();
  t.cargo.cityId = Number(cityId) || t.cargo.cityId;
  t.cargo.moveToCityId = Number(mvToCityId) || t.cargo.moveToCityId;
  t.cargo.moveStartTime = nowSec();
  t.cargo.moveEndTime = nowSec() + 60;
  save();
  return t.cargo;
}

function tradeSpeed() {
  const t = tradeState();
  t.cargo.moveEndTime = nowSec();
  t.cargo.cityId = t.cargo.moveToCityId || t.cargo.cityId;
  save();
  return t.cargo;
}

function tradeCity(cityId) {
  const rows = TABLES.TradeGoodsCfg || [];
  const goods = rows.map((r) => ({
    goodsId: Number(r.goodsId),
    stock: Number(r.maxCount) || 99999,
    price: Number(r.unitPrice) || 1,
  }));
  return {
    goods,
    specGoodsId: goods.length ? goods[0].goodsId : 0,
    rareGoodsId: goods.length ? goods[goods.length - 1].goodsId : 0,
    isReport: false,
  };
}

function upgradeTradeCargo() {
  const t = tradeState();
  t.cargo.cargoLv = (t.cargo.cargoLv || 1) + 1;
  save();
  return t.cargo;
}

function tradeGotTask(day) {
  const t = tradeState();
  t.gotTaskId = t.gotTaskId || [];
  const rows = (TABLES.TradeGuildTaskCfg || []).filter((r) => Number(r.day) === Number(day || 1));
  const changed = newChangeSet();
  const assets = [];
  for (const r of rows) {
    if (t.gotTaskId.indexOf(Number(r.id)) >= 0) continue;
    assets.push(...grantList(r.rewards, changed));
    t.gotTaskId.push(Number(r.id));
  }
  save();
  return { reward: { asset: assets }, gotTaskId: t.gotTaskId.slice(), changed };
}

// ---- expedition ----------------------------------------------------------
function expeditionState() {
  if (!state.expedition) {
    state.expedition = {
      raidId: 1,
      passedStage: 0,
      stageFormId: 0,
      endTime: nowSec() + 7 * 86400,
      buffs: [],
      gotFinal: false,
      passedRaid: [],
    };
  }
  return state.expedition;
}

function expeditionBody() {
  const e = expeditionState();
  return {
    raidId: e.raidId,
    stageFormId: e.stageFormId,
    endTime: e.endTime,
    passedStage: e.passedStage,
    hero: Object.keys(state.heroes).map((heroId) => ({ heroId, hp: 100 })),
    buff: e.buffs,
    gotFinal: e.gotFinal,
    isFirst: e.passedStage === 0,
    formation: formationBody(),
    stageBuff: [],
    stagePower: arenaPower(),
    passedRaid: e.passedRaid,
  };
}

function expeditionChallenge(raidId, stageId) {
  const e = expeditionState();
  const stage = Number(stageId) || (e.passedStage + 1);
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 180 + stage * 30), asset('EXP', 20 + stage * 2)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  if (stage > e.passedStage) e.passedStage = stage;
  save();
  return {
    body: {
      raidId: e.raidId,
      stageId: stage,
      initialData: buildBattle(18, stage, 0.4),
      reward: { asset: rewards },
      hero: expeditionBody().hero,
      stageBuff: [],
      stageFormId: e.stageFormId,
    },
    changed,
  };
}

function expeditionSweep() {
  const e = expeditionState();
  const changed = newChangeSet();
  const rewards = [asset('GOLD', 120), asset('EXP', 12)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  e.passedStage += 1;
  save();
  return { changed };
}

function expeditionChooseBuff(raidId, buffId) {
  const e = expeditionState();
  const id = Number(buffId) || 1;
  const found = e.buffs.find((b) => b.buffId === id);
  if (found) found.num += 1;
  else e.buffs.push({ buffId: id, num: 1 });
  save();
  return expeditionBody();
}

function expeditionFinalReward() {
  const e = expeditionState();
  const changed = newChangeSet();
  if (e.gotFinal) return { ok: false, changed };
  const rewards = [asset('GOLD', 2000), asset('抽卡券', 5), asset('EXP', 200)];
  for (const a of rewards) grantAsset(a.id, a.num, changed);
  e.gotFinal = true;
  save();
  return { ok: true, changed, rewards };
}

// ---- hero chips ----------------------------------------------------------
// Chips are item-backed: wearing one consumes it from the warehouse and
// removing it puts it back. Upgrading follows SmallChipCfg's upCosts chain.
const SmallChipById = indexBy('SmallChipCfg', 'id');

function heroChipState() {
  if (!state.heroChips) state.heroChips = {};
  return state.heroChips;
}

function heroChips(heroId) {
  const m = heroChipState()[heroId] || {};
  return Object.entries(m).map(([pos, chipId]) => ({ pos: Number(pos), chipId }));
}

function putOnChip(heroId, pos, chipId, downHeroId) {
  const stateMap = heroChipState();
  if (!state.heroes[heroId] || !chipId) return null;
  const slot = Number(pos) || 1;
  const changed = newChangeSet();
  // Taking a chip off another hero moves it across instead of duplicating.
  if (downHeroId && stateMap[downHeroId]) {
    const src = stateMap[downHeroId];
    const fromPos = Object.keys(src).find((p) => src[p] === chipId) || Object.keys(src)[0];
    if (fromPos) {
      delete src[fromPos];
      if (!Object.keys(src).length) delete stateMap[downHeroId];
      stateMap[heroId] = stateMap[heroId] || {};
      stateMap[heroId][slot] = chipId;
      const dh = displayHero(downHeroId);
      save();
      return { chips: heroChips(heroId), changed, heroes: [dh].filter(Boolean) };
    }
  }
  if (countOf(chipId) <= 0) return null;
  grantAsset(chipId, -1, changed);
  stateMap[heroId] = stateMap[heroId] || {};
  stateMap[heroId][slot] = chipId;
  save();
  return { chips: heroChips(heroId), changed };
}

function takeOffChip(heroId, pos) {
  const stateMap = heroChipState();
  const m = stateMap[heroId];
  const slot = Number(pos) || 1;
  if (!m || !m[slot]) return null;
  const chipId = m[slot];
  delete m[slot];
  if (!Object.keys(m).length) delete stateMap[heroId];
  const changed = newChangeSet();
  grantAsset(chipId, 1, changed);
  save();
  return { chips: heroChips(heroId), changed };
}

function upgradeChip(chipId, num) {
  const count = Math.max(1, Number(num) || 1);
  const target = Object.values(SmallChipById).length
    ? (TABLES.SmallChipCfg || []).find((r) => Array.isArray(r.upCosts) && r.upCosts[0] && r.upCosts[0][0] === chipId)
    : null;
  if (!target) return null;
  const need = Number(target.upCosts[0][1]) * count;
  if (countOf(chipId) < need) return null;
  const changed = newChangeSet();
  grantAsset(chipId, -need, changed);
  grantAsset(target.id, count, changed);
  save();
  return { chipId: target.id, num: count, changed };
}

function decomposeChips(items) {
  const changed = newChangeSet();
  const assets = [];
  for (const it of items || []) {
    const id = it && it.itemId;
    const num = Number(it && it.num) || 0;
    if (!id || num <= 0 || countOf(id) < num) continue;
    grantAsset(id, -num, changed);
    const row = SmallChipById.get(id);
    for (const ret of (row && row.destroyReturn) || []) {
      grantAsset(ret[0], Number(ret[1]) * num, changed);
      assets.push(asset(ret[0], Number(ret[1]) * num));
    }
  }
  save();
  return { changed, assets };
}

function openChipChest(item, num) {
  const count = Math.max(1, Number(num) || 1);
  if (!item || countOf(item) < count) return null;
  const changed = newChangeSet();
  grantAsset(item, -count, changed);
  const chip = '1级万能芯片';
  grantAsset(chip, count * 2, changed);
  save();
  return { changed, assets: [asset(chip, count * 2)], addScore: count * 10, score: count * 10 };
}

// ---- ultra raid / limited boss -------------------------------------------
function dispFormationBody(enemy) {
  let ids;
  let pos;
  if (enemy) {
    const pool = HERO_LIST.map((h) => h.id);
    ids = [];
    for (let i = 0; i < 3 && pool.length; i++) ids.push(pool[Math.floor(Math.random() * pool.length)]);
    pos = ids.map((_, i) => ({ x: 9 + (i % 3), y: 3 - Math.floor(i / 3) }));
  } else {
    ids = state.formation.map((f) => f.heroId).filter((id) => state.heroes[id]);
    if (!ids.length) ids = Object.keys(state.heroes).slice(0, 6);
    pos = ids.map((_, i) => ({ x: 1 + (i % 3), y: 3 - Math.floor(i / 3) }));
  }
  const hero = ids.map((heroId, i) => {
    const owned = state.heroes[heroId];
    return {
      heroId,
      pos: pos[i],
      star: owned ? owned.star : 1,
      level: owned ? owned.level : 1,
      skinId: 0,
      exStar: 0,
    };
  });
  return { hero, power: enemy ? Math.round(arenaPower() * 0.5) : arenaPower() };
}

function ultraState() {
  if (!state.ultra) state.ultra = { scores: {}, gotScoreId: [], bestLv: 0 };
  return state.ultra;
}

function ultraBody() {
  const u = ultraState();
  return {
    score: Object.entries(u.scores).map(([lv, score]) => ({ lv: Number(lv), score })),
    gotScoreId: u.gotScoreId,
    forms: [],
    easyForm: dispFormationBody(false),
    settleTime: nowSec() + 7 * 86400,
  };
}

function ultraEnemyForm() {
  return { form: dispFormationBody(true) };
}

function ultraFight(lv, affixIds) {
  const u = ultraState();
  const level = Math.max(1, Number(lv) || 1);
  const score = level * 100;
  if (!u.scores[level] || u.scores[level] < score) u.scores[level] = score;
  if (level > u.bestLv) u.bestLv = level;
  const changed = newChangeSet();
  grantAsset('GOLD', 100 + level * 20, changed);
  save();
  return { body: { records: [], win: 1, affixId: affixIds || [], score }, changed };
}

function ultraScoreReward() {
  const u = ultraState();
  const changed = newChangeSet();
  const total = Object.values(u.scores).reduce((s, v) => s + v, 0);
  if (total <= 0) return { ok: false, changed };
  grantAsset('GOLD', 500, changed);
  grantAsset('EXP', 50, changed);
  save();
  return { ok: true, changed };
}

function limitedBossPlayerRecord(rank) {
  return {
    playerId: state.player.playerId,
    name: state.player.name,
    avatar: { image: 0, frame: 0 },
    title: 0,
    totalDamage: 0,
    rank: rank || 1,
    guildIdx: 0,
  };
}

function limitedBossBody() {
  const now = nowSec();
  return {
    bossInfo: {
      bossId: 1,
      gridIdx: 320,
      todayStartTs: now - (now % 86400),
      todayEndTs: now - (now % 86400) + 86400,
      leftHp: 100000000,
      maxHp: 100000000,
    },
    highestPlayer: limitedBossPlayerRecord(1),
    lastStrikePlayer: limitedBossPlayerRecord(0),
  };
}

// ---- city war / chip mines -----------------------------------------------
function cityWarState() {
  if (!state.cityWar) state.cityWar = { declared: [], assembleCityId: 0, forts: {}, donated: {} };
  return state.cityWar;
}

function cityFortBody(cityId) {
  const w = cityWarState();
  const f = w.forts[cityId];
  return {
    fort: {
      cityId,
      type: f ? f.type : '',
      process: f && f.process ? f.process : [],
      durability: f ? (f.durability || 0) : 0,
      state: f ? (f.state || 1) : 0,
      effectTime: f ? (f.effectTime || 0) : 0,
    },
    fortStats: f ? [{ type: f.type, startTime: f.startTime || nowSec(), count: 1 }] : [],
    fortFund: 0,
    fundSpeed: 0,
    dailyDonateNum: 0,
  };
}

function buildFort(cityId, type) {
  const w = cityWarState();
  const id = Number(cityId) || 1;
  w.forts[id] = { type: String(type || ''), process: [], durability: 1000, state: 2, effectTime: 0, startTime: nowSec() };
  save();
  return cityFortBody(id);
}

function finishFort(cityId) {
  const w = cityWarState();
  const id = Number(cityId) || 1;
  if (w.forts[id]) w.forts[id].state = 1;
  save();
  return cityFortBody(id);
}

function demolishFort(cityId) {
  const w = cityWarState();
  delete w.forts[Number(cityId) || 1];
  save();
  return cityFortBody(Number(cityId) || 1);
}

function donateFort(cityId, item) {
  const w = cityWarState();
  const id = Number(cityId) || 1;
  const f = w.forts[id];
  const changed = newChangeSet();
  if (!f || !item || !item.itemId) return { body: cityFortBody(id), changed };
  const num = Math.max(1, Number(item.num) || 1);
  if (countOf(item.itemId) < num) return { body: cityFortBody(id), changed };
  grantAsset(item.itemId, -num, changed);
  f.process = f.process || [];
  const row = f.process.find((p) => p.itemId === item.itemId);
  if (row) row.num += num;
  else f.process.push({ itemId: item.itemId, num });
  w.donated[id] = (w.donated[id] || 0) + num;
  save();
  return { body: cityFortBody(id), changed };
}

function declareWar(cityId) {
  const w = cityWarState();
  const id = Number(cityId) || 1;
  if (w.declared.indexOf(id) < 0) w.declared.push(id);
  save();
  return warDeclarationBody();
}

function cancelWar(cityId) {
  const w = cityWarState();
  w.declared = w.declared.filter((id) => id !== Number(cityId));
  save();
  return warDeclarationBody();
}

function setAssembleCity(cityId) {
  const w = cityWarState();
  w.assembleCityId = Number(cityId) || 0;
  save();
  return w.assembleCityId;
}

function warDeclarationBody() {  const w = cityWarState();
  const now = nowSec();
  return {
    declarations: w.declared.map((cityId) => ({ attackGuildIdx: 1, defenceGuildIdx: 0, cityId })),
    startTime: now,
    endTime: now + 86400,
    assembleCityId: w.assembleCityId,
  };
}

const CHIP_MINES = [
  { gridId: 701, color: 0, occupiedNum: 0, positionNum: 6 },
  { gridId: 702, color: 1, occupiedNum: 0, positionNum: 6 },
  { gridId: 703, color: 2, occupiedNum: 0, positionNum: 6 },
];

function chipMineList() {
  return CHIP_MINES.map((m) => Object.assign({}, m));
}

function chipMineRewardInfo() {
  return { myRewardTimes: 0, rewardResetTime: nowSec() + 86400, maxRewardTimes: 3 };
}

function chipMineBody() {
  return {
    occupiedNum: 0,
    positionNum: 6,
    occupiedPositions: [],
    rewardInfo: chipMineRewardInfo(),
    fightTimes: 0,
    maxFightTimes: 5,
  };
}

function chipMineReward() {
  const changed = newChangeSet();
  grantAsset('1级万能芯片', 1, changed);
  save();
  return { rewardInfo: chipMineRewardInfo(), assets: [asset('1级万能芯片', 1)], changed };
}

// ---- arena ---------------------------------------------------------------
// The arena is a ladder: the server hands out a handful of simulated rivals
// whose ranks sit around the player's own, and a challenge either takes the
// rival's rank or leaves the player where they were. The client only replays
// the battle it is given and renders the rank numbers from the response.
const ARENA_BOT_NAMES = ['海狼', '浪里白条', '珊瑚船长', '咸鱼王', '深海之影', '贝壳老六'];

function arenaState() {
  if (!state.arena) {
    state.arena = {
      point: 1000,
      rank: 1000,
      dailyTimes: 0,
      gotBonusRank: [],
      bonusEndTime: 0,
      nextPointTime: 0,
      bots: [],
      reports: [],
      refreshTime: 0,
    };
  }
  const a = state.arena;
  a.reports = a.reports || [];
  a.bots = a.bots || [];
  return a;
}

function arenaPower() {
  let p = state.player.power || 0;
  if (!p) {
    for (const id of Object.keys(state.heroes)) {
      const h = displayHero(id);
      if (h) p += h.power;
    }
  }
  return p || 100;
}

function arenaBot(index, rankNo, power) {
  return {
    rankNo,
    nickname: ARENA_BOT_NAMES[index % ARENA_BOT_NAMES.length],
    guildIdx: 0,
    power,
    id: 900000 + index,
    avatar: { image: index % 6, frame: 0 },
    playerLevel: Math.max(1, state.player.level - (index % 3)),
    title: 0,
  };
}

function arenaMyself() {
  const a = arenaState();
  return {
    rankNo: a.rank,
    nickname: state.player.name,
    guildIdx: 0,
    power: arenaPower(),
    id: state.player.playerId,
    avatar: { image: 0, frame: 0 },
    playerLevel: state.player.level,
    title: 0,
  };
}

// Three rivals just above the player, regenerated whenever they are refreshed
// or another day starts.
function arenaRollBots() {
  const a = arenaState();
  const base = Math.max(1, a.rank - 1);
  const mine = arenaPower();
  a.bots = [0, 1, 2].map((i) => {
    const rankNo = Math.max(1, base - i);
    const mul = 0.7 + i * 0.25 + Math.random() * 0.3;
    return arenaBot(i, rankNo, Math.round(mine * mul) + 20);
  });
  a.refreshTime = nowSec() + 4 * 3600;
}

function arenaInfo() {
  const a = arenaState();
  if (!a.bots.length) arenaRollBots();
  if (!a.bonusEndTime) a.bonusEndTime = nowSec() + 7 * 86400;
  if (!a.nextPointTime) a.nextPointTime = nowSec() + 3600;
  const top3 = [0, 1, 2].map((i) => arenaBot(i + 3, i + 1, 100000 - i * 20000));
  return {
    challenges: a.bots,
    myself: arenaMyself(),
    formation: state.formation.map((f) => ({ heroId: f.heroId, pos: { x: f.pos.x, y: f.pos.y } })),
    arenaPoint: a.point,
    nextPointTime: a.nextPointTime,
    topBonusRank: a.rank,
    bonusEndTime: a.bonusEndTime,
    gotBonusRank: a.gotBonusRank,
    top3,
    dailyChallengeTimes: a.dailyTimes,
  };
}

function arenaRefresh() {
  const a = arenaState();
  arenaRollBots();
  save();
  return { challenges: a.bots, myself: arenaMyself() };
}

function arenaBattle(bot) {
  ensureStarterHero();
  let ids = state.formation.map((f) => f.heroId).filter((id) => state.heroes[id]);
  if (!ids.length) ids = Object.keys(state.heroes).slice(0, 6);
  const leftTeam = teamFromHeroes(ids, 'left', 1);
  // Give the rival a team built from the same hero pool, scaled to its power.
  const pool = HERO_LIST.map((h) => h.id);
  const enemyIds = [];
  for (let i = 0; i < 3 && pool.length; i++) enemyIds.push(pool[Math.floor(Math.random() * pool.length)]);
  const rightTeam = teamFromHeroes(enemyIds, 'right', 0.5, true);
  rightTeam.power = bot.power;
  return {
    randomSeed: Math.floor(Math.random() * 1e6),
    battleType: 2, // BT_ARENA
    limitSeconds: 90,
    mainlineStage: state.player.mainlineStage,
    skill: { attackDamage: 1, attackFreq: 0, attackItemId: '', incAttackFrequency: 0 },
    leftPlayer: { nickname: state.player.name, avatar: { image: 0, frame: 0 } },
    rightPlayer: { nickname: bot.nickname, avatar: bot.avatar },
    leftTeam,
    rightTeams: [rightTeam],
  };
}

function arenaChallenge(reqBody) {
  const a = arenaState();
  const rankNo = Number((reqBody && reqBody.rank) || 0);
  const challengeId = Number((reqBody && reqBody.challengeId) || 0);
  const bot = a.bots.find((b) => b.rankNo === rankNo)
    || a.bots.find((b) => b.id === challengeId)
    || a.bots[0];
  const changed = newChangeSet();
  if (!bot) {
    return { body: { oldRankNo: a.rank, rankNo: a.rank, isWin: false, reportId: 0, isChange: false, newEnemy: [] } };
  }
  a.dailyTimes += 1;
  a.nextPointTime = a.nextPointTime || nowSec() + 3600;
  // Beat rivals whose power is below the player's team; small upsets happen.
  const win = arenaPower() >= bot.power * (0.9 + Math.random() * 0.2);
  const oldRank = a.rank;
  if (win) {
    // Take the rival's rank and push it one slot down.
    const taken = bot.rankNo;
    bot.rankNo = Math.min(oldRank, taken + 1);
    a.rank = taken;
    grantAsset('ARENA_POINT', 10, changed);
  } else {
    grantAsset('ARENA_POINT', 5, changed);
  }
  a.reports.unshift({
    oldRank,
    rank: a.rank,
    nickname: bot.nickname,
    power: bot.power,
    reportId: Date.now(),
    fightTime: nowSec(),
    isWin: win,
    isRead: false,
    isAttack: true,
    avatar: bot.avatar,
  });
  a.reports = a.reports.slice(0, 20);
  save();
  return {
    body: {
      oldRankNo: oldRank,
      rankNo: a.rank,
      isWin: win,
      reportId: Date.now(),
      initialData: arenaBattle(bot),
      isChange: oldRank !== a.rank,
      newEnemy: a.bots,
    },
    changed,
  };
}

// Sweep: no replay, resolve several battles at once.
function arenaSweep() {
  const a = arenaState();
  const changed = newChangeSet();
  let wins = 0;
  for (const bot of a.bots.slice()) {
    if (arenaPower() >= bot.power) {
      wins += 1;
      a.rank = Math.max(1, Math.min(a.rank, bot.rankNo));
      bot.rankNo = a.rank + 1;
    }
  }
  if (wins) grantAsset('ARENA_POINT', 5 * wins, changed);
  a.dailyTimes += 1;
  save();
  return { body: { oldRankNo: a.rank, rankNo: a.rank, isWin: wins > 0, isChange: wins > 0 }, changed };
}

function arenaFormation() {
  const hero = state.formation.map((f) => {
    const h = displayHero(f.heroId);
    return h ? { pos: { x: f.pos.x, y: f.pos.y }, hero: h } : null;
  }).filter(Boolean);
  return { hero, pet: null };
}

function arenaReports() {
  return { reports: arenaState().reports };
}

// ---- charges (local only, no payment) ------------------------------------
const ChargeById = new Map((TABLES.ChargeCfg || []).map((r) => [String(r.chargeId), r]));
const CurrencyPackById = new Map((TABLES.CurrencyPackCfg || []).map((r) => [Number(r.packId), r]));
const CouponShopById = new Map((TABLES.CouponShopCfg || []).map((r) => [Number(r.packId), r]));

function chargeState() {
  if (!state.charge) state.charge = { firstPacks: [] };
  if (!Array.isArray(state.charge.firstPacks)) state.charge.firstPacks = [];
  return state.charge;
}

// The diamond shop asks the server for a pay order before opening the
// platform payment sheet (`EWorldPayOrderIdRequest`). On this local server the
// order is considered already paid: the configured pack is credited straight
// away and the normal `SCEWorldOrderDelivery` push is sent back. The shop's
// labels and prices are untouched; only the payment step is skipped.
function grantCharge(chargeId) {
  const changed = newChangeSet();
  const assets = [];
  const orderNo = 'LOCAL' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  const cfg = ChargeById.get(String(chargeId || ''));
  if (!cfg) return { ok: false, orderNo, assets, changed, price: 0, module: '' };
  const moduleId = Number(cfg.moduleId) || 0;
  let pack = null;
  if (cfg.module === '钻石直充') pack = CurrencyPackById.get(moduleId);
  else if (cfg.module === '点券直购') pack = CouponShopById.get(moduleId >= 100 ? moduleId - 100 : moduleId);
  if (pack) {
    const key = cfg.module + ':' + pack.packId;
    const cs = chargeState();
    const first = !cs.firstPacks.includes(key);
    const grants = [];
    const base = pack.giveCurrency || pack.giveItem;
    if (Array.isArray(base) && base.length >= 2) grants.push(base);
    const bonus = first ? (pack.firstSend || pack.extraSend) : pack.extraSend;
    if (Array.isArray(bonus) && bonus.length >= 2 && Number(bonus[1]) > 0) grants.push(bonus);
    for (const [id, num] of grants) {
      const n = Number(num) || 0;
      if (!id || !n) continue;
      grantAsset(id, n, changed);
      assets.push(asset(id, n));
    }
    if (first) cs.firstPacks.push(key);
  }
  const price = Number(cfg.price) || 0;
  if (!state.player.paidMoney) state.player.paidMoney = { total: 0, daily: 0, cumTotal: 0 };
  const pm = state.player.paidMoney;
  pm.total = (pm.total || 0) + price;
  pm.daily = (pm.daily || 0) + price;
  pm.cumTotal = (pm.cumTotal || 0) + price;
  save();
  return { ok: true, orderNo, assets, changed, price, module: cfg.module };
}

// ---- common goods purchase (diamonds) ------------------------------------
// Popups such as the worker-order "buy missing goods" dialog and the shop
// send CommonBuyGoodsRequest. Price comes from ItemPriceCfg.rubyPrice per
// unit; resource purchases (gold, stamina, ...) are free here because the
// client only offers them through flows it has already priced locally.
const ItemPriceById = new Map((TABLES.ItemPriceCfg || []).map((r) => [String(r.itemId), Number(r.rubyPrice) || 0]));
const RESOURCE_BY_ENUM = {
  1: 'EXP', 3: 'GOLD', 4: 'RUBY', 5: 'ARENA_POINT', 6: 'LEAGUE_POINT',
  7: 'SNOWBALL_STAMINA', 8: 'DUAL_COMBINE_STAMINA',
};

function buyGoods(goods) {
  const changed = newChangeSet();
  const assets = [];
  const list = Array.isArray(goods) ? goods : [];
  const resolved = [];
  let cost = 0;
  for (const g of list) {
    if (!g) continue;
    const num = Number(g.num) || 0;
    if (num <= 0) continue;
    let id = null;
    let price = 0;
    if (g.itemId) {
      id = String(g.itemId);
      price = ItemPriceById.get(id) || 0;
    } else if (g.resource) {
      id = RESOURCE_BY_ENUM[Number(g.resource)] || null;
    }
    if (!id) continue;
    cost += price * num;
    resolved.push([id, num]);
  }
  if (!resolved.length) return { ok: false, assets, changed, cost: 0 };
  if (cost > 0) {
    if (countOf('RUBY') < cost) return { ok: false, assets, changed, cost };
    grantAsset('RUBY', -cost, changed);
  }
  for (const [id, num] of resolved) {
    grantAsset(id, num, changed);
    assets.push(asset(id, num));
  }
  save();
  return { ok: true, assets, changed, cost };
}

module.exports = {
  state, save, TABLES, ITEM, RESOURCE,
  BuildingUnlockCfg, MainTaskById, ItemCfg, ResourceCfg, GarbageById,
  BuildingUpgradeByType, ProduceByType, PlayerUpgradeCfg,
  buildUpgradeCfg, isResource, assetTypeOf, asset, countOf, grantAsset, grantList,
  canAfford, spendList, itemList, resourceList, newChangeSet, changePushes, addExp,
  taskCfg, taskNeed, taskProgress, mainTaskBody, bumpTask, claimMainTask,
  stormBody, claimStormReward, passStageBody, claimPassStage,
  taskSnapshot, taskChangedSince,
  advanceTaskIfDone, settleBuildings, startBuild, startUpgrade, finishUpgrade,
  buildingProduct, buildingBody, buildingPush, settleFactory, tickFactories, produceQueueCap, findBuilding, waterBuildings,
  waterFloaters, pickFloaters, floaterItemId, nowSec,
  workerOrderBody, orderOfTheDayBody, advEffectBody, finishWorkerOrder, denyWorkerOrder,
  speedUpWorkerOrder, claimOrderDailyReward, grantCharge, buyGoods,
  miniLevelInfo, miniLevelUp, catchFish, fishEncyclopedia, drawFishReward, FISH_ITEM,
  heroCombatAttrs, heroPower, displayHero, allHeroes, formationBody, activeFormationPresets, unlockFormationPreset, recruitHeroes,
  recruitInfoBody, unlockHero, HeroCfg,
  levelUpHero, levelUpHeroSkill, starUpHero, heroPreview, skillAdvanceUp, exchangeHeroFrag, HERO_EXP_ITEM,
  levelUpExclusive, starUpExclusive, activateHeroFate, switchHeroSkin, recruitSpecificHero,
  heroShowSkillReward,
  updatePlayerField, playerAvatar, playerPower, otherPlayerInfo, rankBody,
  leagueInfoBody, leagueRankBody, leagueRefreshRivals, leagueFight, leagueSaveFormation,
  openRankBody, claimOpenRankReward,
  ensureHeroExpSupply,
  ensureDaily, dailyBody, dailyTaskList, dailyEvent, drawDailyTask, DailyActivityRewardCfg,
  drawActivityReward, ensureWeekly,
  weekOrderBody, finishWeekOrder, finishWeekOrderFinal,
  afkBody, drawAfk, upgradeAfkLevel, drawAfkLevelReward, clickGold,
  mailBox, claimMail, deleteMail,
  ensureStarterHero, challengeStage, STARTER_HERO,
  guideBody, updateGuide, triggerGuide,
  arenaInfo, arenaRefresh, arenaChallenge, arenaSweep, arenaFormation, arenaReports,
  equipList, equipBody, heroEquips, equipAttrs, findEquip, startEquipMake,
  speedMakeEquip, pickMadeEquip, putOnEquip, takeOffEquip, replaceEquip,
  enhanceEquip, starUpEquip, decomposeEquip,
  refineEquip, rerollEquipAttrs, saveEquipReroll, previewStarUpEquip, resetEquip,
  badgeList, badgeBody, heroBadges, findBadge, addBadge, putOnBadge, takeOffBadge,
  enhanceBadge, starUpBadge,
  ensureStarterPet, petList, petBody, petAttrs, addPet, levelUpPet, starUpPet, breedPet,
  petFeed, petUpgrade, petUpgradeRequirements,
  plantFarm, harvestFarm, speedUpFarm, setAutoFarming, setBuildingAutoWork,
  applyBuildingSkin, applyBuildingFx, updateEnvSkin,
  antiqueListBody, antiqueRecruit, starUpAntique, activateAntique,
  levelUpAntiqueSuit, levelUpAntiqueMaster,
  achievementBody, claimAchievement,
  shopInfo, buyShopProduct, refreshShop,
  worldCities, worldFleets, worldResFields, worldPirates, worldRadarInfo, radarRewards,
  isFleetBuilding,
  ensureGuild, guildDetail, guildAbstractions, guildMembers, guildMemberSelf,
  renameGuild, setGuildFlag,
  guildTechList, upgradeGuildTech, guildOrderBody, finishGuildOrder,
  setGuildAnnouncement, setGuildMemberTitle, guildWelfareReward,
  appointBody, appointHero, unappointHero, autoAppoint, setAppointPrior,
  cargoShipsBody, cargoShipBody, fillCargoShip, drawShipReward,
  saveFormation, switchFormationHero,
  supplyList, supplyBody, heroSupplies, addSupply, produceSupply, composeSupply,
  putOnSupply, takeOffSupply, takeOffAllSupplies, lockSupply,
  museumBody, museumCasesBody, museumCollect, museumUpgradeCase, museumFinishCase,
  homelandBody, homelandLevelUp, homelandTechUp, homelandShop, buyHomelandShop,
  homelandPut, homelandRemove, homelandPutHero, homelandFinishTask, homelandVisit,
  museumExhibit, museumUpgradeExhibition, museumUpgradeKeyword,
  museumStartExplore, museumCompleteExplore, museumReward,
  buildBattle, trialInfo, trialChallenge, trialSweep,
  heroRaidChallenge, challengeWorldBoss, worldBossState,
  tradeBody, tradeBuy, tradeSell, tradeMove, tradeSpeed, tradeCity, upgradeTradeCargo, tradeGotTask,
  expeditionBody, expeditionChallenge, expeditionSweep, expeditionChooseBuff,
  expeditionFinalReward,
  heroChips, putOnChip, takeOffChip, upgradeChip, decomposeChips, openChipChest,
  dispFormationBody, ultraBody, ultraEnemyForm, ultraFight, ultraScoreReward,
  limitedBossBody, limitedBossPlayerRecord,
  cityFortBody, buildFort, finishFort, demolishFort, donateFort,
  declareWar, cancelWar, setAssembleCity, warDeclarationBody,
  chipMineList, chipMineBody, chipMineReward,
};
