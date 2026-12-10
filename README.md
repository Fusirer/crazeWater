# wx2ea 本地假服务器

本仓库包含游戏客户端 `client/`（Cocos 3.8.3，含本地运行补丁）和为它编写的本地后端，让游戏在微信开发者工具里绕过官方登录、离线可玩。**只用于本机自娱，不连接官方服务器，不涉及真实账号和充值。**

> 仓库范围：客户端工程、`wx2ea-chunks-modules/`（从客户端 bundle 拆出的 System.register 模块）和假服务器源码都在这里；**不包含**模拟器缓存 `gamecaches/`、下载镜像 `asset-cache/`、存档 `save*.json` 和日志——这些是运行时产物，每台机器自行生成。


## 目录

| 文件 | 作用 |
| --- | --- |
| `client/` | 游戏客户端工程，用微信开发者工具打开这个目录 |
| `wx2ea-chunks-modules/` | 从客户端 bundle 拆出的模块，`loader.js` 默认会在这里找（也可用 `MODDIR` 指定） |
| `server.js` | 传输层：加载游戏自己的 `ProtocolCodec` / `proto-bundle`，线格式与客户端逐字节一致；处理登录、Ack/Nack、ping、请求分发 |
| `game.js` | 玩法层：全部由游戏配置表驱动，状态存 `save.json` |
| `config.js` | 从开发者工具模拟器缓存里读 668 张配置表 |
| `loader.js` | 极简 `System.register` 加载器，让 Node 能直接跑游戏的 chunks 模块 |
| `asset-proxy.js` | 远程资源 CDN 的本地镜像（客户端 `assets.server` 指向它可绕过开发者工具的下载失败） |
| `test-flow.js` | 协议级全流程测试（登录 + 50 个管线请求 + 拾取/主线/建造/钓鱼/招募/邮件/挂机/日常/战斗） |
| `shot2.ps1` / `wins.ps1` / `click.ps1` | 截图与窗口工具（`cap.ps1` 定点截屏、`move.ps1`/`show.ps1`/`top.ps1` 摆正窗口、`wins2.ps1` 列句柄） |

## 启动

```bash
cd wx2ea-fake-server
node server.js            # 端口 10101(游戏) / 10102(WS 日志) / 10103(HTTP 日志)
```

客户端断开后大约 10 秒会自动重连，不需要重编译。

## 客户端

1. 用微信开发者工具打开仓库里的 `client/` 目录；
2. 「本地设置」勾选「不校验合法域名」；
3. 先启动 `node server.js`，再点「编译」。

远程资源（英雄模型、战斗包等）由 `asset-proxy.js` 从官方 CDN 镜像到本机，首次加载对应界面时会下载并缓存。

## 重置进度

```bash
rm save.json seq.json
```

`save.json` 是玩家状态，`seq.json` 是收包序号。删了序号后客户端重连会自动对齐（服务端收到 Nack 会回退游标）。

## 测试

测试实例用独立端口和存档，**不要和线上实例共用 seq**：

```bash
PORT=10111 SEQ_FILE=seq-test.json SAVE_FILE=save-test.json TAP_HTTP_PORT=10113 TAP_WS_PORT=10112 node server.js
node test-flow.js         # 默认连 ws://127.0.0.1:10111/ws
```

## 已实现的玩法

- 海面垃圾拾取 / 自动再生（16 个浮标、10 秒补一个，木材/塑料每块 10–15 个）
- 主线任务链（拥有资源 / 升级建筑 / 生产物品 / 关卡进度），进度推导与领奖
- 建筑：建造、升级、加速、完工、产物累积与收取；工厂生产
- 主线战斗（服务端下发 `BattleInitialData`，客户端本地重放）与首通奖励（金币/经验，每 5 关一张抽卡券）
- 钓鱼、潜水、打捞等级与升级；鱼的图鉴阶段奖励
- 英雄招募、属性计算、上阵编队
- 英雄成长：升级（英雄经验）、升星、技能进阶、碎片兑换、专武升级/升星、命格激活、皮肤切换；英雄预览
- 装备：装备工厂打造（`BuildingEquipMakeCfg`/`EquipMakeLibCfg`）、穿戴、强化、升星、分解；装备属性按 `EquipAttrCfg` 的 基础值 + 成长值×等级 计算并计入英雄属性与战力
- 装备洗炼：精炼等级、随机属性（`EquipRandomAttrLibCfg` + `AdditionAttrOverviewCfg` → EnhanceAttr）、锁定重铸、保存/放弃、重置返还
- 徽章：获得、穿戴（4 槽）、强化、升星；属性来自 `HeroBadgeAttrCfg`
- 海兽：初始海兽、升级、升星、培育；属性来自 `PetBaseCfg`/`PetLevelCfg`
- 海兽进阶：投喂进度（`PetFeedAttrCfg`）、进阶等级（`PetAdvancedCfg`）、培育室/战备室建筑数据
- 藏品（博物馆）：招募、升星、套装升级、鉴赏等级；数据来自 `AntiqueBaseCfg`/`AntiqueStarCfg`
- 竞技场：3 名对手、刷新、挑战（含战斗回放）、扫荡、战报、排名与竞技场积分
- 天梯（League）：段位/积分、排行榜、对手刷新、逐队战报、阵容保存
- 海兽补给（拼图件）：生产、3 合 1 升阶、穿戴/卸下/锁定
- 博物馆：展柜升级/展示藏品/人气与收益、探索派遣与完成
- 家园（Homeland）：等级、楼层解锁、科技、家具商店、摆放/移除摆件、英雄驻留、清洁任务与奖励
- 农田：种植（`FarmlandPlantCfg`）、成熟收取、加速
- 居民需求（`WorkerOrderCfg`）：严格 3 位居民（客户端世界里只有 `Worker1/2/3` 三种身体，按 `workerId%3` 选），首次登录时按日期种子抽 3 人并永久固定，保证名字、头像、身体都不重复；订单槽位固定为 1/2/3（客户端拿 `index` 当世界站位，`(index-1)%4`，超过 4 个就会重叠），完成/拒绝后同一居民在原槽位继续下单；需求数量随等级增长（首档 90 秒产品 3 件起，慢速产品更少），12/20 级后出现 2/3 种物品组合单；完成消耗物品发放 EXP/金币，每日 6/12/18/24/30/40 单里程碑奖励（`OrderDailyRewardCfg`）
- 钻石商城 / 点券商城（本地免费）：`钻石直充`、`点券直购` 的 `EWorldPayOrderIdRequest` 由服务端直接记成已支付，立即发放 `CurrencyPackCfg`/`CouponShopCfg` 对应档位（首购含首充赠送，之后为常规额外赠送）并推送 `SCEWorldOrderDelivery`；客户端跳过微信支付面板，界面文字与价格不变
- 通用购买（`CommonBuyGoodsRequest`）：商店/“购买缺失物品”弹窗按 `ItemPriceCfg.rubyPrice × 数量` 扣 RUBY 并发货，返回 `CommonBuyGoodsResponse.reward.asset`；居民订单缺材料时的购买按钮走这条
- 工厂：生产队列（`制造位上限`=6）、到点自动移入 `factory.finishedProducts` 并每 2 秒推送、领取、自动生产设置/购买、取消、加速
- 世界地图：97 座城市（`CityCfg`）、己方舰队、资源点、海盗、雷达事件（随机/固定）、资源产出
- 公会（本机单人联盟）：公会信息、成员、修改名称/旗帜/公告、科技升级（`GuildTechCfg`）、公会订单（`GuildOrderCfg`）、每日福利
- 周订单（`WeekOrderRwdCfg`）：订单提交、随机奖励、最终奖励
- 日常/周活跃：任务、活跃点里程碑奖励（`DailyActivityRewardCfg`/`WeeklyActivityRewardCfg`）
- 赛季/周活动信息、月卡、环境皮肤、计数器、限时券等面板占位数据
- 英雄任命（4 个岗位）、编队保存（`SaveFormationRequest` 持久化）
- 英雄芯片（`SmallChipCfg`）：穿戴/卸下/升级/分解、芯片宝箱
- 试炼塔（`TrialRaid*`）、英雄副本（`HeroRaidChallenge`）、世界 BOSS 挑战（伤害累计）、远征（`Expedition*` 含增益选择与通关奖励）
- 贸易（`TradeGoodsCfg`）：买货、跨城卖货、货船移动/加速、城市货架、货船升级、贸易任务
- 玩家资料：改名、头像/头像框/称号/聊天框、他人主页、排行榜
- 挂机：收益领取、挂机等级升级与等级奖励、点金
- 邮件（欢迎信带启动物资、蓝装材料与万能芯片、英雄经验）、挂机收益、日常任务
- 锦标赛（Tournament）：基础信息与赛程占位；战斗通行证（`BattlePass`）分数/结束时间
- 建筑皮肤 / 移动特效 / 连杀特效、环境皮肤、自动工作开关

## 还没做

- 联盟战/锦标赛完整赛制（竞猜、投注、分组淘汰）、组队匹配（MatchMaking）、聊天/私聊
- 节假日限时活动（五一、感恩节、端午、国庆、联动等）的独立活动数据
- 世界场景需要远程资源包（world_map 等），模拟器缓存里没有，离线时可能不渲染
- 海兽模型（`sea_pet/*`）同样是远程资源，离线时海兽本体可能不显示（已加客户端判空，不再报错）
- 具体请求未覆盖时统一回 `OkResponse` 或 schema 深默认值（空列表），不会让客户端失步

## 已知数据坑

- 登录必须带 `playerInfo.vip.vipLevel >= 1`：`VipUtil.effect()` 直接 `levelCfg(vipLevel).effects`，`VipLevelCfg` 没有 0 级，0 会让工厂面板 `_maxStockNum()` 崩掉（这就是「切鱼厂界面创建异常」的真正原因）。
- 工厂的成品必须从 `factoryQ` 挪到 `finishedProducts`：面板的“可领取”托盘只读后者，留在队列里既拿不出来又永久占满 6 个制造位；服务端 `tickFactories()` 每 2 秒结算并推送 `SCUpdateWaterBuilding`，客户端登录时也会自动批量领取。
- 建筑面板无判空读 `building.factory/petServe/petBreed/farm/supply`，所以这类建筑必须始终带子对象（见 `buildingBody`）。
- 主线「累计居民需求」只能靠完成居民订单推进：`OnWaterResponse.workerOrder` 为空时客户端不会自己生成需求，任务就卡死。订单里的 `requirements[].id` 必须是 `WorkerOrderCfg` 里存在的物品，`workerId`/`textId` 也必须在 `WorkerBaseCfg`/`WorkerOrderTextCfg`（特殊单是 `WorkerSpecOrderCfg.times`）里，否则面板渲染会崩。
- 居民只有“三个人”是客户端硬限制：世界模型只有 `buildingOther/worker/Worker1..3`（`calcWorkerResId = workerId % 3 + 1`），且 `OrderWorkerManager` 用 `index` 算站位 `c[(index-1)%4]`（4 个点）。所以同时最多 3 位居民、槽位必须用 1/2/3，否则会出现“数据三个人、画面五个”以及站位重叠。服务端 `rosterForDay` 现在保证 3 位居民的名字不重复、`id % 3` 互不相同；订单槽位固定 1/2/3。
- 居民头像：客户端 `WorkerOrderUtil.getWorkerIcon` 用 `calcWorkerResId`（`workerId % 3 + 1`）映射 `worker_001/002/019`，这个余数同时也是海岛上的身体模型 `Worker1..3`。所以头像必须跟着身体走，面板里的人和岛上站着的人才是同一张脸。服务端名单保证 3 位居民的 `id % 3` 互不相同（旧档若有两个同余数会重抽一次），名字也不会重复。
- 玩家等级/经验：`PlayerUpgradeCfg.costExp` 是**升到该级所需经验**（`PlayerLvUpPop` 显示 `playerInfo.exp / playerLvCfg(level+1).costExp`），经验每级清零、余量带到下一级。旧代码把它当累计值比较，1834 点经验被算成 13 级，于是 37 个建筑一次性全解锁。现在 `game.js` 用 `LEVEL_COST`+`levelFromTotalExp` 每级扣减，存档带 `levelModel: 2` 标记只迁移一次；`resources.EXP` 与 `playerInfo.exp` 保持同一个数。
- 建筑计时器必须每个字段都发：protobuf 解码时缺省字段是 `undefined`，`BuildingModel.updateBuildTime` 会把它存进模型，`BuildingHud._refreshTime` 用它做减法就得到 `NaN秒`，而且永远到不了 0（建筑一直不完工）。所以 `buildingBody` 现在总是输出 `buildStartTime/buildFinishTime`（没有就给 0）。
- 建造/升级/完工的推送要在响应**之前**发：`BuildUtil` 的回调会立刻读模型快照来显示倒计时（`showBuildingHud`），`finishUpgradeRequest` 的回调还会读 `unlockBuildCfg`/`buildUpgradeCfg(...,level)`——推送晚到就会快照到 `undefined`（NaN 秒），或者 `level` 还是 0 导致 `buildUpgradeCfg(type,0)` 为 null、`showEffectFly` 抛 `Cannot read property 'reward' of null`。`server.js` 支持 `prePushes`，这四个建筑请求都用它。
- 英雄详情必须有 `skillLevels`：`DisplayHero.skillLevels` 是每个技能槽的等级数组（客户端按 `starCfg(star).maxSkillLevel[t]` 判上限、按 `HeroSkillUpCfg.quality_level` 取升级消耗）。之前一直发空数组，`isSkillLevelUp` 读到 `skillLevels[t] === undefined`，`undefined + 1` 拼出 `BLUE_NaN` 去查表 → `HeroDetail` 创建时 `costArr of null` 崩溃，点击英雄卡片没有属性面板、也升不了级。现在默认 `[1,1,1,1,1]`，并实现了 `HeroSkillLevelUpRequest{heroId,skillIdx}`（按星级的 `maxSkillLevel` 封顶、按 `HeroSkillUpCfg.costArr` 扣材料、推 `SCUpdateHero`）。
- 十连的“重复英雄”显示：奖励 VO 必须用 `ItemVO.createHero(英雄id, num)` 构造（客户端补丁 #17）。服务端 `frag.asset[0].id` 是英雄 id（`heroFragReturn` 要求），如果按道具 id 去 `ItemVO.create`，查不到配置会落到 `quality="white"`，而 `ColorViewCfg` 只有大写 `WHITE`，`blackBgColor` 返回 null → 新英雄弹窗关掉后 `_showNextReward` 抛错、后续动画全部卡住、也点不出去。新英雄弹窗里的角色模型是远程 spine（本地 `gamecaches` 没有 hero 模型包），所以立绘位置会是空的，但流程正常。
- 招募的 `way` 是 `RecruitWay` 枚举，不是连抽数量：`1 FREE / 2 SINGLE / 3 BATCH_10 / 4 BATCH_50 / 5 ADV`（旧测试用 10/50 也兼容）。之前服务端按 `way===10/50` 判断，客户端发 `way:3`（十连）只算 1 抽、而且从来不扣券。现在每次抽卡按 `count` 扣 `抽卡券`（英雄）/`藏品券`（藏品），FREE 和 ADV 各抽 1 次但免费；新号默认带 10 张抽卡券 + 10 张藏品券。
- 重复英雄的碎片包 `frag.asset[0].id` 必须是**英雄 id**，不是碎片道具 id：客户端 `HeroRecruitPop._showCompTrans` 会调 `HeroUtil.heroFragReturn(rewardVo.id)`，而它内部是 `heroCfg(id).heroFrag`——传道具 id 会 `Cannot read property 'heroFrag' of null`，十连的“转碎片”动画停住。服务端现在发 `{asset:[{id: 英雄id, num: heroFrag}]}` 作为展示数据，真正入包的是 `<英雄id>碎片`（没有该道具才退回万能碎片）。test-flow 两端都断言了。
- 招募动画里的 `ui_common/eff_ui_title_get` 是远程 spine，本地实例化会抛 `_iN$t of undefined`，只是“获得”标题特效不播，奖励列表和流程不受影响；`ui_recruit/heroRecruit` 在本地缓存里有，抽卡动作本身可以播。
- 招募奖励里的 `frag`/`reward` 不能是空资产包：客户端 `RecruitUtil.buildHeroRecruitRewardVoList` 用 `null != e[t].frag` 判断“是不是重复英雄”，是就走 `frag.asset[0].id`。服务端原来给新英雄也塞了 `{asset: []}`，于是 `HeroRecruitPop` 创建时抛 `Cannot read property 'id' of undefined`，弹窗半创建还留着模态遮罩——表现就是招募界面点什么都不响应。现在新英雄/新藏品不写 `frag`/`reward`（只给 `heroId`/`antiqueId` + `trans=false`），重复的才带碎片包；客户端也加了 `frag.asset && frag.asset.length` 的兜底。test-flow 会断言「有 frag 必有 asset，无 frag 则 trans=false」。
- `playerInfo.worldId` 必须编码赛季：客户端 `WorldIdRule.getSeason() = floor(worldId / 1e6) % 1000`，而所有赛季表都从 1 开始。之前登录发 `worldId: 1` 等于“赛季 0”，`SeasonUtil.seasonTasks()` 找不到当前赛季就返回 `undefined`——招募界面 `_refreshTask` 的 `i.find(...)` 直接崩（`Cannot read property 'find' of undefined`），公会科技、装备打造、节日活动等按赛季取表的系统同样会拿到空列表。现在 `loginResponse` 发 `worldId: 1000001`（赛季 1、序号 1），和服务器自己按 `season === 1` 过滤的订单/日常表一致；test-flow 加了 `worldId -> season >= 1` 断言。
- 重连后拖地图报 `isForceHide of undefined`：`WaterModel.initData()` 每次 `OnWaterResponse` 都先 `reset()`，把「已解锁未建造」的 0 级影子模型一起清掉；正常进场景时 `refreshUnlockBuilding()` 会补回来，但断线重连是「相同场景」不会重建场景，海面上的影子建筑对象和 `BuildUpHud` 还在，按格子查模型就拿到 `undefined`，拖动地图时 `BuildUpHud._refreshShowState` 崩。客户端已让 `initData` 在重建实有建筑后调用 `_rebuildShadowModels()`（不发 `ON_WATER_BUILDING_UNLOCK`），并给 `_refreshShowState` 加了空值保护。
- `OnWaterResponse.adv` 不能省：客户端 `WaterModel.initData` 用它建 `advEffectData`，招募界面 `RecruitView._updateAdBtn` 第一行就是 `advEffectData(RECRUIT_HERO).gotTimes`，没有保护——缺了这个数组，打开招募就是 `Cannot read property 'gotTimes' of undefined`、界面直接创建失败。服务端现在按 `AdvEffectCfg` 的每一行发 `{id, gotTimes:0, reward:false}`（`DispAdvEffect` 的三个字段在 proto 里都是 required，少一个客户端解码会直接丢包）。
- 新英雄/新皮肤弹窗离线会卡死：`NewHeroPop`/`NewSkinPop` 打开时加载 `ui_effect_newhero/NewHeroAnim`，这个 prefab 在本地 cache 里有，但它引用的 `sp.Skeleton` 骨架数据是远程资源，`res.instantiate` 会抛 `SkeletonInstance is not a constructor`。入口动画播不出来还是小事——`_showAnim()` 同时负责 1 秒后切状态、播转场并在结束时派发 `EXECUTE_GUIDE_SCRIPT_FINISH`，不派发就会把引导脚本（TriggerGuide 8 = HeroAppointView）永远挂在“等待完成”，画面表现为指挥/英雄界面卡死。客户端已给两处 `_loadAnim` 加 try/catch + `_showAnimFallback()`（无入场动画但流程照常走完）。
- 物品数量归零要显式推送 `num: 0`：客户端 `ItemModel.updateOneItem` 只合并推送里的条目，物品用完从 `state.items` 消失后如果不再出现在 `SCUpdateItem` 里，客户端会一直以为自己还有材料——居民订单会因此点“满足TA”毫无反应（客户端判定够材料、服务端判定不够，静默失败）。`changePushes` 现在给本回合减少到 0 的物品补一条 `{itemId, num: 0}`。
- 钻石购买回调会崩：客户端 `AllActivityModel._firstCurrency` 只有在收到 `SCAllActivity` 时才初始化，而本地服务器从不发这个推送，于是 `CurrencyItem` 购买回调里的 `_firstCurrency.push` 抛 `Cannot read property 'push' of undefined`——钻石其实已到账，但奖励弹窗/刷新被中断。客户端补丁 #13 把构造函数默认值改成 `[]` 并在赋值处加 `|| []`；改完需要点一次开发者工具的「编译」。
- 通用购买之前没有处理：`CommonBuyGoodsRequest` 未覆盖时回 `OkResponse`，商店和居民订单的“购买缺失物品”会扣不了钻石也拿不到货。现在 `game.js buyGoods()` 按 `ItemPriceCfg.rubyPrice × num` 扣 RUBY、发货并推送 `SCUpdateItem/SCUpdateResource`。
- 订单难度要跟产出能力匹配：早期只应要「已建工厂 + 当前等级解锁 + 生产时间 ≤ 120×等级秒」的物品（否则 3 级玩家会被要求交 5 桶鱼油：每桶 50 鱼 + 30 玻璃、1380 秒）；数量再按生产时间分档，快速产品成批要，慢速产品少量要。
- 钻石商城的支付回调走推送而不是响应：服务端处理 `EWorldPayOrderIdRequest` 后必须再推 `SCEWorldOrderDelivery{orderNo,productId,reward:{assetPackage:{asset:[...]}}}`，客户端 `ModelManager` 收到后派发 `ON_PAY_ORDER_FINISH` 才会执行购买回调；只回响应的话界面会一直等支付。`SCEWorldOrderDelivery.reward` 是 `DispRewardPackage`（字段 `assetPackage`），和 `GotRewardResponse.reward`（直接 `asset[]`）不是一个结构。
- `loader.js` 的 chunk 目录会跟随桌面整理被移动，已按 `MODDIR` → 桌面 → `01_项目代码/逆向分析` → 服务器同级目录 的顺序自动查找。
