import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  BUILD_VERSION,
  DEFAULT_INVENTORY,
  REGIONS,
  SHOP_ITEMS,
  captureChance,
  captureEligibility,
  claimOnce,
  createIndividual,
  expNeeded as coreExpNeeded,
  extractionGain,
  migrateSave,
  potentialDamageMultiplier,
  potentialEnergyCost,
} from "./build40-core.js?v=402";

const $ = (s) => document.querySelector(s),
  ui = {
    loading: $("#loading"),
    loadText: $("#loadText"),
    home: $("#home"),
    select: $("#select"),
    result: $("#result"),
    reward: $("#reward"),
    pokedex: $("#pokedex"),
    pokedexGrid: $("#pokedexGrid"),
    worldScreen: $("#worldScreen"),
    worldCanvas: $("#worldCanvas"),
    bagScreen: $("#bagScreen"),
    bagTabs: $("#bagTabs"),
    bagContent: $("#bagContent"),
    profileScreen: $("#profileScreen"),
    profileName: $("#profileName"),
    profileMeta: $("#profileMeta"),
    profileExpBar: $("#profileExpBar"),
    profileExpText: $("#profileExpText"),
    profileStats: $("#profileStats"),
    profileTraining: $("#profileTraining"),
    profileSkills: $("#profileSkills"),
    shopScreen: $("#shopScreen"),
    saveScreen: $("#saveScreen"),
    saveSlots: $("#saveSlots"),
    manualScreen: $("#manualScreen"),
    manualGrid: $("#manualGrid"),
    shopTabs: $("#shopTabs"),
    shopGrid: $("#shopGrid"),
    battleUi: $("#battleUi"),
    roster: $("#roster"),
    rosterNav: $("#rosterNav"),
    rosterPage: $("#rosterPage"),
    rosterPrev: $("#rosterPrev"),
    rosterNext: $("#rosterNext"),
    transformAction: $("#transformAction"),
    captureActions: $("#captureActions"),
    lootToast: $("#lootToast"),
    chestOpen: $("#chestOpen"),
    chestSkip: $("#chestSkip"),
    moves: $("#moves"),
    bench: $("#bench"),
    message: $("#messageText"),
    effect: $("#effectText"),
    log: $("#battleLog"),
    pName: $("#playerName"),
    eName: $("#enemyName"),
    pType: $("#playerType"),
    eType: $("#enemyType"),
    pHp: $("#playerHp"),
    eHp: $("#enemyHp"),
    pHpText: $("#playerHpText"),
    eHpText: $("#enemyHpText"),
    pEnergy: $("#playerEnergy"),
    eEnergy: $("#enemyEnergy"),
    pStatus: $("#playerStatus"),
    eStatus: $("#enemyStatus"),
    round: $("#round"),
    arena: $("#arenaName"),
    battleCount: $("#battleCount"),
    pickHint: $("#pickHint"),
    teamTitle: $("#teamTitle"),
    confirm: $("#confirmTeam"),
    tutorial: $("#tutorial"),
    tutorialTitle: $("#tutorialTitle"),
    tutorialText: $("#tutorialText"),
    resultTitle: $("#resultTitle"),
    resultKicker: $("#resultKicker"),
    resultText: $("#resultText"),
    stats: $("#stats"),
    next: $("#nextBattle"),
    rewardChoices: $("#rewardChoices"),
    levelSummary: $("#levelSummary"),
    evolutionOverlay: $("#evolutionOverlay"),
    evolutionStone: $("#evolutionStone"),
    evolutionTitle: $("#evolutionTitle"),
    evolutionText: $("#evolutionText"),
    miniReward: $("#miniReward"),
    miniRewardChoices: $("#miniRewardChoices"),
    miniRewardKicker: $("#miniRewardKicker"),
    miniRewardTitle: $("#miniRewardTitle"),
    miniRewardText: $("#miniRewardText"),
    worldEvent: $("#worldEvent"),
    worldEventKicker: $("#worldEventKicker"),
    worldEventTitle: $("#worldEventTitle"),
    worldEventText: $("#worldEventText"),
    worldEventChoices: $("#worldEventChoices"),
    flash: $("#flash"),
  };
const FAST_MODE = new URLSearchParams(location.search).has("fast");
const ROSTER_QA = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("rosterQA");
const TRANSFORM_QA = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? new URLSearchParams(location.search).get("transformQA")
  : null;
const MODEL_QA = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? new URLSearchParams(location.search).get("modelQA")
  : null;
const REWARD_QA = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("rewardQA");
const SHOP_QA = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("shopQA");
const BUILD40_QA = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? new URLSearchParams(location.search).get("build40QA")
  : null;
const ENERGY_MAX = 200;
let animationSpeed = 1;
let gamePaused = false;
let skipAnimations = false;
let activeTime = 0;
let previewMoveIndex = -1;
let lastDamageCalculation = "";

const TYPES = {
  电: { color: 0xffdf25, strong: ["水"], weak: ["草"] },
  火: { color: 0xff572c, strong: ["草"], weak: ["水"] },
  草: { color: 0x55dc72, strong: ["水"], weak: ["火"] },
  水: { color: 0x45bfff, strong: ["火"], weak: ["草", "电"] },
  幽灵: { color: 0xbc6cff, strong: ["幽灵"], weak: [] },
  格斗: { color: 0xff9d48, strong: [], weak: [] },
  超能: { color: 0xff6fae, strong: ["格斗"], weak: ["幽灵", "恶"] },
  龙: { color: 0x8f7cff, strong: ["龙"], weak: [] },
  岩石: { color: 0xc7ad67, strong: ["火"], weak: ["水", "草", "格斗"] },
  钢: { color: 0xa8c5d2, strong: ["岩石"], weak: ["火", "格斗"] },
  地面: { color: 0xd59858, strong: ["电", "火"], weak: ["水", "草"] },
  恶: { color: 0x786579, strong: ["幽灵", "超能"], weak: ["格斗"] },
  一般: { color: 0xb8c0d0, strong: [], weak: [] },
};
const MONS = {
  pikachu: {
    id: 25,
    name: "皮卡丘",
    type: "电",
    hp: 148,
    atk: 88,
    def: 60,
    speed: 112,
    height: 3.5,
    rot: 1.45,
    file: "025-pikachu.glb",
    desc: "高速控制",
    moves: [
      m("十万伏特", "电", 90, 35, "thunder"),
      m("电光一闪", "一般", 45, 15, "dash", 1),
      m("电磁波", "电", 0, 25, "paralyze"),
      m("充电防守", "电", 0, 0, "guard"),
    ],
  },
  charizard: {
    id: 6,
    name: "喷火龙",
    type: "火",
    hp: 186,
    atk: 102,
    def: 78,
    speed: 96,
    height: 4.8,
    rot: 1.45,
    file: "006-charizard.glb",
    desc: "灼烧爆发",
    moves: [
      m("喷射火焰", "火", 88, 34, "fire"),
      m("龙爪", "一般", 62, 20, "slash"),
      m("烈焰冲锋", "火", 105, 45, "dash"),
      m("龙之蓄能", "火", 0, 0, "guard"),
    ],
  },
  venusaur: {
    id: 3,
    name: "妙蛙花",
    type: "草",
    hp: 205,
    atk: 82,
    def: 92,
    speed: 62,
    height: 3.6,
    rot: 1.45,
    file: "003-venusaur.glb",
    desc: "恢复消耗",
    moves: [
      m("阳光烈焰", "草", 105, 42, "beam"),
      m("飞叶快刀", "草", 65, 22, "leaves"),
      m("毒粉", "幽灵", 28, 24, "poison"),
      m("光合作用", "草", 0, 0, "heal"),
    ],
  },
  blastoise: {
    id: 9,
    name: "水箭龟",
    type: "水",
    hp: 198,
    atk: 88,
    def: 106,
    speed: 70,
    height: 3.7,
    rot: 1.45,
    file: "009-blastoise.glb",
    desc: "护盾反击",
    moves: [
      m("水炮", "水", 100, 40, "water"),
      m("水之波动", "水", 72, 26, "orb"),
      m("高速旋转", "一般", 55, 17, "dash", 1),
      m("铁壁", "水", 0, 0, "guard"),
    ],
  },
  gengar: {
    id: 94,
    name: "耿鬼",
    type: "幽灵",
    hp: 160,
    atk: 108,
    def: 66,
    speed: 105,
    height: 3.2,
    rot: 1.45,
    file: "094-gengar.glb",
    desc: "暗影干扰",
    moves: [
      m("影子球", "幽灵", 92, 34, "shadow"),
      m("暗影突袭", "幽灵", 58, 18, "dash", 1),
      m("催眠波", "幽灵", 0, 28, "paralyze"),
      m("噩梦汲取", "幽灵", 48, 28, "drain"),
    ],
  },
  lucario: {
    id: 448,
    name: "路卡利欧",
    type: "格斗",
    hp: 172,
    atk: 104,
    def: 78,
    speed: 100,
    height: 3.5,
    rot: 1.45,
    file: "448-lucario.glb",
    desc: "连击输出",
    moves: [
      m("波导弹", "格斗", 88, 32, "orb"),
      m("神速", "一般", 60, 20, "dash", 1),
      m("近身连击", "格斗", 78, 30, "slash"),
      m("冥想", "格斗", 0, 0, "guard"),
    ],
  },
  mew: {
    id: 151, name: "梦幻", type: "超能", hp: 178, atk: 102, def: 90, speed: 112, height: 3.1, rot: 1.45,
    file: "151-mew.glb", desc: "万能幻术",
    moves: [m("精神强念", "超能", 105, 40, "orb"), m("波导弹", "格斗", 85, 32, "orb"), m("暗影球", "幽灵", 82, 30, "shadow"), m("自我再生", "超能", 0, 0, "heal")],
  },
  dragonite: {
    id: 149, name: "快龙", type: "龙", hp: 192, atk: 108, def: 88, speed: 82, height: 4.4, rot: 1.45,
    file: "149-dragonite.glb", desc: "后期龙威",
    moves: [m("逆鳞", "龙", 120, 48, "slash"), m("神速", "一般", 70, 24, "dash", 1), m("龙之波动", "龙", 88, 34, "orb"), m("龙之舞", "龙", 0, 0, "guard")],
  },
  garchomp: {
    id: 445, name: "烈咬陆鲨", type: "龙", hp: 200, atk: 116, def: 86, speed: 102, height: 4.5, rot: 1.45,
    file: "445-garchomp.glb", desc: "高速地龙",
    moves: [m("地震", "地面", 112, 44, "beam"), m("龙爪", "龙", 88, 32, "slash"), m("咬碎", "恶", 82, 29, "dash"), m("剑舞", "一般", 0, 0, "guard")],
  },
  tyranitar: {
    id: 248, name: "班基拉斯", type: "岩石", hp: 218, atk: 114, def: 108, speed: 64, height: 4.8, rot: 1.45,
    file: "248-tyranitar.glb", desc: "沙暴堡垒",
    moves: [m("尖石攻击", "岩石", 118, 46, "beam"), m("咬碎", "恶", 85, 30, "dash"), m("岩崩", "岩石", 78, 27, "orb"), m("沙暴铠甲", "岩石", 0, 0, "guard")],
  },
  metagross: {
    id: 376, name: "巨金怪", type: "钢", hp: 205, atk: 112, def: 118, speed: 70, height: 4.2, rot: 1.45,
    file: "376-metagross.glb", desc: "钢铁计算",
    moves: [m("彗星拳", "钢", 115, 44, "slash"), m("意念头锤", "超能", 86, 31, "dash"), m("加农光炮", "钢", 82, 30, "beam"), m("铁壁", "钢", 0, 0, "guard")],
  },
  gyarados: {
    id: 130, name: "暴鲤龙", type: "水", hp: 210, atk: 112, def: 82, speed: 84, height: 5.1, rot: 1.45,
    file: "130-gyarados.glb", desc: "逆袭怒涛",
    moves: [m("攀瀑", "水", 108, 40, "water"), m("咬碎", "恶", 84, 30, "dash"), m("龙卷风", "龙", 78, 28, "orb"), m("龙之舞", "龙", 0, 0, "guard")],
  },
  mewtwo: { id: 150, name: "超梦", type: "超能", hp: 202, atk: 122, def: 94, speed: 118, height: 4.2, rot: 1.45, file: "150-mewtwo.glb", desc: "传说精神爆发", legendary: true, moves: [m("精神击破", "超能", 124, 48, "orb"), m("波导弹", "格斗", 88, 32, "orb"), m("暗影球", "幽灵", 84, 30, "shadow"), m("自我再生", "超能", 0, 0, "heal")] },
  rayquaza: { id: 384, name: "烈空坐", type: "龙", hp: 218, atk: 128, def: 92, speed: 112, height: 6.2, maxWidth: 4.5, rot: 1.45, file: "384-rayquaza.glb", desc: "传说天空霸主", legendary: true, moves: [m("画龙点睛", "龙", 132, 52, "dash"), m("龙之波动", "龙", 92, 34, "orb"), m("神速", "一般", 72, 24, "dash", 1), m("龙之舞", "龙", 0, 0, "guard")] },
  lugia: { id: 249, name: "洛奇亚", type: "超能", hp: 228, atk: 104, def: 124, speed: 108, height: 5.5, maxWidth: 5.5, rot: 1.45, file: "249-lugia.glb", desc: "传说深海守护", legendary: true, moves: [m("气旋攻击", "超能", 122, 48, "beam"), m("神通力", "超能", 88, 32, "orb"), m("水之波动", "水", 76, 27, "water"), m("再生之风", "超能", 0, 0, "heal")] },
  hooh: { id: 250, name: "凤王", type: "火", hp: 218, atk: 118, def: 106, speed: 104, height: 5.2, maxWidth: 5.5, rot: 1.45, file: "250-hooh.glb", desc: "传说圣火重生", legendary: true, moves: [m("神圣之火", "火", 128, 50, "fire"), m("大字爆炎", "火", 105, 40, "fire"), m("神通力", "超能", 84, 30, "orb"), m("再生之焰", "火", 0, 0, "heal")] },
  kyogre: { id: 382, name: "盖欧卡", type: "水", hp: 224, atk: 124, def: 108, speed: 96, height: 5.4, maxWidth: 5.8, rot: 1.45, file: "382-kyogre.glb", desc: "传说原始海洋", legendary: true, moves: [m("根源波动", "水", 130, 51, "water"), m("水炮", "水", 104, 40, "water"), m("冰冻光束", "水", 88, 32, "beam"), m("海之屏障", "水", 0, 0, "guard")] },
  eevee: { id: 133, name: "伊布", type: "一般", hp: 154, atk: 82, def: 72, speed: 78, height: 2.5, rot: 1.45, file: "133-eevee.glb", desc: "灵活适应", moves: [m("高速星星", "一般", 72, 25, "orb"), m("电光一闪", "一般", 48, 15, "dash", 1), m("咬住", "恶", 68, 23, "dash"), m("撒娇防守", "一般", 0, 0, "guard")] },
  snorlax: { id: 143, name: "卡比兽", type: "一般", hp: 238, atk: 104, def: 92, speed: 38, height: 4.4, rot: 1.45, file: "143-snorlax.glb", desc: "高生命续航", moves: [m("泰山压顶", "一般", 108, 40, "dash"), m("咬碎", "恶", 84, 29, "dash"), m("重磅冲撞", "钢", 90, 34, "dash"), m("睡觉", "一般", 0, 0, "heal")] },
  gardevoir: { id: 282, name: "沙奈朵", type: "超能", hp: 174, atk: 114, def: 82, speed: 96, height: 3.8, rot: 1.45, file: "282-gardevoir.glb", desc: "精神支援", moves: [m("月亮之力", "超能", 106, 40, "orb"), m("精神强念", "超能", 92, 34, "orb"), m("魔法闪耀", "超能", 80, 28, "beam"), m("治愈之愿", "超能", 0, 0, "heal")] },
  scizor: { id: 212, name: "巨钳螳螂", type: "钢", hp: 184, atk: 116, def: 104, speed: 78, height: 3.8, rot: 1.45, file: "212-scizor.glb", desc: "先制钢钳", moves: [m("子弹拳", "钢", 86, 28, "dash", 1), m("十字剪", "钢", 94, 35, "slash"), m("铁头", "钢", 84, 30, "dash"), m("铁壁", "钢", 0, 0, "guard")] },
  greninja: { id: 658, name: "甲贺忍蛙", type: "水", hp: 168, atk: 112, def: 74, speed: 124, height: 3.7, rot: 1.45, file: "658-greninja.glb", desc: "高速忍术", moves: [m("飞水手里剑", "水", 112, 42, "water", 1), m("恶之波动", "恶", 86, 31, "shadow"), m("水之波动", "水", 78, 27, "orb"), m("影分身", "一般", 0, 0, "guard")] },
};
function m(name, type, power, cost, vfx, priority = 0) {
  return { name, type, power, cost, vfx, priority };
}
const CAMPAIGN = [
  { name: "初见训练家", arena: "city", team: ["blastoise"] },
  {
    name: "森林守卫",
    arena: "forest",
    team: ["venusaur", "gyarados"],
  },
  {
    name: "龙之峡谷",
    arena: "volcano",
    team: ["garchomp", "dragonite", "metagross"],
  },
  {
    name: "巨岩联盟",
    arena: "city",
    team: ["tyranitar", "gengar", "gyarados"],
  },
  {
    name: "联盟门卫",
    arena: "volcano",
    team: ["charizard", "lucario", "dragonite"],
  },
  { name: "钢铁巨城", arena: "city", team: ["metagross", "tyranitar", "garchomp"] },
  { name: "深海风暴", arena: "forest", team: ["gyarados", "dragonite", "blastoise"] },
  { name: "联盟四天王", arena: "city", team: ["tyranitar", "metagross", "dragonite"] },
  { name: "幻之冠军·梦幻", arena: "volcano", boss: true, team: ["garchomp", "metagross", "mew"] },
];
const STARTERS = ["charizard", "blastoise", "venusaur"];
const UNLOCK_ORDER = ["pikachu", "gyarados", "lucario", "gengar", "dragonite", "garchomp", "tyranitar", "metagross", "mew", "eevee", "snorlax", "gardevoir", "scizor", "greninja", "mewtwo", "lugia", "hooh", "kyogre", "rayquaza"];
const EVOLUTION_LINES = {
  pikachu: [{ id: 172, name: "皮丘", height: 2.2 }, { id: 25, name: "皮卡丘", height: 3.5 }, { id: 26, name: "雷丘", height: 3.7 }],
  charizard: [{ id: 4, name: "小火龙", height: 2.5 }, { id: 5, name: "火恐龙", height: 3.5 }, { id: 6, name: "喷火龙", height: 4.8 }],
  venusaur: [{ id: 1, name: "妙蛙种子", height: 2.4 }, { id: 2, name: "妙蛙草", height: 3.1 }, { id: 3, name: "妙蛙花", height: 3.6 }],
  blastoise: [{ id: 7, name: "杰尼龟", height: 2.4 }, { id: 8, name: "卡咪龟", height: 3.1 }, { id: 9, name: "水箭龟", height: 3.7 }],
  gengar: [{ id: 92, name: "鬼斯", height: 2.5 }, { id: 93, name: "鬼斯通", height: 3.1 }, { id: 94, name: "耿鬼", height: 3.2 }],
  lucario: [{ id: 447, name: "利欧路", height: 2.6 }, { id: 448, name: "路卡利欧", height: 3.5 }],
  mew: [{ id: 151, name: "梦幻", height: 3.1 }],
  dragonite: [{ id: 147, name: "迷你龙", height: 2.8 }, { id: 148, name: "哈克龙", height: 3.8 }, { id: 149, name: "快龙", height: 4.4 }],
  garchomp: [{ id: 443, name: "圆陆鲨", height: 2.5 }, { id: 444, name: "尖牙陆鲨", height: 3.5 }, { id: 445, name: "烈咬陆鲨", height: 4.5 }],
  tyranitar: [{ id: 246, name: "幼基拉斯", height: 2.5 }, { id: 247, name: "沙基拉斯", height: 3.2 }, { id: 248, name: "班基拉斯", height: 4.8 }],
  metagross: [{ id: 374, name: "铁哑铃", height: 2.2 }, { id: 375, name: "金属怪", height: 3.4 }, { id: 376, name: "巨金怪", height: 4.2 }],
  gyarados: [{ id: 129, name: "鲤鱼王", height: 2.4 }, { id: 130, name: "暴鲤龙", height: 5.1 }],
  mewtwo: [{ id: 150, name: "超梦", height: 4.2 }],
  rayquaza: [{ id: 384, name: "烈空坐", height: 6.2 }],
  lugia: [{ id: 249, name: "洛奇亚", height: 5.5 }],
  hooh: [{ id: 250, name: "凤王", height: 5.2 }],
  kyogre: [{ id: 382, name: "盖欧卡", height: 5.4 }],
  eevee: [{ id: 133, name: "伊布", height: 2.5 }],
  snorlax: [{ id: 446, name: "小卡比兽", height: 2.4 }, { id: 143, name: "卡比兽", height: 4.4 }],
  gardevoir: [{ id: 280, name: "拉鲁拉丝", height: 2.2 }, { id: 281, name: "奇鲁莉安", height: 2.9 }, { id: 282, name: "沙奈朵", height: 3.8 }],
  scizor: [{ id: 123, name: "飞天螳螂", height: 3.6 }, { id: 212, name: "巨钳螳螂", height: 3.8 }],
  greninja: [{ id: 656, name: "呱呱泡蛙", height: 2.3 }, { id: 657, name: "呱头蛙", height: 3.0 }, { id: 658, name: "甲贺忍蛙", height: 3.7 }],
};
function evolutionItemFor(key, stage) {
  if (key === "pikachu") return stage === 0 ? { file: "soothe-bell", name: "安抚之铃" } : { file: "thunder-stone", name: "雷之石" };
  if (key === "lucario") return { file: "soothe-bell", name: "亲密度之铃" };
  if (key === "gengar" && stage === 1) return { file: "poke-ball", name: "交换连接" };
  return { file: "rare-candy", name: "神奇糖果" };
}
const EVOLUTION_SIGNATURES = {
  pikachu: [m("电击", "电", 52, 22, "thunder"), m("十万伏特", "电", 90, 35, "thunder"), m("打雷", "电", 120, 48, "thunder")],
  charizard: [m("火花", "火", 52, 20, "fire"), m("火焰牙", "火", 78, 30, "slash"), m("爆炸烈焰", "火", 125, 50, "fire")],
  venusaur: [m("藤鞭", "草", 52, 19, "leaves"), m("飞叶快刀", "草", 75, 27, "leaves"), m("阳光烈焰", "草", 105, 42, "beam")],
  blastoise: [m("水枪", "水", 55, 20, "water"), m("水流尾", "水", 78, 28, "dash"), m("水炮", "水", 100, 40, "water")],
  gengar: [m("舌舔", "幽灵", 50, 18, "dash"), m("暗影拳", "幽灵", 78, 28, "slash"), m("影子球", "幽灵", 92, 34, "shadow")],
  lucario: [m("发劲", "格斗", 60, 22, "slash"), m("波导弹", "格斗", 88, 32, "orb")],
  mew: [m("精神强念", "超能", 105, 40, "orb")],
  dragonite: [m("龙息", "龙", 55, 21, "orb"), m("龙之波动", "龙", 86, 32, "orb"), m("逆鳞", "龙", 120, 48, "slash")],
  garchomp: [m("流沙深渊", "地面", 56, 21, "beam"), m("龙爪", "龙", 86, 31, "slash"), m("地震", "地面", 112, 44, "beam")],
  tyranitar: [m("咬住", "恶", 54, 20, "dash"), m("岩崩", "岩石", 80, 29, "orb"), m("尖石攻击", "岩石", 118, 46, "beam")],
  metagross: [m("念力", "超能", 52, 19, "orb"), m("金属爪", "钢", 80, 29, "slash"), m("彗星拳", "钢", 115, 44, "slash")],
  gyarados: [m("撞击", "一般", 35, 12, "dash"), m("攀瀑", "水", 108, 40, "water")],
  mewtwo: [m("精神击破", "超能", 124, 48, "orb")],
  rayquaza: [m("画龙点睛", "龙", 132, 52, "dash")],
  lugia: [m("气旋攻击", "超能", 122, 48, "beam")],
  hooh: [m("神圣之火", "火", 128, 50, "fire")],
  kyogre: [m("根源波动", "水", 130, 51, "water")],
  eevee: [m("高速星星", "一般", 72, 25, "orb")],
  snorlax: [m("撞击", "一般", 52, 18, "dash"), m("泰山压顶", "一般", 108, 40, "dash")],
  gardevoir: [m("念力", "超能", 52, 18, "orb"), m("幻象光线", "超能", 76, 27, "beam"), m("月亮之力", "超能", 106, 40, "orb")],
  scizor: [m("连斩", "一般", 56, 19, "slash"), m("子弹拳", "钢", 86, 28, "dash", 1)],
  greninja: [m("泡沫", "水", 52, 18, "water"), m("水之波动", "水", 78, 27, "orb"), m("飞水手里剑", "水", 112, 42, "water", 1)],
};
const EVOLUTION_LEVELS = {
  pikachu: [1, 18, 36], charizard: [1, 16, 36], venusaur: [1, 16, 32], blastoise: [1, 16, 36],
  gengar: [1, 22, 36], lucario: [1, 28], dragonite: [1, 24, 40], garchomp: [1, 22, 36],
  tyranitar: [1, 25, 40], metagross: [1, 24, 38], gyarados: [1, 18], snorlax: [1, 26],
  gardevoir: [1, 18, 34], scizor: [1, 32], greninja: [1, 18, 34],
};
const TRANSFORM_FORMS = {
  pikachu: { mode: "gmax", label: "极巨化", asset: "gmax/pikachu.glb", move: m("超极巨万雷轰顶", "电", 128, 54, "thunder") },
  charizard: { mode: "mega", label: "Mega进化", asset: "mega/charizard-x.glb", move: m("苍蓝爆炸烈焰", "火", 138, 56, "fire") },
  venusaur: { mode: "mega", label: "Mega进化", asset: "mega/venusaur.glb", move: m("究极阳光烈焰", "草", 132, 54, "beam") },
  blastoise: { mode: "gmax", label: "极巨化", asset: "gmax/blastoise.glb", move: m("超极巨水炮", "水", 130, 54, "water") },
  gengar: { mode: "mega", label: "Mega进化", asset: "mega/gengar.glb", move: m("暗影裂空球", "幽灵", 132, 53, "shadow") },
  lucario: { mode: "mega", label: "Mega进化", asset: "mega/lucario.glb", move: m("究极波导弹", "格斗", 136, 55, "orb") },
  garchomp: { mode: "mega", label: "Mega进化", asset: "mega/garchomp.glb", move: m("大地龙震", "地面", 140, 58, "beam") },
  tyranitar: { mode: "mega", label: "Mega进化", asset: "mega/tyranitar.glb", move: m("天崩地裂", "岩石", 142, 58, "beam") },
  metagross: { mode: "mega", label: "Mega进化", asset: "mega/metagross.glb", move: m("究极彗星拳", "钢", 140, 57, "slash") },
  gyarados: { mode: "mega", label: "Mega进化", asset: "mega/gyarados.glb", move: m("深渊攀瀑", "水", 138, 56, "water") },
};
const RELICS = [
  { key: "shell-bell", name: "贝壳之铃", text: "装备者造成伤害时，回复伤害值的 12%。" },
  { key: "leftovers", name: "吃剩的东西", text: "装备者每回合结束回复 4% 最大生命。" },
  { key: "rocky-helmet", name: "凸凸头盔", text: "装备者受到直接伤害时，反弹该伤害的 18%。" },
  { key: "sitrus-berry", name: "文柚果", text: "装备者每场首次低于 35% 生命时回复 25%。" },
];
const save = JSON.parse(localStorage.getItem("pokemon-nexus-save") || "{}"),
  state = {
    selected: [],
    playerTeam: [],
    enemyTeam: [],
    pIndex: 0,
    eIndex: 0,
    battle: save.battle || 0,
    round: 1,
    busy: false,
    running: false,
    wins: save.wins || 0,
    turns: 0,
    quality: save.quality || "HIGH",
    progression: {},
    pendingRewards: [],
    unlocked: [],
    teamBuilderMode: "starter",
    relics: [],
    coins: 0,
    inventory: { ...DEFAULT_INVENTORY },
    materials: { gene: 0, memory: 0 },
    equipment: {},
    individuals: {},
    collection: {},
    activeIndividuals: {},
    teamIds: [],
    route: { region: 0, map: 0, x: 5, y: 6, cleared: [], opened: [], events: [], positions: {} },
    rewardClaims: {},
    seen: [],
    chestState: "closed",
    battleLoot: { coins: 0, exp: 0, drops: [] },
    freeSwitchUsed: false,
    tutorial: { enabled: true, currentChapter: null, currentStep: 0, completed: [], skipped: [], hintsShown: {}, firsts: {} },
  };

// 3D world
const canvas = $("#battle"),
  scene = new THREE.Scene();
scene.background = new THREE.Color(0x040711);
scene.fog = new THREE.FogExp2(0x07101b, 0.025);
const camera = new THREE.PerspectiveCamera(
  43,
  innerWidth / innerHeight,
  0.1,
  160,
);
camera.position.set(0, 5.6, 15.5);
camera.lookAt(0, 2, 0);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(
  Math.min(devicePixelRatio, state.quality === "HIGH" ? 1.7 : 1),
);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  state.quality === "HIGH" ? 0.85 : 0.45,
  0.65,
  0.72,
);
composer.addPass(bloom);
scene.add(new THREE.HemisphereLight(0x719eff, 0x07101a, 1.7));
const sun = new THREE.DirectionalLight(0xffefc2, 3);
sun.position.set(-7, 12, 8);
sun.castShadow = true;
scene.add(sun);
const actionLight = new THREE.PointLight(0xffffff, 0, 15);
scene.add(actionLight);
const world = new THREE.Group(),
  environment = new THREE.Group(),
  actors = new THREE.Group(),
  fx = new THREE.Group();
scene.add(world, actors, fx);
world.add(environment);
const floor = new THREE.Mesh(
  new THREE.CylinderGeometry(10.5, 11, 0.45, 72),
  new THREE.MeshStandardMaterial({
    color: 0x071522,
    metalness: 0.75,
    roughness: 0.25,
  }),
);
floor.position.y = -0.3;
floor.receiveShadow = true;
world.add(floor);
for (const r of [2.3, 5, 7.5, 10]) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.025, r + 0.025, 96),
    new THREE.MeshBasicMaterial({
      color: 0x42cfff,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.05;
  world.add(ring);
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d"),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.2, "#ffffffdd");
  g.addColorStop(1, "#fff0");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glow = glowTexture();
const loader = new GLTFLoader(),
  draco = new DRACOLoader();
draco.setDecoderPath(
  "./vendor/three/examples/jsm/libs/draco/",
);
loader.setDRACOLoader(draco);
loader.setMeshoptDecoder(MeshoptDecoder);
const models = {},
  mixers = [];
const arenaAssets = {};
async function loadArenaAssets() {
  const base = "./assets/arena/kenney/Models/GLB%20format/";
  for (const name of ["wall", "wall-gate", "column", "banner", "statue", "stairs"]) {
    const gltf = await loader.loadAsync(`${base}${name}.glb`);
    arenaAssets[name] = gltf.scene;
  }
}
function arenaProp(name, position, rotationY = 0, scale = 1) {
  const source = arenaAssets[name];
  if (!source) return;
  const prop = source.clone(true);
  prop.userData.sharedArenaGeometry = true;
  prop.position.copy(position);
  prop.rotation.y = rotationY;
  prop.scale.setScalar(scale);
  prop.traverse((o) => {
    if (o.isMesh) {
      o.material = Array.isArray(o.material) ? o.material.map((material) => material.clone()) : o.material.clone();
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  environment.add(prop);
}
function buildModelArena() {
  environment.clear();
  for (const x of [-8, -4, 4, 8]) arenaProp("wall", new THREE.Vector3(x, 0, -9), 0, 2.2);
  arenaProp("wall-gate", new THREE.Vector3(0, 0, -9), 0, 2.2);
  for (const x of [-9.5, -5.5, 5.5, 9.5]) arenaProp("column", new THREE.Vector3(x, 0, -7.8), 0, 2.4);
  arenaProp("statue", new THREE.Vector3(-10.5, 0, -5.6), 0.25, 1.8);
  arenaProp("statue", new THREE.Vector3(10.5, 0, -5.6), -0.25, 1.8);
  arenaProp("banner", new THREE.Vector3(-5.5, 4.8, -7.4), 0, 1.6);
  arenaProp("banner", new THREE.Vector3(5.5, 4.8, -7.4), 0, 1.6);
  arenaProp("stairs", new THREE.Vector3(0, 0, -6.9), Math.PI, 2);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(7.5, 3, 0.25),
    new THREE.MeshStandardMaterial({
      color: 0x06111f,
      emissive: 0x0b6d9a,
      emissiveIntensity: 1.6,
      metalness: 0.55,
      roughness: 0.3,
    }),
  );
  screen.position.set(0, 6.5, -10.2);
  environment.add(screen);
  const audience = pointCloud(state.quality === "HIGH" ? 420 : 160, 0x78dbff, 0.045);
  const positions = audience.geometry.attributes.position.array;
  for (let i = 0; i < positions.length; i += 3) {
    const angle = Math.PI * (0.08 + Math.random() * 0.84);
    const radius = 11.5 + Math.random() * 3.5;
    positions[i] = Math.cos(angle) * radius;
    positions[i + 1] = 1.5 + Math.random() * 5;
    positions[i + 2] = -Math.abs(Math.sin(angle) * radius);
  }
  environment.add(audience);
  for (const [x, color] of [
    [-7, 0xffdf25],
    [-2.5, 0xff572c],
    [2.5, 0x45bfff],
    [7, 0x55dc72],
  ]) {
    const marker = orb(color, 0.28);
    marker.position.set(x, 3.4, -8.6);
    environment.add(marker);
    const spot = new THREE.SpotLight(color, 16, 25, 0.38, 0.55, 1.5);
    spot.position.set(x, 9, 2);
    spot.target.position.set(x * 0.25, 0, 0);
    environment.add(spot, spot.target);
  }
}
async function loadMon(key, index) {
  const d = MONS[key],
    gltf = await loader.loadAsync(`./assets/models/${d.file}`),
    model = gltf.scene,
    box = new THREE.Box3().setFromObject(model),
    size = box.getSize(new THREE.Vector3()),
    center = box.getCenter(new THREE.Vector3()),
    s = Math.min(d.height / size.y, d.maxWidth ? d.maxWidth / Math.max(0.01, size.x) : Infinity);
  model.scale.setScalar(s);
  model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const group = new THREE.Group();
  group.add(model);
  group.userData = { key, model, base: new THREE.Vector3(), mixer: null };
  if (gltf.animations.length) {
    const mixer = new THREE.AnimationMixer(model);
    const clip = gltf.animations[0];
    mixer.clipAction(clip).play();
    mixer.setTime(Math.min(0.8, clip.duration * 0.35));
    mixer.update(0);
  }
  const posedBox = new THREE.Box3().setFromObject(group);
  const posedCenter = posedBox.getCenter(new THREE.Vector3());
  model.position.x -= posedCenter.x;
  model.position.y -= posedBox.min.y;
  model.position.z -= posedCenter.z;
  models[key] = group;
  ui.loadText.textContent = `模型载入 ${index + 1} / 6 · ${d.name}`;
}
async function loadEvolutionModel(key, stage, form) {
  const gltf = await loader.loadAsync(`./assets/models/evolution/${form.id}.glb`);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = form.height / Math.max(0.01, size.y);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  model.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  const group = new THREE.Group();
  group.add(model);
  group.userData = { key, model, base: new THREE.Vector3(), mixer: null };
  models[`${key}:${stage}`] = group;
}
async function loadTransformModel(key) {
  const form = TRANSFORM_FORMS[key];
  if (!form) return;
  const gltf = await loader.loadAsync(`./assets/models/transform/${form.asset}`);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const targetHeight = MONS[key].height * (form.mode === "gmax" ? 1.82 : 1.05);
  const scale = targetHeight / Math.max(0.01, size.y);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  model.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  const group = new THREE.Group();
  group.add(model);
  group.userData = { key, model, base: new THREE.Vector3(), mixer: null, transformed: true };
  models[`transform:${key}`] = group;
}
async function loadEvolutionModels() {
  const jobs = [];
  for (const [key, line] of Object.entries(EVOLUTION_LINES)) {
    line.forEach((form, stage) => {
      if (form.id !== MONS[key].id) jobs.push(loadEvolutionModel(key, stage, form));
    });
  }
  await Promise.all(jobs);
}
const modelLoads = new Map();
function modelStorageKey(key, stage) {
  return formFor(key, stage).id === MONS[key].id ? key : `${key}:${stage}`;
}
async function ensureModelStage(key, stage) {
  const storageKey = modelStorageKey(key, stage);
  if (models[storageKey]) return;
  if (!modelLoads.has(storageKey)) {
    const form = formFor(key, stage);
    modelLoads.set(storageKey, form.id === MONS[key].id ? loadMon(key, 0) : loadEvolutionModel(key, stage, form));
  }
  await modelLoads.get(storageKey);
}
async function ensureTransformModel(key) {
  const storageKey = `transform:${key}`;
  if (models[storageKey]) return;
  if (!modelLoads.has(storageKey)) modelLoads.set(storageKey, loadTransformModel(key));
  try {
    await modelLoads.get(storageKey);
  } catch (error) {
    modelLoads.delete(storageKey);
    throw error;
  }
}
async function loadBallModel(kind) {
  const gltf = await loader.loadAsync(`./assets/models/items/${kind}.glb`);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = 0.56 / Math.max(0.01, size.y);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  const group = new THREE.Group();
  group.add(model);
  models[`item:${kind}`] = group;
}

// Arenas
function clearEnvironment() {
  while (environment.children.length) {
    const o = environment.children.pop();
    o.traverse?.((x) => {
      if (!o.userData?.sharedArenaGeometry) x.geometry?.dispose();
      if (Array.isArray(x.material)) x.material.forEach((material) => material.dispose());
      else x.material?.dispose();
    });
  }
}
function box(x, y, z, sx, sy, sz, color, emissive = 0) {
  const o = new THREE.Mesh(
    new THREE.BoxGeometry(sx, sy, sz),
    new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 2,
      roughness: 0.6,
    }),
  );
  o.position.set(x, y, z);
  environment.add(o);
  return o;
}
function setArena(kind) {
  clearEnvironment();
  let color = 0x42cfff;
  scene.fog.color.set(0x07101b);
  floor.material.color.set(0x071522);
  if (kind === "city") {
    ui.arena.textContent = "霓虹竞技场";
    color = 0x35d7ff;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2,
        r = 13;
      box(
        Math.cos(a) * r,
        2.2,
        Math.sin(a) * r,
        1,
        4 + Math.random() * 5,
        1,
        0x081527,
        i % 3 ? 0x09233b : 0x135d85,
      );
    }
  } else if (kind === "forest") {
    ui.arena.textContent = "翠绿遗迹";
    color = 0x63f58b;
    scene.fog.color.set(0x07170f);
    floor.material.color.set(0x0b2417);
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2,
        r = 11 + Math.random() * 7;
      box(Math.cos(a) * r, 1.6, Math.sin(a) * r, 0.45, 3.5, 0.45, 0x29180c);
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.5 + Math.random(), 1),
        new THREE.MeshStandardMaterial({ color: 0x174b28, roughness: 1 }),
      );
      crown.position.set(Math.cos(a) * r, 4, Math.sin(a) * r);
      environment.add(crown);
    }
  } else if (kind === "bay") {
    ui.arena.textContent = "风暴海湾";
    color = 0x45dfff;
    scene.fog.color.set(0x05233c);
    floor.material.color.set(0x0a4f66);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 11 + (i % 4) * 1.4;
      const rock = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.5 + (i % 3) * 0.28, 0),
        new THREE.MeshStandardMaterial({ color: i % 3 ? 0x174d62 : 0x38bcd1, emissive: i % 3 ? 0 : 0x0a5d79 }),
      );
      rock.position.set(Math.cos(a) * r, 0.35 + (i % 2) * 0.25, Math.sin(a) * r);
      environment.add(rock);
    }
  } else if (kind === "ruins") {
    ui.arena.textContent = "天空遗迹";
    color = 0xb8a6ff;
    scene.fog.color.set(0x17122e);
    floor.material.color.set(0x363258);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = 11.5 + (i % 3);
      const pillar = box(Math.cos(a) * r, 1.3 + (i % 2), Math.sin(a) * r, 0.8, 2.6 + (i % 2) * 2, 0.8, 0x4e486f, 0x181536);
      pillar.rotation.z = (i % 2 ? 1 : -1) * 0.08;
    }
  } else {
    ui.arena.textContent = "熔岩核心";
    color = 0xff5527;
    scene.fog.color.set(0x1b0805);
    floor.material.color.set(0x25100b);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2,
        r = 11 + Math.random() * 6;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.6 + Math.random() * 1.8, 0),
        new THREE.MeshStandardMaterial({
          color: 0x25100d,
          emissive: i % 4 ? 0 : 0x9a1e08,
          emissiveIntensity: 2,
        }),
      );
      rock.position.set(Math.cos(a) * r, Math.random() * 1.2, Math.sin(a) * r);
      environment.add(rock);
    }
  }
  world.children
    .filter((x) => x.geometry?.type === "RingGeometry")
    .forEach((r) => r.material.color.set(color));
  sun.color.set(
    kind === "volcano" ? 0xff9a64 : kind === "forest" ? 0xcaffca : kind === "ruins" ? 0xd8ceff : 0xd8efff,
  );
}

const buildArena = setArena;
const pixelArenaTextures = new Map();
function pixelArenaTexture(themeIndex) {
  if (pixelArenaTextures.has(themeIndex)) return pixelArenaTextures.get(themeIndex);
  const palettes = [
    ["#16344c", "#235b72", "#d0a45e"], ["#103621", "#27633b", "#8b7041"],
    ["#15546a", "#247f8d", "#d7b45f"], ["#3d385d", "#665f88", "#b8bfd5"],
  ];
  const colors = palettes[themeIndex] || palettes[0];
  const tile = document.createElement("canvas");
  tile.width = tile.height = 64;
  const ctx = tile.getContext("2d");
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    ctx.fillStyle = colors[(x * 3 + y * 5) % 7 === 0 ? 1 : 0];
    ctx.fillRect(x * 8, y * 8, 8, 8);
    if ((x + y) % 5 === 0) { ctx.fillStyle = colors[2]; ctx.fillRect(x * 8 + 3, y * 8 + 3, 2, 2); }
  }
  const texture = new THREE.CanvasTexture(tile);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  pixelArenaTextures.set(themeIndex, texture);
  return texture;
}
setArena = function (kind) {
  buildArena(kind);
  const themeIndex = Math.min(3, state.route.region || 0);
  floor.material.map = pixelArenaTexture(themeIndex);
  floor.material.color.set(0xffffff);
  floor.material.metalness = 0.15;
  floor.material.roughness = 0.82;
  ui.arena.textContent = REGIONS[themeIndex]?.name || ui.arena.textContent;
  if (kind === "city" && arenaAssets.wall) buildModelArena();
  const borderColors = [0x2d7a94, 0x3f824d, 0x3b91a1, 0x827caf];
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const block = box(Math.cos(angle) * 10.6, 0.15 + (i % 2) * 0.12, Math.sin(angle) * 10.6, 1.15, 0.55, 1.15, borderColors[themeIndex]);
    block.material.flatShading = true;
  }
  environment.children.forEach((o) => {
    o.position.x *= 1.35;
    o.position.z *= 1.35;
    if (kind === "city") {
      o.scale.x *= 0.45;
      o.scale.z *= 0.45;
    }
  });
  const weather = pointCloud(
      state.quality === "HIGH" ? 240 : 100,
      kind === "volcano" ? 0xff5424 : kind === "forest" ? 0x7dff92 : kind === "ruins" ? 0xb6a6ff : 0x56dfff,
      kind === "volcano" ? 0.09 : 0.045,
    ),
    a = weather.geometry.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) {
    a[i] = (Math.random() - 0.5) * 24;
    a[i + 1] = Math.random() * 9;
    a[i + 2] = (Math.random() - 0.5) * 18;
  }
  weather.userData.weather = kind;
  environment.add(weather);
};

// Reusable VFX
const clock = new THREE.Clock(),
  tempFx = [];
function pointCloud(count, color, size = 0.15) {
  const a = new Float32Array(count * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      color,
      size,
      map: glow,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  return p;
}
function burst(pos, color, count = 180) {
  const p = pointCloud(count, color, 0.13),
    arr = p.geometry.attributes.position.array,
    vel = [];
  for (let i = 0; i < count; i++) {
    arr.set([pos.x, pos.y, pos.z], i * 3);
    vel.push(
      new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(2 + Math.random() * 6),
    );
  }
  p.userData.update = (dt, life) => {
    vel.forEach((v, i) => {
      arr[i * 3] += v.x * dt;
      arr[i * 3 + 1] += v.y * dt;
      arr[i * 3 + 2] += v.z * dt;
      v.multiplyScalar(0.96);
    });
    p.geometry.attributes.position.needsUpdate = true;
    p.material.opacity = life;
  };
  addFx(p, 1);
}
function addFx(o, life, update) {
  fx.add(o);
  tempFx.push({ o, life, max: life, update: o.userData.update || update });
}
function orb(color, r = 0.38) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 18, 12),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
}
function trail(a, b, color, width = 0.08) {
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    pts.push(
      a
        .clone()
        .lerp(b, t)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.25,
            (Math.random() - 0.5) * 0.25,
            (Math.random() - 0.5) * 0.25,
          ),
        ),
    );
  }
  const o = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts),
      40,
      width,
      5,
      false,
    ),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  addFx(o, 0.35);
  return o;
}
function spriteStream(a, b, color, count, spread) {
  const p = pointCloud(count, color, 0.17),
    arr = p.geometry.attributes.position.array;
  for (let i = 0; i < count; i++) {
    const t = Math.random();
    const q = a.clone().lerp(b, t);
    arr.set(
      [
        q.x + (Math.random() - 0.5) * spread * t,
        q.y + (Math.random() - 0.5) * spread * t,
        q.z + (Math.random() - 0.5) * spread * t,
      ],
      i * 3,
    );
  }
  addFx(p, 0.75);
}
function ring(pos, color) {
  const o = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.055, 8, 64),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
    }),
  );
  o.position.copy(pos);
  o.rotation.x = Math.PI / 2;
  addFx(o, 0.9, (dt, life) => {
    o.scale.multiplyScalar(1 + dt * 5);
    o.material.opacity = life;
  });
  return o;
}
let cameraTask = null,
  shake = 0;
function cam(to, look, d = 0.45) {
  d = skipAnimations ? 0.02 : FAST_MODE ? d * 0.08 : d;
  const destination = to.clone();
  destination.x = THREE.MathUtils.clamp(destination.x, -8, 8);
  destination.y = THREE.MathUtils.clamp(destination.y, 2.8, 9);
  destination.z = Math.max(10.8, destination.z);
  const from = camera.position.clone(),
    start = activeTime;
  return new Promise(
    (resolve) =>
      (cameraTask = {
        tick: (t) => {
          const p = Math.min(1, (t - start) / d),
            e = 1 - Math.pow(1 - p, 3);
          camera.position.lerpVectors(from, destination, e);
          camera.lookAt(look);
          if (p === 1) {
            cameraTask = null;
            resolve();
          }
        },
      }),
  );
}
async function openingCamera() {
  state.busy = true;
  disableControls();
  camera.position.set(10.5, 7.4, 17.5);
  await cam(new THREE.Vector3(0, 5.6, 15.5), new THREE.Vector3(0, 1.8, 0), 1.15);
  state.busy = false;
  renderBattle();
}
const wait = (ms) =>
  new Promise((resolve) => {
    let remaining = skipAnimations ? 0 : FAST_MODE ? ms * 0.08 : ms;
    let previous = performance.now();
    const tick = (now) => {
      if (skipAnimations) return resolve();
      if (!gamePaused) remaining -= (now - previous) * animationSpeed;
      previous = now;
      if (remaining <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
function worldPointFromNodes(actor, pattern) {
  actor.updateMatrixWorld(true);
  const points = [];
  actor.traverse((node) => {
    if (pattern.test(node.name || "")) points.push(node.getWorldPosition(new THREE.Vector3()));
  });
  if (!points.length) return null;
  return points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(1 / points.length);
}
function attackOrigin(move, actor) {
  if (move.vfx === "fire")
    return worldPointFromNodes(actor, /jaw|endhead|head/i) || actor.position.clone().add(new THREE.Vector3(0, 2, 0));
  if (move.vfx === "water")
    return worldPointFromNodes(actor, /cannons?/i) || actor.position.clone().add(new THREE.Vector3(0, 2, 0));
  if (["shadow", "orb", "drain", "slash"].includes(move.vfx))
    return worldPointFromNodes(actor, /lhand|rhand/i) || actor.position.clone().add(new THREE.Vector3(0, 1.5, 0));
  if (["leaves", "beam"].includes(move.vfx))
    return worldPointFromNodes(actor, /head|flower|feeler/i) || actor.position.clone().add(new THREE.Vector3(0, 2.2, 0));
  return actor.position.clone().add(new THREE.Vector3(0, 2, 0));
}
function impactPoint(actor) {
  actor.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(actor);
  return box.getCenter(new THREE.Vector3());
}
function combatRadius(actor) {
  const height = MONS[actor.userData.key]?.height || 3.5;
  if (height >= 4.2) return 2.2;
  if (height >= 3.4) return 1.5;
  return 1;
}
async function vfx(move, attacker, target) {
  const a = attackOrigin(move, attacker),
    b = impactPoint(target),
    color = TYPES[move.type].color;
  const attackerSize = new THREE.Box3()
    .setFromObject(attacker)
    .getSize(new THREE.Vector3());
  const safeDistance = 10.5 + Math.max(attackerSize.x, attackerSize.y) * 0.55;
  const useWideCamera = move.vfx === "beam" || move.vfx === "leaves";
  await cam(
    useWideCamera
      ? new THREE.Vector3(0, 5.4, 16.2)
      : new THREE.Vector3(attacker.position.x * 0.42, 4, safeDistance),
    useWideCamera ? new THREE.Vector3(0, 2, 0) : a,
    0.25,
  );
  if (["guard", "heal"].includes(move.vfx)) {
    const o = orb(color, 0.3);
    o.position.copy(a);
    addFx(o, 0.9, (dt, life) => {
      o.scale.addScalar(dt * 3);
      o.material.opacity = life;
    });
    for (let i = 0; i < 3; i++)
      ring(attacker.position.clone().setY(0.05), color);
    await wait(650);
    return;
  }
  if (move.vfx === "dash" || move.vfx === "slash") {
    const start = attacker.position.clone();
    const approach = start.clone().sub(target.position).setY(0).normalize();
    const safeDistance = combatRadius(attacker) + combatRadius(target);
    const end = target.position.clone().add(approach.multiplyScalar(safeDistance));
    await tween(0.3, (p) => {
      attacker.position.lerpVectors(start, end, p);
      burst(
        attacker.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
        color,
        8,
      );
    });
    for (let i = 0; i < (move.vfx === "slash" ? 3 : 1); i++)
      trail(
        b.clone().add(new THREE.Vector3(-0.8, i * 0.35 - 0.4, 0.5)),
        b.clone().add(new THREE.Vector3(0.8, i * 0.6 - 0.4, -0.5)),
        color,
        0.06,
      );
    burst(b, color, 160);
    shake = 0.18;
    await tween(0.35, (p) => attacker.position.lerpVectors(end, start, p));
    return;
  }
  if (["thunder", "beam"].includes(move.vfx)) {
    const charge = orb(color, 0.2);
    charge.position.copy(a);
    addFx(charge, 0.8, (dt) => charge.scale.addScalar(dt * 4));
    await wait(480);
    await cam(
      new THREE.Vector3(0, move.vfx === "beam" ? 5.2 : 4.5, move.vfx === "beam" ? 14.8 : 13.2),
      new THREE.Vector3(0, 2, 0),
      0.2,
    );
    const beamCount = state.quality === "LOW" ? 2 : 3;
    for (let i = 0; i < (move.vfx === "thunder" ? (state.quality === "LOW" ? 4 : 7) : beamCount); i++)
      trail(a, b, color, move.vfx === "beam" ? 0.13 : 0.035);
    burst(b, color, 230);
    ring(target.position.clone().setY(0.05), color);
    shake = 0.22;
    return;
  }
  if (move.vfx === "fire") {
    const c = orb(0xffe26a, 0.16);
    c.position.copy(a);
    addFx(c, 0.7);
    await wait(380);
    spriteStream(a, b, 0xff5a1e, 420, 1.2);
    spriteStream(a, b, 0xffe36b, 170, 0.6);
    burst(b, 0xff4b18, 220);
    actionLight.color.set(0xff5b24);
    actionLight.position.copy(b);
    actionLight.intensity = 45;
    shake = 0.2;
    return;
  }
  if (move.vfx === "water") {
    spriteStream(a, b, 0x43cfff, 450, 0.75);
    spriteStream(a, b, 0xd8fbff, 160, 0.35);
    for (let i = 0; i < 4; i++)
      ring(b.clone().add(new THREE.Vector3(0, i * 0.18 - 1, 0)), 0x59dcff);
    burst(b, 0x5de4ff, 250);
    shake = 0.2;
    return;
  }
  if (move.vfx === "leaves") {
    spriteStream(a, b, 0x75ff7d, state.quality === "LOW" ? 90 : 150, 0.7);
    spriteStream(a, b, 0xd4ff72, state.quality === "LOW" ? 35 : 65, 0.32);
    ring(b.clone().setY(0.08), 0x65f06f);
    burst(b, 0x65f06f, state.quality === "LOW" ? 65 : 100);
    actionLight.color.set(0x78ff82);
    actionLight.position.copy(b);
    actionLight.intensity = 12;
    await wait(320);
    return;
  }
  if (["shadow", "orb", "drain"].includes(move.vfx)) {
    const o = orb(color, 0.55);
    o.position.copy(a);
    addFx(o, 1.1);
    await tween(0.5, (p) => o.position.lerpVectors(a, b, p));
    burst(b, color, 230);
    ring(b.clone().setY(0.1), color);
    shake = 0.16;
    return;
  }
  if (["paralyze", "poison"].includes(move.vfx)) {
    for (let i = 0; i < 4; i++) {
      ring(attacker.position.clone().setY(0.1), color);
      await wait(100);
    }
    spriteStream(a, b, color, 190, 1.8);
    burst(b, color, 100);
    return;
  }
}
function tween(d, fn) {
  d = skipAnimations ? 0.02 : FAST_MODE ? d * 0.08 : d;
  return new Promise((resolve) => {
    const task = {
      o: null,
      life: d,
      max: d,
      update: () => {
        const p = 1 - task.life / d;
        fn(Math.min(1, p));
        if (task.life <= 0) resolve();
      },
    };
    tempFx.push(task);
  });
}
async function windup(actor, target) {
  setActorState(actor, "prepare");
  const rest = actor.position.clone();
  const away = rest.clone().sub(target.position).setY(0).normalize();
  actor.userData.combatRest = rest;
  await tween(0.18, (p) => {
    actor.position.copy(rest).addScaledVector(away, p * 0.28);
    actor.rotation.z = (actor.position.x < 0 ? -1 : 1) * p * 0.08;
  });
}
async function recoverPose(actor) {
  const start = actor.position.clone();
  const rest = actor.userData.combatRest || actor.userData.base || start;
  const startZ = actor.rotation.z;
  await tween(0.2, (p) => {
    actor.position.lerpVectors(start, rest, p);
    actor.rotation.z = THREE.MathUtils.lerp(startZ, 0, p);
  });
  setActorState(actor, "idle");
}
async function recallActor(actor) {
  if (!actor) return;
  const startScale = actor.scale.clone();
  const startY = actor.position.y;
  burst(actor.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffffff, 220);
  ring(actor.position.clone().setY(0.08), 0x8fe8ff);
  await tween(0.5, (p) => {
    actor.scale.copy(startScale).multiplyScalar(Math.max(0.03, 1 - p));
    actor.position.y = startY + p * 0.8;
    actor.rotation.y += p * 0.12;
  });
  actor.visible = false;
}
async function hitReact(actor, attacker) {
  setActorState(actor, "hit");
  const rest = actor.position.clone();
  const push = rest.clone().sub(attacker.position).setY(0).normalize();
  await tween(0.1, (p) => {
    actor.position.copy(rest).addScaledVector(push, p * 0.34);
    actor.rotation.z = (actor.position.x < 0 ? 1 : -1) * p * 0.11;
  });
  await tween(0.16, (p) => {
    actor.position.copy(rest).addScaledVector(push, (1 - p) * 0.34);
    actor.rotation.z *= 1 - p;
  });
  actor.position.copy(rest);
  actor.rotation.z = 0;
  setActorState(actor, "idle");
}

// Audio
let audio = null,
  soundOn = true,
  musicVolume = 0.6,
  sfxVolume = 0.8;
const backgroundMusic = new Audio("./assets/audio/the_last_trainer.mp3");
backgroundMusic.loop = true;
backgroundMusic.volume = 0.24 * musicVolume;
backgroundMusic.addEventListener("play", () => document.body.dataset.bgm = "playing");
backgroundMusic.addEventListener("pause", () => document.body.dataset.bgm = "paused");
function syncBackgroundMusic() {
  backgroundMusic.volume = 0.4 * musicVolume;
  if (soundOn && musicVolume > 0) backgroundMusic.play().catch((error) => document.body.dataset.bgmError = error?.message || String(error));
  else backgroundMusic.pause();
}
function tone(freq, d = 0.15, type = "sine", gain = 0.05) {
  if (!soundOn || sfxVolume <= 0) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, audio.currentTime);
  o.frequency.exponentialRampToValueAtTime(
    Math.max(40, freq * 0.45),
    audio.currentTime + d,
  );
  g.gain.setValueAtTime(gain * sfxVolume, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + d);
}
const SOUND_FILES = {
  click: "ui-click.ogg",
  confirm: "confirm.ogg",
  defeat: "defeat.ogg",
  light: "hit-light.ogg",
  heavy: "hit-heavy.ogg",
  electric: "electric.ogg",
  switch: "switch.ogg",
  charge: "charge.ogg",
  slash: "slash.ogg",
  effective: "effective.ogg",
  victoryMusic: "victory-music.ogg",
  defeatMusic: "defeat-music.ogg",
  ogaFire: "oga-fire.ogg",
  ogaMagic: "oga-magic.ogg",
  ogaSlash: "oga-slash.ogg",
  ogaHurt: "oga-hurt.ogg",
  ogaFaint: "oga-faint.ogg",
  ogaCoins: "oga-coins.ogg",
};
const soundPool = new Map();
function playSound(name, volume = 0.55, rate = 1) {
  if (!soundOn || sfxVolume <= 0 || !SOUND_FILES[name]) return;
  const source = soundPool.get(name) || new Audio(`./assets/audio/${SOUND_FILES[name]}`);
  soundPool.set(name, source);
  const player = source.cloneNode();
  player.volume = Math.min(1, volume * sfxVolume);
  player.playbackRate = rate;
  player.play().catch(() => {});
}
function moveSound(move) {
  if (move.vfx === "thunder" || move.vfx === "paralyze") return "electric";
  if (move.vfx === "fire") return "ogaFire";
  if (move.vfx === "slash" || move.vfx === "dash") return "ogaSlash";
  if (["beam", "orb", "shadow", "water", "leaves", "poison"].includes(move.vfx)) return "ogaMagic";
  if (move.vfx === "guard" || move.vfx === "heal") return "charge";
  return move.power >= 85 ? "heavy" : "light";
}
function battleEvent(phase, detail) {
  window.dispatchEvent(new CustomEvent("nexus:battle", { detail: { phase, ...detail } }));
}

// Game UI and rules
function formFor(key, stage = 0) {
  const line = EVOLUTION_LINES[key];
  return line[Math.min(stage, line.length - 1)];
}
function moveNamesForSpecies(key) {
  const names = [
    ...(EVOLUTION_SIGNATURES[key] || []).map((move) => move.name),
    ...MONS[key].moves.map((move) => move.name),
  ];
  return [...new Set(names)];
}
function activeIndividualFor(key) {
  const id = state.activeIndividuals[key] || state.collection[key]?.[0];
  return id ? state.individuals[id] : null;
}
function ensureIndividual(key, options = {}) {
  const existing = activeIndividualFor(key);
  if (existing && !options.forceNew) return existing;
  const progress = state.progression[key] || {};
  const serial = `${Date.now().toString(36)}-${(state.collection[key]?.length || 0) + 1}`;
  const individual = createIndividual(key, moveNamesForSpecies(key), {
    level: progress.level || 1,
    exp: progress.exp || 0,
    evolutionStage: progress.evolutionStage || 0,
    starter: Boolean(options.starter),
    serial,
  });
  state.individuals[individual.id] = individual;
  (state.collection[key] ||= []).push(individual.id);
  state.activeIndividuals[key] ||= individual.id;
  return individual;
}
function syncIndividualProgress(key) {
  const individual = activeIndividualFor(key);
  if (!individual) return;
  const progress = progressFor(key);
  individual.level = progress.level;
  individual.exp = progress.exp;
  individual.evolutionStage = progress.evolutionStage;
}
function modelForUnit(unit) {
  if (unit.transformMode && models[`transform:${unit.key}`]) return models[`transform:${unit.key}`];
  const form = formFor(unit.key, unit.evolutionStage);
  return form.id === MONS[unit.key].id
    ? models[unit.key]
    : models[`${unit.key}:${unit.evolutionStage}`];
}
function movesForUnit(unit) {
  const moves = [...MONS[unit.key].moves];
  const signatures = EVOLUTION_SIGNATURES[unit.key];
  const signature = unit.transformMode && TRANSFORM_FORMS[unit.key]
    ? TRANSFORM_FORMS[unit.key].move
    : signatures[Math.min(unit.evolutionStage, signatures.length - 1)];
  moves[0] = { ...signature, signature: true };
  return moves.map((move, index) => {
    const originalName = MONS[unit.key].moves[index]?.name;
    const potential = unit.enemy ? 100 : (unit.skillPotential?.[move.name] ?? unit.skillPotential?.[originalName] ?? 100);
    return {
      ...move,
      baseCost: move.cost,
      cost: move.power ? potentialEnergyCost(move.cost, potential) : move.cost,
      potential,
    };
  });
}
function shuffled(items) {
  return [...items].sort(() => Math.random() - 0.5);
}
function enemyKeysForCurrentTeam(count) {
  const playerKeys = state.selected.length ? state.selected : STARTERS;
  const playerTypes = playerKeys.map((key) => MONS[key].type);
  const pool = Object.keys(MONS).filter((key) => !MONS[key].legendary || state.battle >= 7);
  const favorable = pool.filter((key) =>
    playerTypes.some((type) => TYPES[type].strong.includes(MONS[key].type)),
  );
  if (state.battle === 0) {
    const starterType = MONS[playerKeys[0]].type;
    const tutorialTargets = STARTERS.filter((key) =>
      TYPES[starterType].strong.includes(MONS[key].type),
    );
    const candidates = tutorialTargets.length ? tutorialTargets : STARTERS.filter((key) => !TYPES[MONS[key].type].strong.includes(starterType));
    return [candidates[Math.floor(Math.random() * candidates.length)] || STARTERS[0]];
  }
  const chosen = [];
  if (favorable.length) chosen.push(shuffled(favorable)[0]);
  for (const key of shuffled(pool)) {
    if (chosen.length >= count) break;
    if (!chosen.includes(key)) chosen.push(key);
  }
  return chosen.slice(0, count);
}
function moveDescription(move) {
  if (move.vfx === "guard") return "蓄能38并获得本回合50%减伤";
  if (move.vfx === "heal") return "回复28%生命并恢复20能量";
  if (move.vfx === "paralyze") return "使目标麻痹3回合";
  if (move.vfx === "poison") return "使目标中毒3回合";
  return "造成直接伤害";
}
function moveEnergyLabel(move) {
  if (move.vfx === "guard") return "+38";
  if (move.vfx === "heal") return "+20";
  return `-${move.cost}`;
}
const STARTER_GUIDES = {
  charizard: "速攻型 · 简单 · 进化解锁火焰牙/爆炸烈焰",
  blastoise: "防守型 · 普通 · 进化解锁水流尾/水炮",
  venusaur: "续航型 · 普通 · 进化解锁飞叶快刀/阳光烈焰",
};
const ROSTER_PAGE_SIZE = 6;
let rosterPage = 0;
function renderRoster() {
  const available = state.teamBuilderMode === "starter" ? STARTERS : state.unlocked;
  const entries = Object.entries(MONS).filter(([key]) => available.includes(key));
  const pageCount = Math.max(1, Math.ceil(entries.length / ROSTER_PAGE_SIZE));
  rosterPage = Math.min(rosterPage, pageCount - 1);
  ui.roster.innerHTML = entries
    .slice(rosterPage * ROSTER_PAGE_SIZE, (rosterPage + 1) * ROSTER_PAGE_SIZE)
    .map(
      ([k, d]) =>
        `<button class="mon-card ${state.selected.includes(k) ? "selected" : ""}" data-mon="${k}"><div class="portrait" style="background-image:url('./assets/sprites/${formFor(k).id}.png')"></div><span class="dex">#${String(formFor(k).id).padStart(3, "0")}</span><div class="meta"><h3>${formFor(k).name}</h3><span class="type" style="color:#${TYPES[d.type].color.toString(16)}">${d.type}属性</span><small>${state.teamBuilderMode === "starter" ? STARTER_GUIDES[k] : `${d.desc} · 可进化`}</small></div></button>`,
    )
    .join("");
  ui.rosterNav.hidden = pageCount <= 1;
  ui.rosterPage.textContent = `${rosterPage + 1} / ${pageCount}`;
  ui.rosterPrev.disabled = rosterPage === 0;
  ui.rosterNext.disabled = rosterPage >= pageCount - 1;
}
function renderPokedex() {
  ui.pokedexGrid.innerHTML = Object.entries(MONS).map(([key, mon]) => {
    const caughtCount = state.collection[key]?.length || 0;
    const caught = caughtCount > 0;
    const seen = caught || state.seen.includes(key);
    const progress = progressFor(key);
    const line = EVOLUTION_LINES[key];
    const levels = EVOLUTION_LEVELS[key] || [];
    const evolutionText = line.length > 1
      ? line.map((form, index) => index ? `Lv.${levels[index] || "?"} ${form.name}` : form.name).join(" → ")
      : "无进化形态";
    const xpText = progress.level >= 100 ? "已满级" : `${progress.exp}/${expNeeded(progress.level)} EXP`;
    return `<article class="dex-card ${seen ? "" : "locked"}"><img src="./assets/sprites/${mon.id}.png" alt="${seen ? mon.name : "未发现"}"><b>#${String(mon.id).padStart(3, "0")} ${seen ? mon.name : "???"}</b><em>${caught ? `已收服 ×${caughtCount} · Lv.${progress.level} · ${xpText}` : seen ? "已发现 · 尚未收服" : "未发现"}</em><small>${caught ? `${mon.type}属性 · ${mon.desc}<br>${evolutionText}` : seen ? `${mon.type}属性 · 前往对应区域亲自捕获` : "探索草丛或挑战训练家后记录"}</small></article>`;
  }).join("");
}
function showScreen(target) {
  [ui.home, ui.select, ui.result, ui.reward, ui.pokedex, ui.worldScreen, ui.bagScreen, ui.profileScreen, ui.shopScreen, ui.saveScreen, ui.manualScreen].forEach((x) =>
    x.classList.remove("is-visible"),
  );
  ui.battleUi.classList.remove("is-visible");
  target?.classList.add("is-visible");
}
function unit(key, enemy = false, forcedStage = null) {
  const d = MONS[key];
  const progress = state.progression[key] || {};
  const individual = enemy ? null : activeIndividualFor(key);
  const finalStage = EVOLUTION_LINES[key].length - 1;
  const enemyStage = state.battle === 0 ? 0 : state.battle < 3 ? Math.min(1, finalStage) : finalStage;
  const evolutionStage = forcedStage == null ? (enemy ? enemyStage : progress.evolutionStage || 0) : Math.min(finalStage, forcedStage);
  const playerAverage = state.selected.length ? state.selected.reduce((sum, species) => sum + (progressFor(species).level || 1), 0) / state.selected.length : 1;
  const threat = state.pendingEncounter?.threat || Math.max(1, Math.round(playerAverage * (state.pendingEncounter?.boss ? 1.06 : state.pendingEncounter?.type === "elite" ? 1 : 0.9) + state.route.region * 1.5));
  const level = enemy ? threat : progress.level || 1;
  const hpBoost = enemy ? 1 + (level - 1) * 0.017 + (state.pendingEncounter?.boss ? 0.18 : 0) : 1 + (level - 1) * 0.015 + (progress.hpBonus || 0) + (individual?.genes.hp || 0) / 100;
  const attackBoost = enemy ? 1 + (level - 1) * 0.012 : 1 + (level - 1) * 0.0115 + (individual?.genes.atk || 0) / 100;
  const defenseBoost = enemy ? 1 + (level - 1) * 0.011 : 1 + (level - 1) * 0.01 + (individual?.genes.def || 0) / 100;
  return {
    key,
    instanceId: individual?.id || null,
    skillPotential: individual?.skillPotential || null,
    name: formFor(key, evolutionStage).name,
    type: d.type,
    maxHp: Math.round(d.hp * hpBoost * (1 + evolutionStage * 0.08)),
    hp: Math.round(d.hp * hpBoost * (1 + evolutionStage * 0.08)),
    attack: Math.round(d.atk * attackBoost * (1 + evolutionStage * 0.1)),
    defense: Math.round(d.def * defenseBoost * (1 + evolutionStage * 0.08)),
    speed: Math.round(d.speed * (1 + (level - 1) * 0.004 + (individual?.genes.speed || 0) / 100)),
    energy: enemy ? 60 : Math.min(ENERGY_MAX, 60 + (progress.startEnergy || 0)),
    effects: {},
    enemy,
    level,
    evolutionStage,
    damageMult: (enemy ? 1 : 1 + (level - 1) * 0.005 + (progress.damageBonus || 0)) * (1 + evolutionStage * 0.12),
    ultimateBonus: enemy ? 0 : progress.ultimateBonus || 0,
    transformMode: null,
    transformUsed: false,
    transformTurns: 0,
  };
}
async function startCampaign() {
  state.unlocked = [...new Set([...state.unlocked, ...state.selected])];
  state.selected.forEach((key, index) => ensureIndividual(key, { starter: index === 0 }));
  state.teamIds = state.selected.map((key) => activeIndividualFor(key)?.id).filter(Boolean);
  state.teamBuilderMode = "team";
  state.playerTeam = state.selected.map((k) => unit(k));
  openWorldMap();
  autoSave(false);
  startGuide("world");
}
function openTeamBuilder(unlockedKey = null) {
  state.teamBuilderMode = "team";
  state.selected = state.selected.filter((key) => state.unlocked.includes(key)).slice(0, 3);
  if (unlockedKey) rosterPage = Math.max(0, Math.floor(state.unlocked.indexOf(unlockedKey) / ROSTER_PAGE_SIZE));
  renderRoster();
  ui.roster.querySelectorAll(".mon-card").forEach((card) => card.classList.toggle("selected", state.selected.includes(card.dataset.mon)));
  ui.teamTitle.textContent = unlockedKey ? `新伙伴解锁：${formFor(unlockedKey).name}` : "调整出战队伍";
  ui.pickHint.textContent = `已选择 ${state.selected.length} / 3 · 至少选择 1 只`;
  ui.confirm.textContent = "进入下一战 →";
  ui.confirm.disabled = state.selected.length < 1;
  showScreen(ui.select);
}
async function startBattle() {
  const stage = CAMPAIGN[state.battle % CAMPAIGN.length];
  state.relics = [...new Set(state.selected.map((key) => activeIndividualFor(key)?.equipmentKey).filter(Boolean))];
  state.playerTeam = state.selected.map((key) => unit(key));
  const enemyCount = state.battle === 0 ? 1 : state.battle === 1 ? 2 : 3;
  if (state.pendingEncounter?.keys?.length) {
    state.enemyTeam = state.pendingEncounter.keys.map((key) => unit(key, true, state.pendingEncounter.stage ?? 0));
    if (state.pendingEncounter.boss) state.enemyTeam[state.enemyTeam.length - 1].effects.boss = true;
  } else {
    state.enemyTeam = enemyKeysForCurrentTeam(enemyCount).map((k) => unit(k, true));
  }
  state.busy = true;
  ui.loadText.textContent = "正在载入本场宝可梦…";
  await Promise.all([...state.playerTeam, ...state.enemyTeam].map((member) => ensureModelStage(member.key, member.evolutionStage)));
  state.playerTeam.forEach((u) => {
    u.hp = u.maxHp;
    u.energy = Math.min(ENERGY_MAX, 60 + (progressFor(u.key).startEnergy || 0));
    u.effects = {};
  });
  state.pIndex = 0;
  state.eIndex = 0;
  state.round = 1;
  state.turns = 0;
  state.freeSwitchUsed = false;
  state.battleLoot = { coins: 0, exp: 0, drops: [] };
  lastDamageCalculation = "";
  state.running = true;
  state.busy = false;
  setArena(state.pendingEncounter?.arena || REGION_ARENAS[state.route.region] || stage.arena);
  ui.battleCount.textContent = `挑战 ${state.battle + 1} / ${CAMPAIGN.length}`;
  showScreen(null);
  ui.battleUi.classList.add("is-visible");
  spawnActors();
  renderBattle();
  ui.effect.textContent = matchupText(activeP(), activeE());
  autoSave(true);
  void openingCamera();
  log(`${stage.name} 向你发起挑战`);
  startGuide(state.pendingEncounter?.type === "wild" ? "capture" : "battle");
}
function activeP() {
  return state.playerTeam[state.pIndex];
}
function activeE() {
  return state.enemyTeam[state.eIndex];
}
function spawnActors() {
  actors.clear();
  const p = models[activeP().key],
    e = models[activeE().key];
  p.position.set(-3.25, 0, 1.1);
  e.position.set(3.25, 0, -1.05);
  p.rotation.y = MONS[activeP().key].rot;
  e.rotation.y = -1.35;
  p.scale.setScalar(1);
  e.scale.setScalar(1);
  actors.add(p, e);
  p.userData.base = p.position.clone();
  e.userData.base = e.position.clone();
}
function renderBattle() {
  const p = activeP(),
    e = activeE(),
    pd = MONS[p.key],
    ed = MONS[e.key];
  ui.pName.textContent = p.name;
  ui.eName.textContent = e.name;
  ui.pType.textContent = `${p.type}属性`;
  ui.eType.textContent = `${e.type}属性`;
  ui.pHp.style.transform = `scaleX(${Math.max(0, p.hp / p.maxHp)})`;
  ui.eHp.style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`;
  ui.pHpText.textContent = `${Math.max(0, p.hp)} / ${p.maxHp}`;
  ui.eHpText.textContent = `${Math.max(0, e.hp)} / ${e.maxHp}`;
  ui.pEnergy.style.transform = `scaleX(${p.energy / ENERGY_MAX})`;
  ui.eEnergy.style.transform = `scaleX(${e.energy / ENERGY_MAX})`;
  const playerProgress = progressFor(p.key);
  ui.pStatus.textContent = `Lv.${playerProgress.level} · EXP ${playerProgress.level >= 100 ? "MAX" : `${playerProgress.exp}/${expNeeded(playerProgress.level)}`} · 能量 ${p.energy}/${ENERGY_MAX}${status(p)}`;
  ui.eStatus.textContent = `能量 ${e.energy}/${ENERGY_MAX}${status(e)}`;
  const transform = TRANSFORM_FORMS[p.key];
  const finalStage = p.evolutionStage >= EVOLUTION_LINES[p.key].length - 1;
  const transformReady = Boolean(transform && finalStage && progressFor(p.key).transformation === transform.mode && !p.transformUsed);
  ui.transformAction.hidden = !transform || !state.running;
  ui.transformAction.disabled = !transformReady || state.busy;
  if (transform) ui.transformAction.textContent = transformReady
    ? `${transform.label} · ${transform.move.name}`
    : !finalStage ? `${transform.label} · 需最终进化` : progressFor(p.key).transformation !== transform.mode ? `${transform.label} · 需在个人主页觉醒` : "本场已使用觉醒";
  ui.round.textContent = `回合 ${state.round}`;
  $("#pokeBallCount").textContent = `×${state.inventory.pokeBall || 0}`;
  $("#masterBallCount").textContent = `×${state.inventory.masterBall || 0}`;
  const eligibility = captureEligibility({ evolutionStage: e.evolutionStage, legendary: Boolean(MONS[e.key].legendary), boss: Boolean(e.effects.boss || (CAMPAIGN[state.battle]?.boss && state.eIndex === state.enemyTeam.length - 1)) });
  ui.captureActions.title = eligibility.reason;
  ui.captureActions.querySelector('[data-ball="poke"]').disabled = state.busy || !state.inventory.pokeBall || !eligibility.allowed;
  ui.captureActions.querySelector('[data-ball="master"]').disabled = state.busy || !state.inventory.masterBall || !eligibility.allowed;
  ui.moves.innerHTML = movesForUnit(p)
    .map(
      (m, i) => {
        const estimate = m.power ? estimateDamage(m, p, e) : null;
        const result = estimate ? `预计 ${estimate.low}-${estimate.high}` : moveDescription(m);
        return `<button class="move ${TYPES[m.type].strong.includes(e.type) ? "type-advantage" : ""}" data-move="${i}" style="--move:#${TYPES[m.type].color.toString(16).padStart(6, "0")}" aria-label="${m.name}，潜能${m.potential}，${m.type}属性，威力${m.power || "无"}，${result}，${m.cost > p.energy ? "能量不足" : moveDescription(m)}" ${m.cost > p.energy ? "disabled" : ""}><i>${icon(m.type)}</i><span><b>${m.name}</b><small>潜能 ${m.potential} · ${m.type} · 威力 ${m.power || "—"} · ${result}<br>${moveDescription(m)}</small></span><em>${moveEnergyLabel(m)}</em></button>`;
      },
    )
    .join("");
  ui.bench.innerHTML = state.playerTeam
    .map(
      (u, i) =>
        `<button data-switch="${i}" class="${i === state.pIndex ? "active" : ""} ${u.hp <= 0 ? "fainted" : ""}" style="background-image:url('./assets/sprites/${formFor(u.key, u.evolutionStage).id}.png')"><span>Lv.${u.level} ${u.name}</span></button>`,
    )
    .join("");
  if (actors.children[0]?.userData.animator)
    actors.children[0].userData.animator.hpRatio = p.hp / p.maxHp;
  if (actors.children[1]?.userData.animator)
    actors.children[1].userData.animator.hpRatio = e.hp / e.maxHp;
}
function status(u) {
  const x = [];
  if (u.transformMode === "mega") x.push("Mega觉醒");
  if (u.transformMode === "gmax") x.push(`极巨${u.transformTurns}回合`);
  if (u.effects.burn) x.push("灼烧");
  if (u.effects.poison) x.push("中毒");
  if (u.effects.paralyze) x.push("麻痹");
  if (u.effects.guard) x.push("护盾");
  return x.length ? ` · ${x.join("/")}` : "";
}
function icon(t) {
  return {
    电: "⚡",
    火: "♨",
    草: "❋",
    水: "◉",
    幽灵: "●",
    格斗: "✦",
    一般: "◇",
    超能: "◈",
    龙: "◆",
    岩石: "⬟",
    钢: "▣",
    地面: "▲",
    恶: "◐",
  }[t];
}
function matchupText(attacker, defender) {
  if (TYPES[attacker.type].strong.includes(defender.type)) return `属性优势：${attacker.type}克制${defender.type} · 伤害 ×1.5`;
  if (TYPES[attacker.type].weak.includes(defender.type)) return `属性劣势：${attacker.type}对${defender.type}效果不佳`;
  return `${attacker.type}对${defender.type}为普通效果`;
}
function log(text) {
  const p = document.createElement("p");
  p.textContent = text;
  ui.log.insertBefore(p, ui.log.children[1]);
  while (ui.log.querySelectorAll("p").length > 3)
    ui.log.lastElementChild.remove();
}
function floatDamage(side, text, strong = false, heal = false, kind = "") {
  const el = document.createElement("div");
  el.className = `damage ${strong ? "strong" : ""} ${heal ? "heal" : ""} ${kind}`;
  el.textContent = text;
  el.style.left = (side === "p" ? 29 : 71) + "vw";
  el.style.top = "40vh";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}
function effectiveness(move, target) {
  const t = TYPES[move.type];
  return t.strong.includes(target.type)
    ? 1.5
    : t.weak.includes(target.type)
      ? 0.7
      : 1;
}
function equippedItem(unit) {
  if (!unit || unit.enemy) return null;
  return (unit.instanceId ? state.individuals[unit.instanceId] : activeIndividualFor(unit.key))?.equipmentKey || null;
}
function isSpecialMove(move) {
  return ["beam", "orb", "shadow", "water", "fire", "thunder", "leaves", "poison", "drain", "paralyze"].includes(move.vfx);
}
function rawDamage(move, attacker, target, roll = 1) {
  const combatLevel = 20 + attacker.level * 2;
  const attack = attacker.attack || MONS[attacker.key].atk;
  const defense = target.defense || MONS[target.key].def;
  return (
    ((((2 * combatLevel) / 5 + 2) * move.power * attack) / Math.max(1, defense) / 50 + 6) *
    effectiveness(move, target) *
    (attacker.damageMult || 1) *
    (equippedItem(attacker) === "wise-glasses" && isSpecialMove(move) ? 1.1 : 1) *
    (move.potential ? potentialDamageMultiplier(move.potential) : 1) *
    (move.signature ? 1 + (attacker.ultimateBonus || 0) : 1) *
    roll
  );
}
function estimateDamage(move, attacker, target) {
  if (!move.power) return { low: 0, high: 0 };
  const arena = CAMPAIGN[state.battle]?.arena;
  const field = (arena === "volcano" && move.type === "火") || (arena === "forest" && move.type === "草") ? 1.15 : 1;
  return {
    low: Math.max(1, Math.round(rawDamage(move, attacker, target, 0.92) * field * (target.effects.guard ? 0.5 : 1))),
    high: Math.max(1, Math.round(rawDamage(move, attacker, target, 1.08) * field * (target.effects.guard ? 0.5 : 1))),
  };
}
function damage(move, attacker, target) {
  const mult = effectiveness(move, target),
    crit = Math.random() < 0.1,
    arena = CAMPAIGN[state.battle].arena,
    field =
      (arena === "volcano" && move.type === "火") ||
      (arena === "forest" && move.type === "草")
        ? 1.15
        : 1;
  let n = Math.round(rawDamage(move, attacker, target, 0.92 + Math.random() * 0.16) * field * (crit ? 1.5 : 1));
  if (target.effects.guard) n = Math.ceil(n * 0.5);
  return { n: Math.max(1, n), mult, crit, attack: attacker.attack, defense: target.defense };
}
function aiMove() {
  const e = activeE(),
    moves = movesForUnit(e).filter((m) => m.cost <= e.energy);
  const attacks = moves.filter((m) => m.power);
  if (state.battle === 0 && attacks.length) return attacks[Math.floor(Math.random() * attacks.length)];
  if (attacks.length && Math.random() < 0.35) return attacks[Math.floor(Math.random() * attacks.length)];
  const effective = moves.filter((m) =>
    TYPES[m.type].strong.includes(activeP().type),
  );
  return (
    (effective.length ? effective : moves.filter((m) => m.power)).sort(
      (a, b) => b.power - a.power,
    )[0] || movesForUnit(e)[3]
  );
}
async function act(side, move) {
  const a = side === "p" ? activeP() : activeE(),
    t = side === "p" ? activeE() : activeP(),
    actor = side === "p" ? actors.children[0] : actors.children[1],
    target = side === "p" ? actors.children[1] : actors.children[0];
  if (a.effects.paralyze && Math.random() < 0.22) {
    ui.message.textContent = `${a.name} 因麻痹无法行动`;
    await wait(500);
    return;
  }
  a.energy = Math.max(0, a.energy - move.cost);
  ui.message.textContent = `${a.name} 使用了 ${move.name}！`;
  log(`${a.name} → ${move.name}`);
  battleEvent("prepare", { side, actor: a.key, target: t.key, move: move.name });
  playSound(moveSound(move), move.power >= 85 ? 0.65 : 0.5);
  await windup(actor, target);
  tone(
    (TYPES[move.type].color % 700) + 180,
    0.22,
    move.type === "火" ? "sawtooth" : "sine",
    0.06,
  );
  setActorState(actor, "attack");
  battleEvent("launch", { side, actor: a.key, target: t.key, move: move.name });
  if (a.transformMode && move.signature) {
    const color = TYPES[move.type].color;
    actionLight.color.set(color);
    actionLight.intensity = 42;
    burst(actor.position.clone().add(new THREE.Vector3(0, 2, 0)), color, state.quality === "LOW" ? 90 : 220);
    shake = Math.max(shake, 0.16);
  }
  await vfx(move, actor, target);
  if (a.transformMode && move.signature) {
    burst(target.position.clone().add(new THREE.Vector3(0, 1.7, 0)), 0xffffff, state.quality === "LOW" ? 100 : 260);
    playSound("heavy", 0.78, 0.72);
  }
  await recoverPose(actor);
  battleEvent("impact", { side, actor: a.key, target: t.key, move: move.name });
  if (move.vfx === "guard") {
    a.energy = Math.min(ENERGY_MAX, a.energy + 38);
    a.effects.guard = 1;
    floatDamage(side, "+38", false, true);
  } else if (move.vfx === "heal") {
    const n = Math.round(a.maxHp * 0.28);
    a.hp = Math.min(a.maxHp, a.hp + n);
    a.energy = Math.min(ENERGY_MAX, a.energy + 20);
    floatDamage(side, `+${n}`, false, true);
  } else if (move.vfx === "paralyze") {
    t.effects.paralyze = 3;
    ui.effect.textContent = "麻痹：速度降低并可能无法行动";
  } else if (move.vfx === "poison") {
    t.effects.poison = 3;
    ui.effect.textContent = "中毒：每回合持续损失生命";
  } else {
    await wait(80);
    const r = damage(move, a, t);
    t.hp -= r.n;
    if (side === "p" && equippedItem(a) === "shell-bell") {
      const healed = Math.max(1, Math.round(r.n * 0.12));
      a.hp = Math.min(a.maxHp, a.hp + healed);
      floatDamage("p", `贝壳之铃\n+${healed}`, false, true);
    }
    if (side === "e" && equippedItem(t) === "rocky-helmet") {
      const reflected = Math.max(1, Math.round(r.n * 0.18));
      a.hp -= reflected;
      floatDamage("e", `反伤\n-${reflected}`, true);
      ui.effect.textContent = `凸凸头盔反弹了 ${reflected} 点伤害`;
    }
    if (side === "e" && equippedItem(t) === "sitrus-berry" && t.hp > 0 && t.hp / t.maxHp < 0.35 && !t.effects.sitrusUsed) {
      const healed = Math.round(t.maxHp * 0.25);
      t.effects.sitrusUsed = true;
      t.hp = Math.min(t.maxHp, t.hp + healed);
      floatDamage("p", `文柚果\n+${healed}`, false, true);
    }
    battleEvent("damage", { side, actor: a.key, target: t.key, move: move.name, amount: r.n });
    if (move.type === "火" && Math.random() < 0.3) t.effects.burn = 3;
    if (move.vfx === "drain")
      a.hp = Math.min(a.maxHp, a.hp + Math.round(r.n * 0.4));
    if (a.transformMode === "mega" && move.signature) {
      a.energy = Math.min(ENERGY_MAX, a.energy + 12);
      ui.effect.textContent = "Mega共鸣：返还 12 点能量";
    }
    if (a.transformMode === "gmax" && move.signature) {
      t.effects.gmaxPressure = 2;
      t.defense = Math.max(1, Math.round(t.defense * 0.9));
      ui.effect.textContent = "极巨威压：目标防御降低 10%";
    }
    const damageLabel = r.crit && r.mult > 1 ? `暴击 · 效果拔群\n-${r.n}` : r.crit ? `暴击\n-${r.n}` : r.mult > 1 ? `效果拔群\n-${r.n}` : r.mult < 1 ? `效果不佳\n-${r.n}` : `-${r.n}`;
    const feedbackKind = r.crit ? "critical" : r.mult > 1 ? "effective" : r.mult < 1 ? "resisted" : "";
    floatDamage(side === "p" ? "e" : "p", damageLabel, r.mult > 1 || r.crit, false, feedbackKind);
    log(`${a.name}造成 ${r.n} 伤害 · 攻${r.attack}/防${r.defense} · 属性×${r.mult}${r.crit ? " · 暴击×1.5" : ""}`);
    const typeText = r.mult > 1 ? "效果拔群" : r.mult < 1 ? "效果不佳" : "普通效果";
    lastDamageCalculation = `${r.n}伤害 · 攻${r.attack}/防${r.defense} · 属性×${r.mult}${r.crit ? " · 暴击×1.5" : ""}`;
    ui.effect.textContent = `${typeText} · ${lastDamageCalculation}`;
    if (r.mult > 1) playSound("effective", 0.58, 1.08);
    if (r.crit) tone(920, 0.18, "square", 0.07);
    ui.flash.classList.remove("hit");
    void ui.flash.offsetWidth;
    ui.flash.classList.add("hit");
    playSound(r.n > 45 ? "heavy" : "light", 0.62, r.crit ? 0.82 : 1);
    playSound("ogaHurt", 0.24, side === "p" ? 1.08 : 0.92);
    await hitReact(target, actor);
    battleEvent("resolved", { side, actor: a.key, target: t.key, move: move.name });
  }
  renderBattle();
  await wait(420);
}
async function chooseMove(i) {
  if (state.busy || !state.running || gamePaused) return;
  const p = activeP(),
    pm = movesForUnit(p)[i];
  if (pm.cost > p.energy) return;
  state.busy = true;
  disableControls();
  const em = aiMove(),
    quickClaw = equippedItem(p) === "quick-claw" && Math.random() < 0.12,
    first =
      quickClaw || pm.priority > em.priority ||
      (pm.priority === em.priority &&
        p.speed >= activeE().speed)
        ? [
            ["p", pm],
            ["e", em],
          ]
        : [
            ["e", em],
            ["p", pm],
          ];
  if (quickClaw) {
    ui.effect.textContent = "先制之爪发动：本回合优先行动";
    log(`${p.name}的先制之爪发动了`);
  }
  for (const [side, mv] of first) {
    if (activeP().hp <= 0 || activeE().hp <= 0) break;
    await act(side, mv);
  }
  await resolveTurn();
  skipAnimations = false;
  $("#skip").textContent = "跳过动画";
}
async function activateTransformation() {
  if (state.busy || !state.running || gamePaused) return;
  const player = activeP();
  const form = TRANSFORM_FORMS[player.key];
  const finalStage = player.evolutionStage >= EVOLUTION_LINES[player.key].length - 1;
  if (!form || !finalStage || progressFor(player.key).transformation !== form.mode || player.transformUsed) {
    ui.message.textContent = !form ? "该宝可梦没有觉醒形态" : !finalStage ? "需要先完成最终进化" : player.transformUsed ? "本场已经使用过觉醒" : "请先在宝可梦个人主页使用觉醒核心";
    return;
  }
  state.busy = true;
  disableControls();
  ui.message.textContent = `${player.name}正在释放${form.label}之力！`;
  try {
    await ensureTransformModel(player.key);
    const actor = actors.children[0];
    await cam(form.mode === "gmax" ? new THREE.Vector3(-5.2, 6.5, 13.8) : new THREE.Vector3(-4.8, 3.8, 9.2), actor.position.clone().add(new THREE.Vector3(0, form.mode === "gmax" ? 3.2 : 1.8, 0)), 0.3);
    actionLight.color.set(form.mode === "mega" ? 0x65e9ff : 0xff426d);
    actionLight.intensity = 46;
    burst(actor.position.clone().add(new THREE.Vector3(0, 2, 0)), form.mode === "mega" ? 0x65e9ff : 0xff426d, state.quality === "LOW" ? 120 : 320);
    ui.flash.classList.remove("transform-hit");
    void ui.flash.offsetWidth;
    ui.flash.classList.add("transform-hit");
    await wait(360);
    player.transformBase = {
      name: player.name,
      maxHp: player.maxHp,
      attack: player.attack,
      defense: player.defense,
      damageMult: player.damageMult,
    };
    player.transformMode = form.mode;
    player.transformUsed = true;
    player.name = form.mode === "mega" ? `Mega${player.name}` : `极巨${player.name}`;
    if (form.mode === "mega") {
      player.attack = Math.round(player.attack * 1.22);
      player.defense = Math.round(player.defense * 1.15);
    } else {
      const hpRatio = player.hp / player.maxHp;
      player.maxHp = Math.round(player.maxHp * 1.5);
      player.hp = Math.max(1, Math.round(player.maxHp * hpRatio));
      player.damageMult *= 1.12;
      player.transformTurns = 3;
    }
    spawnActors();
    burst(actors.children[0].position.clone().add(new THREE.Vector3(0, 2, 0)), 0xffffff, state.quality === "LOW" ? 80 : 180);
    ui.message.textContent = `${player.name}登场！专属招式 ${form.move.name} 已解锁`;
    ui.effect.textContent = form.mode === "mega" ? "Mega强化：攻击 +22% · 防御 +15%" : "极巨强化：生命 +50% · 伤害 +12% · 持续3回合";
    playSound("confirm", 0.75, 0.8);
    await cam(new THREE.Vector3(0, 5.6, 15.5), new THREE.Vector3(0, 1.8, 0), 0.35);
  } catch (error) {
    console.error("觉醒模型载入失败", error);
    ui.message.textContent = "觉醒资源载入失败，本回合可继续战斗";
  }
  state.busy = false;
  renderBattle();
  autoSave(true);
}
function tickTransformation() {
  const player = activeP();
  if (player.transformMode !== "gmax" || player.transformTurns <= 0) return;
  player.transformTurns--;
  if (player.transformTurns > 0) {
    ui.effect.textContent = `极巨化剩余 ${player.transformTurns} 回合`;
    return;
  }
  const base = player.transformBase;
  if (!base) return;
  const hpRatio = Math.max(0, player.hp) / Math.max(1, player.maxHp);
  player.name = base.name;
  player.maxHp = base.maxHp;
  player.hp = Math.round(base.maxHp * hpRatio);
  player.attack = base.attack;
  player.defense = base.defense;
  player.damageMult = base.damageMult;
  player.transformMode = null;
  spawnActors();
  burst(actors.children[0].position.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xff6b8b, state.quality === "LOW" ? 60 : 140);
  ui.message.textContent = `${player.name}的极巨化结束了`;
}
async function resolveTurn() {
  for (const [u, side] of [
    [activeP(), "p"],
    [activeE(), "e"],
  ]) {
    if (u.effects.burn) {
      u.hp -= 7;
      floatDamage(side, "-7");
    }
    if (u.effects.poison) {
      u.hp -= 9;
      floatDamage(side, "-9");
    }
    for (const k of ["burn", "poison", "paralyze"]) {
      if (u.effects[k] && !--u.effects[k]) delete u.effects[k];
    }
    delete u.effects.guard;
    u.energy = Math.min(ENERGY_MAX, u.energy + 10);
  }
  if (equippedItem(activeP()) === "leftovers" && activeP().hp > 0) {
    const healed = Math.max(1, Math.round(activeP().maxHp * 0.04));
    activeP().hp = Math.min(activeP().maxHp, activeP().hp + healed);
    floatDamage("p", `吃剩的东西\n+${healed}`, false, true);
  }
  tickTransformation();
  renderBattle();
  if (activeE().hp <= 0) {
    await faintEnemy();
    return;
  }
  if (activeP().hp <= 0) {
    await faintPlayer();
    return;
  }
  state.round++;
  state.turns++;
  state.busy = false;
  ui.message.textContent = "选择招式或切换宝可梦";
  ui.effect.textContent = lastDamageCalculation || matchupText(activeP(), activeE());
  await cam(
    new THREE.Vector3(0, 5.6, 15.5),
    new THREE.Vector3(0, 1.8, 0),
    0.35,
  );
  renderBattle();
  autoSave(true);
}
async function faintEnemy() {
  const captured = Boolean(activeE().captured);
  log(captured ? `成功收服 ${activeE().name}` : `${activeE().name} 失去战斗能力`);
  if (!captured) awardDefeatLoot();
  playSound("ogaFaint", 0.34, 1.05);
  await cam(
    new THREE.Vector3(4.8, 3.2, 8.8),
    actors.children[1].position.clone().add(new THREE.Vector3(0, 1.5, 0)),
    0.28,
  );
  burst(
    actors.children[1].position.clone().add(new THREE.Vector3(0, 2, 0)),
    0xffffff,
    300,
  );
  setActorState(actors.children[1], "faint");
  await wait(240);
  await recallActor(actors.children[1]);
  await wait(260);
  if (state.eIndex < state.enemyTeam.length - 1) {
    await chooseMiniReward();
    state.eIndex++;
    spawnActors();
    renderBattle();
    ui.message.textContent = `对手派出了 ${activeE().name}`;
    state.busy = false;
    autoSave(true);
  } else {
    setActorState(actors.children[0], "victory");
    await wait(950);
    finishBattle(true);
  }
}
function expNeeded(level) {
  return coreExpNeeded(level);
}
function grantExperience(key, amount) {
  const progress = progressFor(key);
  if (progress.level >= 100) return 0;
  progress.exp += amount;
  let levels = 0;
  while (progress.level < 100 && progress.exp >= expNeeded(progress.level)) {
    progress.exp -= expNeeded(progress.level);
    progress.level++;
    levels++;
  }
  if (progress.level >= 100) progress.exp = 0;
  syncIndividualProgress(key);
  return levels;
}
function showLootToast(coins, exp, drop = "") {
  ui.lootToast.querySelector("b").textContent = `金币 +${coins}`;
  ui.lootToast.querySelector("span").textContent = `全队经验 +${exp}${drop ? ` · ${drop}` : ""}`;
  ui.lootToast.classList.remove("show");
  void ui.lootToast.offsetWidth;
  ui.lootToast.classList.add("show");
}
function awardDefeatLoot() {
  const claimKey = `defeat:${state.wins}:${state.battle}:${state.eIndex}`;
  if (!claimOnce(state.rewardClaims, claimKey)) return;
  const region = Math.min(3, state.route.region || Math.floor(state.battle / 3));
  const coins = 8 + region * 2;
  const exp = 18 + region * 4;
  state.coins += coins;
  state.battleLoot.coins += coins;
  state.battleLoot.exp += exp;
  state.selected.forEach((key) => grantExperience(key, exp));
  let drop = "";
  playSound("ogaCoins", 0.38, 1.08);
  if (Math.random() < 0.18) {
    const item = Math.random() < 0.55 ? "pokeBall" : "potion";
    state.inventory[item] = (state.inventory[item] || 0) + 1;
    drop = item === "pokeBall" ? "掉落精灵球 ×1" : "掉落好伤药 ×1";
    state.battleLoot.drops.push(drop);
  }
  showLootToast(coins, exp, drop);
  log(`战利品：金币 +${coins} · 全队经验 +${exp}${drop ? ` · ${drop}` : ""}`);
  ui.effect.textContent = `战利品到账 · 金币 +${coins} · 经验 +${exp}`;
  autoSave(true);
}
function captureBallModel(master = false) {
  const source = models[`item:${master ? "masterball" : "pokeball"}`];
  if (source) {
    const clone = cloneSkeleton(source);
    clone.userData.sharedAsset = true;
    return clone;
  }
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: master ? 0x8d46d8 : 0xe83d3d, roughness: 0.28, metalness: 0.25 }));
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf5f6fa, roughness: 0.3, metalness: 0.18 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.035, 8, 24), new THREE.MeshStandardMaterial({ color: 0x141722 }));
  band.rotation.x = Math.PI / 2;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  button.position.z = 0.275;
  group.add(top, bottom, band, button);
  return group;
}
async function throwCaptureBall(master) {
  const ball = captureBallModel(master);
  fx.add(ball);
  const start = new THREE.Vector3(-3.6, 1.4, 2.2);
  const end = actors.children[1].position.clone().add(new THREE.Vector3(0, 1.5, 0));
  await tween(0.75, (value) => {
    ball.position.lerpVectors(start, end, value);
    ball.position.y += Math.sin(value * Math.PI) * 3.2;
    ball.rotation.x += 0.18;
    ball.rotation.z += 0.24;
  });
  burst(end, master ? 0xc56cff : 0xfff2a8, state.quality === "LOW" ? 80 : 180);
  fx.remove(ball);
  if (!ball.userData.sharedAsset) ball.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); });
  await wait(350);
}
function registerCapturedIndividual(key) {
  const firstCapture = !state.collection[key]?.length;
  const individual = ensureIndividual(key, { forceNew: true });
  if (!state.unlocked.includes(key)) state.unlocked.push(key);
  if (!state.seen.includes(key)) state.seen.push(key);
  state.progression[key] ||= { level: 1, exp: 0, evolutionStage: 0, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
  if (firstCapture) state.activeIndividuals[key] = individual.id;
  return { individual, firstCapture };
}
function resolveDuplicateCapture(individual) {
  const ids = state.collection[individual.speciesKey] || [];
  if (ids.length <= 1) return Promise.resolve("新伙伴已进入背包 → 宝可梦");
  const current = activeIndividualFor(individual.speciesKey);
  const donorMove = Object.entries(individual.skillPotential).sort((a, b) => b[1] - a[1])[0];
  const currentValue = current?.skillPotential?.[donorMove?.[0]] || 50;
  const gain = extractionGain(donorMove?.[1] || 50, currentValue, true);
  ui.miniRewardKicker.textContent = "DUPLICATE CAPTURE";
  ui.miniRewardTitle.textContent = `重复收服 · ${formFor(individual.speciesKey).name}`;
  ui.miniRewardText.textContent = `最高潜能：${donorMove?.[0]} ${donorMove?.[1]}。保留为独立个体，或提取给当前培养个体。`;
  ui.miniRewardChoices.innerHTML = `<button data-duplicate="keep"><b>保留新个体</b><small>独立进入背包，可设为主培养个体</small></button><button data-duplicate="extract"><b>提取潜能基因</b><small>${gain ? `${donorMove[0]} 潜能 +${gain}` : "技能记忆 +1"} · 属性基因 +${MONS[individual.speciesKey].legendary ? 2 : 1}</small></button>`;
  ui.miniReward.classList.add("show");
  return new Promise((resolve) => {
    ui.miniRewardChoices.onclick = (event) => {
      const button = event.target.closest("button[data-duplicate]");
      if (!button) return;
      let result = "新个体已保留在背包";
      if (button.dataset.duplicate === "extract") {
        if (gain && current) current.skillPotential[donorMove[0]] = Math.min(299, currentValue + gain);
        else state.materials.memory += 1;
        state.materials.gene += MONS[individual.speciesKey].legendary ? 2 : 1;
        if (MONS[individual.speciesKey].legendary) state.materials.memory += 2;
        state.collection[individual.speciesKey] = ids.filter((id) => id !== individual.id);
        delete state.individuals[individual.id];
        result = gain ? `提取完成：${donorMove[0]} 潜能 +${gain}` : "提取完成：技能记忆 +1";
      }
      ui.miniReward.classList.remove("show");
      ui.miniRewardChoices.onclick = null;
      autoSave(true);
      resolve(result);
    };
  });
}
async function attemptCapture(kind) {
  if (state.busy || !state.running || gamePaused) return;
  const master = kind === "master";
  const inventoryKey = master ? "masterBall" : "pokeBall";
  if (!state.inventory[inventoryKey]) return;
  const target = activeE();
  const eligibility = captureEligibility({
    evolutionStage: target.evolutionStage,
    legendary: Boolean(MONS[target.key].legendary),
    boss: Boolean(target.effects.boss || (CAMPAIGN[state.battle]?.boss && state.eIndex === state.enemyTeam.length - 1)),
  });
  if (!eligibility.allowed) {
    ui.message.textContent = eligibility.reason;
    ui.effect.textContent = "精灵球未消耗";
    return;
  }
  state.busy = true;
  disableControls();
  state.inventory[inventoryKey]--;
  ui.message.textContent = `投出了${master ? "大师球" : "精灵球"}！`;
  await throwCaptureBall(master);
  const tutorialCapture = !state.tutorial.firsts?.captured && !MONS[target.key].legendary;
  let chance = captureChance({
    ball: master ? "master" : "poke",
    hp: target.hp,
    maxHp: target.maxHp,
    status: Boolean(target.effects.paralyze || target.effects.poison),
    legendary: Boolean(MONS[target.key].legendary),
  });
  if (tutorialCapture && !master) chance = Math.max(0.9, chance);
  if (Math.random() <= chance) {
    target.captured = true;
    target.hp = 0;
    const { individual, firstCapture } = registerCapturedIndividual(target.key);
    state.tutorial.firsts.captured = true;
    ui.message.textContent = `成功收服 ${target.name}！已进入 背包 → 宝可梦`;
    playSound("confirm", 0.72, 1.08);
    if (!firstCapture) ui.effect.textContent = await resolveDuplicateCapture(individual);
    renderPokedex();
    await faintEnemy();
    return;
  }
  ui.message.textContent = `${target.name}挣脱了！捕获率 ${Math.round(chance * 100)}%`;
  log(`捕获失败 · ${Math.round(chance * 100)}%`);
  if (tutorialCapture) {
    state.inventory[inventoryKey]++;
    state.busy = false;
    ui.effect.textContent = "教学保护：精灵球已返还，可以立即重试";
    renderBattle();
    autoSave(true);
    return;
  }
  await wait(450);
  await act("e", aiMove());
  await resolveTurn();
}
function chooseMiniReward() {
  ui.miniRewardKicker.textContent = "QUICK REWARD";
  ui.miniRewardTitle.textContent = "战术路线三选一";
  ui.miniRewardText.textContent = "选择会影响本场后续战斗：续航、爆发、防守、连击或捕获资源。";
  const choices = [
    { id: "heal", title: "[续航] 活力树果", text: "存活队员恢复 18% 最大生命" },
    { id: "energy", title: "[连击] 能量共鸣", text: "存活队员获得 28 能量与 8% 速度" },
    { id: "rage", title: "[爆发] 战意余波", text: "本场全队伤害提高 15%，防御降低 5%" },
    { id: "guard", title: "[防守] 钢铁阵型", text: "本场全队防御提高 15%" },
    { id: "capture", title: "[捕获] 猎人补给", text: "获得精灵球 ×2，当前敌人捕获线索更清晰" },
  ];
  const offered = shuffled(choices).slice(0, 3);
  ui.miniRewardChoices.innerHTML = offered.map((choice) => `<button data-mini="${choice.id}"><b>${choice.title}</b><small>${choice.text}</small></button>`).join("");
  ui.miniReward.classList.add("show");
  return new Promise((resolve) => {
    ui.miniRewardChoices.onclick = (event) => {
      const button = event.target.closest("button[data-mini]");
      if (!button) return;
      if (button.dataset.mini === "heal") state.playerTeam.filter((unit) => unit.hp > 0).forEach((unit) => unit.hp = Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * 0.18)));
      if (button.dataset.mini === "energy") state.playerTeam.filter((unit) => unit.hp > 0).forEach((unit) => unit.energy = Math.min(ENERGY_MAX, unit.energy + 28));
      if (button.dataset.mini === "energy") state.playerTeam.filter((unit) => unit.hp > 0).forEach((unit) => unit.speed = Math.round(unit.speed * 1.08));
      if (button.dataset.mini === "rage") state.playerTeam.filter((unit) => unit.hp > 0).forEach((unit) => { unit.damageMult *= 1.15; unit.defense = Math.max(1, Math.round(unit.defense * 0.95)); });
      if (button.dataset.mini === "guard") state.playerTeam.filter((unit) => unit.hp > 0).forEach((unit) => unit.defense = Math.round(unit.defense * 1.15));
      if (button.dataset.mini === "capture") state.inventory.pokeBall = (state.inventory.pokeBall || 0) + 2;
      ui.miniReward.classList.remove("show");
      ui.miniRewardChoices.onclick = null;
      renderBattle();
      autoSave(true);
      playSound("confirm", 0.58);
      resolve();
    };
  });
}
async function faintPlayer() {
  log(`${activeP().name} 失去战斗能力`);
  playSound("ogaFaint", 0.34, 0.92);
  await cam(
    new THREE.Vector3(-4.8, 3.2, 8.8),
    actors.children[0].position.clone().add(new THREE.Vector3(0, 1.5, 0)),
    0.28,
  );
  setActorState(actors.children[0], "faint");
  await wait(240);
  await recallActor(actors.children[0]);
  await wait(260);
  const next = state.playerTeam.findIndex((u) => u.hp > 0);
  if (next >= 0) {
    state.pIndex = next;
    spawnActors();
    renderBattle();
    ui.message.textContent = `去吧，${activeP().name}！`;
    state.busy = false;
    autoSave(true);
  } else {
    setActorState(actors.children[1], "victory");
    await wait(950);
    finishBattle(false);
  }
}
async function switchMon(i) {
  if (state.busy || gamePaused || i === state.pIndex || state.playerTeam[i].hp <= 0) return;
  if (activeP().transformMode === "gmax") {
    ui.message.textContent = `极巨化剩余 ${activeP().transformTurns} 回合，期间无法更换`;
    return;
  }
  state.busy = true;
  disableControls();
  setActorState(actors.children[0], "switch_out");
  await cam(
    new THREE.Vector3(-5.2, 3.8, 9.5),
    actors.children[0].position.clone().add(new THREE.Vector3(0, 1.4, 0)),
    0.24,
  );
  burst(
    actors.children[0].position.clone().add(new THREE.Vector3(0, 2, 0)),
    0x65dfff,
    180,
  );
  await wait(350);
  state.pIndex = i;
  playSound("switch", 0.62);
  spawnActors();
  renderBattle();
  ui.effect.textContent = matchupText(activeP(), activeE());
  const freeNewcomerSwitch = state.battle === 1 && !state.freeSwitchUsed;
  state.freeSwitchUsed = true;
  ui.message.textContent = freeNewcomerSwitch ? `新手保护：${activeP().name}安全登场` : `去吧，${activeP().name}！换人消耗本回合`;
  log(freeNewcomerSwitch ? "本次首次换人触发新手保护，对手不会攻击" : "更换宝可梦消耗回合，对手立即行动");
  await wait(450);
  if (!freeNewcomerSwitch) await act("e", aiMove());
  await resolveTurn();
}
function disableControls() {
  ui.moves.querySelectorAll("button").forEach((b) => (b.disabled = true));
  ui.bench.querySelectorAll("button").forEach((b) => (b.disabled = true));
  ui.transformAction.hidden = true;
}
function progressFor(key) {
  const progress = (state.progression[key] ||= {
    level: 1,
    evolutionStage: 0,
    hpBonus: 0,
    damageBonus: 0,
    startEnergy: 0,
    ultimateBonus: 0,
  });
  progress.transformation ??= null;
  progress.exp ??= 0;
  progress.level = Math.min(100, Math.max(1, progress.level || 1));
  return progress;
}
function createRewards() {
  const focusKey = state.selected[state.wins % state.selected.length];
  const focus = formFor(focusKey, progressFor(focusKey).evolutionStage).name;
  const pool = [
    { id: "signature", key: focusKey, icon: "✦", title: `${focus}·技能核心`, text: "强化该角色的核心打法。" },
    { id: "vitality", icon: "♥", title: "生命结晶", text: "全队最大生命提高 10%。" },
    { id: "ultimate", icon: "◆", title: "终极招式秘典", text: "全队第一招伤害提高 15%。" },
    { id: "coins", amount: 45, icon: "◈", title: "联盟金币袋", text: "立即获得 45 金币。" },
    { id: "smallCandy", amount: 1, icon: "▲", title: "小型经验糖果", text: "进入背包，可令指定伙伴获得 500 经验。" },
    { id: "balls", amount: 2, icon: "●", title: "精灵球补给", text: "获得 2 个精灵球。" },
    { id: "potion", amount: 1, icon: "+", title: "好伤药", text: "进入背包，回复单体 30% 生命。" },
  ];
  const availableRelics = RELICS.filter((relic) => !state.relics.includes(relic.key));
  if (availableRelics.length) {
    const relic = availableRelics[state.wins % availableRelics.length];
    pool.push({ id: "relic", relic: relic.key, stone: relic.key, icon: "▣", rare: true, title: relic.name, text: relic.text });
  }
  if (state.wins % 10 === 0) pool.push({ id: "master", amount: 1, icon: "M", rare: true, title: "大师球", text: "捕获必定成功，仅可使用一次。" });
  return shuffled(pool).slice(0, 3);
}
function showRewards() {
  showScreen(ui.reward);
  startGuide("reward");
  ui.levelSummary.textContent = `本场金币 +${state.battleLoot.coins} · 全队经验 +${state.battleLoot.exp} · 当前金币 ${state.coins}`;
  const revealed = state.chestState === "choice";
  ui.chestOpen.hidden = revealed;
  ui.chestOpen.classList.remove("opening", "revealed");
  ui.chestSkip.hidden = true;
  ui.rewardChoices.hidden = !revealed;
  ui.rewardChoices.innerHTML = "";
  if (revealed) renderRewardCards();
  if (state.chestState === "opening") setTimeout(revealChest, 80);
}
function renderRewardCards() {
  ui.rewardChoices.innerHTML = state.pendingRewards.map((reward, index) => `<button class="reward-card ${reward.rare ? "rare" : ""}" data-reward="${index}">${reward.stone ? `<img src="./assets/items/${reward.stone}.png" alt="${reward.title}">` : `<i>${reward.icon}</i>`}<b>${reward.title}</b><small>${reward.text}</small><em>${reward.rare ? "稀有战利品" : "宝箱奖励"}</em></button>`).join("");
}
function evolutionWhite(actor, amount, originals) {
  actor.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      if (!originals.has(material)) originals.set(material, {
        color: material.color?.clone(),
        emissive: material.emissive?.clone(),
        emissiveIntensity: material.emissiveIntensity || 0,
      });
      const original = originals.get(material);
      if (material.color && original.color) material.color.copy(original.color).lerp(new THREE.Color(0xffffff), amount);
      if (material.emissive) material.emissive.copy(original.emissive || new THREE.Color()).lerp(new THREE.Color(0xffffff), amount);
      material.emissiveIntensity = original.emissiveIntensity + amount * 3.2;
      material.needsUpdate = true;
    });
  });
}
function evolutionActor(key) {
  const unitData = unit(key);
  const actor = cloneActorModel(modelForUnit(unitData));
  actor.rotation.y = MONS[key].rot;
  actors.clear();
  actors.add(actor);
  alignActorToSlot(actor, new THREE.Vector3(0, 0, 0));
  setupActorAnimation(actor, unitData, "p");
  return actor;
}
async function playEvolution(key) {
  const progress = progressFor(key);
  const oldName = formFor(key, progress.evolutionStage).name;
  const newName = formFor(key, progress.evolutionStage + 1).name;
  showScreen(null);
  const oldActor = evolutionActor(key);
  const oldMaterials = new Map();
  ui.evolutionStone.src = `./assets/items/${evolutionItemFor(key, progress.evolutionStage).file}.png`;
  ui.evolutionTitle.textContent = `${oldName}正在进化`;
  ui.evolutionText.textContent = "进化能量正在重塑身体…";
  ui.evolutionOverlay.classList.add("show");
  await cam(new THREE.Vector3(0, 3.8, 10.5), new THREE.Vector3(0, 1.7, 0), 0.45);
  await tween(1.05, (value) => {
    evolutionWhite(oldActor, value, oldMaterials);
    oldActor.position.y = oldActor.userData.base.y + value * 0.55;
    oldActor.rotation.y = MONS[key].rot + Math.sin(value * Math.PI * 3) * 0.12;
    actionLight.position.copy(oldActor.position).add(new THREE.Vector3(0, 2, 2));
    actionLight.intensity = 18 + value * 42;
  });
  ui.evolutionOverlay.classList.add("flash");
  playSound("effective", 0.75, 1.22);
  await wait(220);
  await ensureModelStage(key, progress.evolutionStage + 1);
  progress.evolutionStage++;
  const newActor = evolutionActor(key);
  const newMaterials = new Map();
  evolutionWhite(newActor, 1, newMaterials);
  newActor.position.y = newActor.userData.base.y + 0.55;
  await wait(180);
  ui.evolutionOverlay.classList.remove("flash");
  await tween(1.1, (value) => {
    evolutionWhite(newActor, 1 - value, newMaterials);
    newActor.position.y = newActor.userData.base.y + (1 - value) * 0.55;
    actionLight.intensity = 55 * (1 - value);
  });
  ui.evolutionTitle.textContent = `进化成功 · ${newName}`;
  const learnedMove = movesForUnit(unit(key))[0];
  ui.evolutionText.textContent = `最大生命 +8% · 攻击倍率 +12% · 解锁${learnedMove.name}（威力 ${learnedMove.power}）`;
  setActorState(newActor, "victory");
  await wait(950);
  ui.evolutionOverlay.classList.remove("show");
  syncIndividualProgress(key);
  renderPokedex();
  autoSave(false);
  startGuide("evolution");
}
function showShop() {
  const stock = RELICS.filter((relic) => !state.relics.includes(relic.key)).slice(0, 2);
  const cores = state.unlocked.filter((key) => {
    const form = TRANSFORM_FORMS[key];
    return form && progressFor(key).evolutionStage >= EVOLUTION_LINES[key].length - 1 && !progressFor(key).transformation;
  }).slice(0, 2);
  ui.miniRewardKicker.textContent = "ROGUE SHOP";
  ui.miniRewardTitle.textContent = `巡回商店 · 金币 ${state.coins}`;
  ui.miniRewardText.textContent = "觉醒核心只能用金币购买；补给品购买后立即进入背包。";
  ui.miniRewardChoices.innerHTML = cores.map((key) => {
    const form = TRANSFORM_FORMS[key];
    return `<button data-core="${key}" ${state.coins < 420 ? "disabled" : ""}><b>${formFor(key, progressFor(key).evolutionStage).name}·${form.label}核心 · 420</b><small>永久解锁，每场战斗可使用一次</small></button>`;
  }).join("") + stock.map((relic) => `<button data-buy="${relic.key}" ${state.coins < 120 ? "disabled" : ""}><b>${relic.name} · 120</b><small>${relic.text}</small></button>`).join("") + `<button data-balls="poke" ${state.coins < 45 ? "disabled" : ""}><b>精灵球 ×3 · 45</b><small>生命越低越容易收服</small></button><button data-balls="master" ${state.coins < 500 ? "disabled" : ""}><b>大师球 ×1 · 500</b><small>捕获率 100%</small></button><button data-leave="1"><b>离开商店</b><small>保留金币前往下一场</small></button>`;
  ui.miniReward.classList.add("show");
  return new Promise((resolve) => {
    ui.miniRewardChoices.onclick = (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.core && state.coins >= 420) {
        state.coins -= 420;
        progressFor(button.dataset.core).transformation = TRANSFORM_FORMS[button.dataset.core].mode;
      } else if (button.dataset.buy && state.coins >= 120) {
        state.coins -= 120;
        state.relics.push(button.dataset.buy);
      } else if (button.dataset.balls === "poke" && state.coins >= 45) {
        state.coins -= 45;
        state.inventory.pokeBall += 3;
      } else if (button.dataset.balls === "master" && state.coins >= 500) {
        state.coins -= 500;
        state.inventory.masterBall += 1;
      }
      ui.miniReward.classList.remove("show");
      ui.miniRewardChoices.onclick = null;
      resolve();
    };
  });
}
function showHiddenEvent() {
  const available = RELICS.filter((relic) => !state.relics.includes(relic.key));
  if (!available.length) return Promise.resolve();
  const relic = available[Math.floor(Math.random() * available.length)];
  ui.miniRewardKicker.textContent = "HIDDEN EVENT";
  ui.miniRewardTitle.textContent = "草丛中的遗失背包";
  ui.miniRewardText.textContent = "背包散发着奇怪的光，你只能选择一种处理方式。";
  ui.miniRewardChoices.innerHTML = `<button data-event="relic"><b>打开背包</b><small>获得未知永久道具</small></button><button data-event="coins"><b>交给管理员</b><small>获得金币 70</small></button>`;
  ui.miniReward.classList.add("show");
  return new Promise((resolve) => {
    ui.miniRewardChoices.onclick = (event) => {
      const button = event.target.closest("button[data-event]");
      if (!button) return;
      if (button.dataset.event === "relic") state.relics.push(relic.key);
      else state.coins += 70;
      ui.miniReward.classList.remove("show");
      ui.miniRewardChoices.onclick = null;
      resolve();
    };
  });
}
async function runPostBattleOpportunity() {
  return Promise.resolve();
}
async function applyReward(reward) {
  const claimKey = `chest:${state.chestId || `${state.wins}:${state.battle}`}`;
  if (!reward || !claimOnce(state.rewardClaims, claimKey)) return;
  if (reward.id === "stone") {
    await playEvolution(reward.key);
  } else if (reward.id === "transform") {
    progressFor(reward.key).transformation = TRANSFORM_FORMS[reward.key].mode;
  } else if (reward.id === "relic") {
    if (!state.relics.includes(reward.relic)) state.relics.push(reward.relic);
  } else if (reward.id === "vitality") {
    state.selected.forEach((key) => progressFor(key).hpBonus += 0.1);
  } else if (reward.id === "ultimate") {
    state.selected.forEach((key) => progressFor(key).ultimateBonus += 0.15);
  } else if (reward.id === "coins") {
    state.coins += reward.amount;
  } else if (reward.id === "exp") {
    state.selected.forEach((key) => grantExperience(key, reward.amount));
  } else if (reward.id === "smallCandy") {
    state.inventory.smallCandy = (state.inventory.smallCandy || 0) + reward.amount;
  } else if (reward.id === "balls") {
    state.inventory.pokeBall += reward.amount;
  } else if (reward.id === "master") {
    state.inventory.masterBall += reward.amount;
  } else if (reward.id === "potion") {
    state.inventory.potion = (state.inventory.potion || 0) + reward.amount;
  } else {
    const progress = progressFor(reward.key);
    const trait = {
      pikachu: () => progress.startEnergy = Math.min(40, progress.startEnergy + 15),
      charizard: () => progress.damageBonus += 0.16,
      venusaur: () => progress.hpBonus += 0.16,
      blastoise: () => progress.hpBonus += 0.2,
      gengar: () => progress.ultimateBonus += 0.28,
      lucario: () => { progress.damageBonus += 0.1; progress.ultimateBonus += 0.12; },
      mew: () => { progress.ultimateBonus += 0.3; progress.startEnergy = Math.min(40, progress.startEnergy + 10); },
      dragonite: () => progress.damageBonus += 0.18,
      garchomp: () => { progress.damageBonus += 0.14; progress.startEnergy = Math.min(40, progress.startEnergy + 8); },
      tyranitar: () => progress.hpBonus += 0.24,
      metagross: () => { progress.hpBonus += 0.14; progress.damageBonus += 0.08; },
      gyarados: () => progress.damageBonus += 0.2,
      mewtwo: () => progress.ultimateBonus += 0.2,
      rayquaza: () => progress.damageBonus += 0.14,
      lugia: () => progress.hpBonus += 0.16,
      hooh: () => { progress.damageBonus += 0.1; progress.hpBonus += 0.08; },
      kyogre: () => progress.ultimateBonus += 0.18,
      eevee: () => progress.startEnergy = Math.min(40, progress.startEnergy + 12),
      snorlax: () => progress.hpBonus += 0.2,
      gardevoir: () => progress.ultimateBonus += 0.18,
      scizor: () => progress.damageBonus += 0.12,
      greninja: () => { progress.damageBonus += 0.1; progress.startEnergy = Math.min(40, progress.startEnergy + 8); },
    }[reward.key];
    if (trait) trait();
    else progress.damageBonus += 0.08;
  }
  state.pendingRewards = [];
  state.chestState = "claimed";
  state.selected.forEach(syncIndividualProgress);
  if (state.battle >= CAMPAIGN.length) state.battle = 0;
  autoSave(false);
  await runPostBattleOpportunity();
  autoSave(false);
  openWorldMap();
  if (Number.isInteger(state.pendingRegionAdvance)) showRegionAdvancePrompt(state.pendingRegionAdvance);
}
function finishBattle(win) {
  state.running = false;
  state.busy = false;
  playSound(win ? "victoryMusic" : "defeatMusic", 0.72);
  showScreen(ui.result);
  if (win) {
    state.wins++;
    const region = Math.min(3, state.route.region || Math.floor(state.battle / 3));
    const claimKey = `clear:${state.wins}:${state.battle}`;
    const alreadyClaimed = !claimOnce(state.rewardClaims, claimKey);
    const clearCoins = alreadyClaimed ? 0 : 20 + region * 3;
    const clearExp = alreadyClaimed ? 0 : 15 + region * 3;
    state.coins += clearCoins;
    state.battleLoot.coins += clearCoins;
    state.battleLoot.exp += clearExp;
    state.selected.forEach((key) => grantExperience(key, clearExp));
    state.pendingRewards = createRewards();
    if (state.pendingEncounter?.boss) {
      const regionKey = REGIONS[state.route.region]?.key;
      if (regionKey && !state.route.cleared.includes(regionKey)) {
        state.route.cleared.push(regionKey);
        state.pendingRegionAdvance = state.route.region < REGIONS.length - 1 ? state.route.region + 1 : null;
      }
    }
    state.chestId = `${state.wins}:${state.battle}:${Date.now()}`;
    state.chestState = "closed";
    const champion = state.battle === CAMPAIGN.length - 1;
    ui.resultTitle.textContent = champion ? "联盟冠军" : "战斗胜利";
    ui.resultKicker.textContent =
      champion ? "CHAMPION" : "BATTLE COMPLETE";
    ui.resultText.textContent =
      champion
        ? `你率领队伍征服了全部竞技场。金币 +${state.battleLoot.coins}，经验 +${state.battleLoot.exp}。`
        : `战利品结算：金币 +${state.battleLoot.coins} · 全队经验 +${state.battleLoot.exp}。`;
    state.battle = Math.min(CAMPAIGN.length, state.battle + 1);
  } else {
    ui.resultTitle.textContent = "挑战失败";
    ui.resultKicker.textContent = "TRY AGAIN";
    ui.resultText.textContent = "调整属性搭配，再试一次。";
  }
  ui.stats.innerHTML = win ? `<div><b>+${state.battleLoot.coins}</b><span>获得金币</span></div><div><b>+${state.battleLoot.exp}</b><span>全队经验</span></div><div><b>${state.playerTeam.filter((x) => x.hp > 0).length}</b><span>存活队员</span></div>` : `<div><b>${state.turns + 1}</b><span>战斗回合</span></div><div><b>${state.wins}</b><span>累计胜利</span></div>`;
  ui.next.textContent =
    state.battle >= CAMPAIGN.length ? "开启冠军宝箱 →" : win ? "开启战利品宝箱 →" : "重试 →";
  localStorage.setItem(
    "pokemon-nexus-save",
    JSON.stringify({
      battle: state.battle >= CAMPAIGN.length ? 0 : state.battle,
      wins: state.wins,
      team: state.selected,
      quality: state.quality,
    }),
  );
  autoSave(false);
}

const singleModelSpawn = spawnActors;
function findBones(actor, pattern) {
  const bones = [];
  actor.traverse((node) => {
    if (node.isBone && pattern.test(node.name)) bones.push(node);
  });
  return bones;
}
function setupActorAnimation(actor, unit, side) {
  const groups = {
    head: findBones(actor, /head|jaw/i),
    spine: findBones(actor, /spine|waist|hips/i),
    leftArm: findBones(actor, /(^|_)l(arm|forearm|hand|shoulder)|^l(arm|forearm|hand|shoulder)/i),
    rightArm: findBones(actor, /(^|_)r(arm|forearm|hand|shoulder)|^r(arm|forearm|hand|shoulder)/i),
    ears: findBones(actor, /ear|feeler/i),
    wings: findBones(actor, /wing/i),
    tail: findBones(actor, /tail/i),
  };
  const all = [...new Set(Object.values(groups).flat())];
  const base = new Map(all.map((bone) => [bone, bone.rotation.clone()]));
  actor.userData.animator = {
    state: "enter",
    stateStarted: performance.now() / 1000,
    side,
    groups,
    base,
    hpRatio: unit.hp / unit.maxHp,
  };
}
function setActorState(actor, state) {
  if (!actor?.userData.animator) return;
  actor.userData.animator.state = state;
  actor.userData.animator.stateStarted = performance.now() / 1000;
}
function applyBoneOffset(bones, base, axis, amount) {
  for (const bone of bones) {
    const rest = base.get(bone);
    if (!rest) continue;
    bone.rotation.copy(rest);
    bone.rotation[axis] += amount;
  }
}
function updateActorAnimation(actor, time) {
  const anim = actor?.userData.animator;
  if (!anim) return;
  const { groups, base, side } = anim;
  const elapsed = time - anim.stateStarted;
  const breath = Math.sin(time * 2.4) * 0.045;
  const earWave = Math.sin(time * 3.2) * 0.08;
  for (const [bone, rest] of base) bone.rotation.copy(rest);
  let state = anim.state;
  if (state === "idle" && anim.hpRatio < 0.3) state = "low_hp";
  if (state === "enter") {
    const p = Math.min(1, elapsed / 0.65);
    actor.position.y = actor.userData.base.y + (1 - p) * 0.8;
    actor.rotation.z = side === "p" ? (1 - p) * -0.18 : (1 - p) * 0.18;
    if (p >= 1) setActorState(actor, "idle");
  } else if (state === "idle") {
    applyBoneOffset(groups.spine, base, "x", breath);
    applyBoneOffset(groups.head, base, "y", Math.sin(time * 1.3) * 0.035);
    applyBoneOffset(groups.ears, base, "z", earWave);
    applyBoneOffset(groups.wings, base, "y", Math.sin(time * 2.8) * 0.18);
    applyBoneOffset(groups.tail, base, "y", Math.sin(time * 2.1) * 0.12);
  } else if (state === "prepare") {
    const p = Math.min(1, elapsed / 0.22);
    applyBoneOffset(groups.spine, base, "x", -0.16 * p);
    applyBoneOffset(groups.head, base, "x", 0.1 * p);
    applyBoneOffset(groups.leftArm, base, "x", -0.35 * p);
    applyBoneOffset(groups.rightArm, base, "x", -0.35 * p);
    applyBoneOffset(groups.wings, base, "y", 0.28 * p);
  } else if (state === "attack") {
    const punch = Math.sin(Math.min(1, elapsed / 0.28) * Math.PI);
    applyBoneOffset(groups.spine, base, "x", 0.18 * punch);
    applyBoneOffset(groups.leftArm, base, "x", 0.72 * punch);
    applyBoneOffset(groups.rightArm, base, "x", 0.72 * punch);
    applyBoneOffset(groups.head, base, "x", -0.12 * punch);
    applyBoneOffset(groups.wings, base, "y", -0.35 * punch);
  } else if (state === "hit") {
    const recoil = Math.sin(Math.min(1, elapsed / 0.28) * Math.PI);
    applyBoneOffset(groups.spine, base, "x", -0.28 * recoil);
    applyBoneOffset(groups.head, base, "x", 0.22 * recoil);
    applyBoneOffset(groups.leftArm, base, "z", -0.22 * recoil);
    applyBoneOffset(groups.rightArm, base, "z", 0.22 * recoil);
  } else if (state === "low_hp") {
    applyBoneOffset(groups.spine, base, "x", -0.18 + breath * 1.8);
    applyBoneOffset(groups.head, base, "x", 0.14);
    applyBoneOffset(groups.wings, base, "y", Math.sin(time * 1.4) * 0.08);
  } else if (state === "faint") {
    const p = Math.min(1, elapsed / 1.35);
    actor.rotation.z = (side === "p" ? -1 : 1) * p * 1.25;
    actor.position.y = actor.userData.base.y - p * 0.35;
    actor.traverse((node) => {
      if (node.isMesh && node.material) {
        node.material.transparent = true;
        node.material.opacity = Math.max(0, 1 - Math.max(0, p - 0.55) / 0.45);
      }
    });
  } else if (state === "victory") {
    const lift = Math.abs(Math.sin(time * 3.1));
    applyBoneOffset(groups.leftArm, base, "z", -0.55 * lift);
    applyBoneOffset(groups.rightArm, base, "z", 0.55 * lift);
    applyBoneOffset(groups.wings, base, "y", Math.sin(time * 4) * 0.35);
    actor.position.y = actor.userData.base.y + lift * 0.08;
  } else if (state === "switch_out") {
    const p = Math.min(1, elapsed / 0.55);
    actor.position.y = actor.userData.base.y + p * 0.7;
    actor.rotation.y += (side === "p" ? -1 : 1) * 0.045;
  }
}
function alignActorToSlot(actor, slot) {
  actor.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(actor);
  const center = box.getCenter(new THREE.Vector3());
  actor.position.x += slot.x - center.x;
  actor.position.y += slot.y - box.min.y;
  actor.position.z += slot.z - center.z;
  actor.userData.base = actor.position.clone();
}
function cloneActorModel(source) {
  const actor = cloneSkeleton(source);
  actor.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    node.material = Array.isArray(node.material)
      ? node.material.map((material) => material.clone())
      : node.material.clone();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      material.opacity = 1;
      material.transparent = false;
      material.depthWrite = true;
      material.needsUpdate = true;
    });
  });
  return actor;
}
spawnActors = function () {
  actors.clear();
  const pu = activeP(),
    eu = activeE(),
    playerSource = modelForUnit(pu),
    enemySource = modelForUnit(eu),
    p = cloneActorModel(playerSource),
    e = cloneActorModel(enemySource);
  p.position.set(-4.2, 0, 1.35);
  e.position.set(4.2, 0, -1.35);
  p.rotation.y = MONS[pu.key].rot;
  e.rotation.y = -1.35;
  p.userData = { ...playerSource.userData, base: p.position.clone() };
  e.userData = { ...enemySource.userData, base: e.position.clone() };
  actors.add(p, e);
  alignActorToSlot(p, new THREE.Vector3(-4.2, 0, 1.35));
  alignActorToSlot(e, new THREE.Vector3(4.2, 0, -1.35));
  setupActorAnimation(p, pu, "p");
  setupActorAnimation(e, eu, "e");
};

const LEGACY_SAVE_KEY = "pokemon-nexus-save-v2";
const SAVE_INDEX_KEY = "pokemon-nexus-save-index";
const SLOT_PREFIX = "pokemon-nexus-save-slot-";
function emptySaveIndex() {
  return { version: 1, activeSlot: 1, slots: { 1: { exists: false }, 2: { exists: false }, 3: { exists: false } } };
}
function loadSaveIndex() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVE_INDEX_KEY) || "null");
    return parsed?.slots ? { ...emptySaveIndex(), ...parsed, slots: { ...emptySaveIndex().slots, ...parsed.slots } } : emptySaveIndex();
  } catch {
    return emptySaveIndex();
  }
}
let saveIndex = loadSaveIndex();
let activeSlot = Math.max(1, Math.min(3, Number(saveIndex.activeSlot) || 1));
const slotKey = (slot = activeSlot) => `${SLOT_PREFIX}${slot}`;
function persistSaveIndex() {
  saveIndex.activeSlot = activeSlot;
  localStorage.setItem(SAVE_INDEX_KEY, JSON.stringify(saveIndex));
}
function saveSummary(data, slot = activeSlot, name = null) {
  const levels = Object.values(data.progression || {}).map((progress) => progress.level || 1);
  const team = data.selected || [];
  return {
    exists: true,
    name: name || saveIndex.slots[slot]?.name || `冒险${slot}`,
    starterKey: team[0] || null,
    team: team.slice(0, 3),
    region: data.route?.region || 0,
    highestLevel: Math.max(1, ...levels),
    pokedexCaught: Object.keys(data.collection || {}).length,
    wins: data.wins || 0,
    savedAt: data.savedAt || new Date().toISOString(),
    saveVersion: data.version || BUILD_VERSION,
    status: data.inBattle ? "battle" : data.pendingRewards?.length ? "reward" : "world",
  };
}
function migrateLegacySaveToSlots() {
  const occupied = [1, 2, 3].some((slot) => Boolean(localStorage.getItem(slotKey(slot))));
  if (occupied) return;
  try {
    const legacy = JSON.parse(localStorage.getItem(LEGACY_SAVE_KEY) || "null");
    if (!legacy?.selected?.length) return;
    localStorage.setItem(`${LEGACY_SAVE_KEY}-build405-backup`, JSON.stringify(legacy));
    localStorage.setItem(slotKey(1), JSON.stringify(legacy));
    saveIndex.slots[1] = saveSummary(legacy, 1, "旧版冒险");
    activeSlot = 1;
    persistSaveIndex();
  } catch (error) {
    console.warn("旧存档迁移失败，原数据未修改", error);
  }
}
function savePayload(inBattle = state.running) {
  state.selected.forEach(syncIndividualProgress);
  return {
    version: BUILD_VERSION,
    savedAt: new Date().toISOString(),
    inBattle,
    selected: [...state.selected],
    battle: state.battle,
    wins: state.wins,
    round: state.round,
    turns: state.turns,
    pIndex: state.pIndex,
    eIndex: state.eIndex,
    playerTeam: JSON.parse(JSON.stringify(state.playerTeam)),
    enemyTeam: JSON.parse(JSON.stringify(state.enemyTeam)),
    quality: state.quality,
    soundOn,
    musicVolume,
    sfxVolume,
    animationSpeed,
    freeSwitchUsed: state.freeSwitchUsed,
    lastDamageCalculation,
    progression: JSON.parse(JSON.stringify(state.progression)),
    pendingRewards: JSON.parse(JSON.stringify(state.pendingRewards)),
    unlocked: [...state.unlocked],
    relics: [...state.relics],
    coins: state.coins,
    inventory: { ...state.inventory },
    materials: { ...state.materials },
    equipment: { ...state.equipment },
    individuals: JSON.parse(JSON.stringify(state.individuals)),
    collection: JSON.parse(JSON.stringify(state.collection)),
    activeIndividuals: { ...state.activeIndividuals },
    teamIds: [...state.teamIds],
    route: JSON.parse(JSON.stringify(state.route)),
    rewardClaims: { ...state.rewardClaims },
    seen: [...state.seen],
    chestState: state.chestState,
    chestId: state.chestId || null,
    pendingEncounter: state.pendingEncounter ? JSON.parse(JSON.stringify(state.pendingEncounter)) : null,
    pendingRegionAdvance: Number.isInteger(state.pendingRegionAdvance) ? state.pendingRegionAdvance : null,
    battleLoot: JSON.parse(JSON.stringify(state.battleLoot)),
    tutorial: JSON.parse(JSON.stringify(state.tutorial)),
    slot: activeSlot,
  };
}
function autoSave(inBattle = state.running) {
  if (!state.selected.length) return;
  const payload = savePayload(inBattle);
  localStorage.setItem(slotKey(), JSON.stringify(payload));
  saveIndex.slots[activeSlot] = saveSummary(payload, activeSlot);
  persistSaveIndex();
  localStorage.setItem(
    "pokemon-nexus-save",
    JSON.stringify({
      battle: state.battle,
      wins: state.wins,
      team: state.selected,
      quality: state.quality,
    }),
  );
  const badge = document.querySelector("#saveStatus");
  if (badge)
    badge.textContent = `存档${activeSlot}已保存 ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}
function getSave(slot = activeSlot) {
  try {
    const data = JSON.parse(localStorage.getItem(slotKey(slot)) || "null");
    return data?.version >= 2 && data.selected?.length >= 1 ? data : null;
  } catch {
    return null;
  }
}
async function resumeGame(data) {
  if ((data.version || 0) < BUILD_VERSION && !localStorage.getItem(`${slotKey()}-build38-backup`)) {
    localStorage.setItem(`${slotKey()}-build38-backup`, JSON.stringify(data));
  }
  data = migrateSave(data, moveNamesForSpecies);
  state.selected = [...data.selected];
  state.battle = Math.min(data.battle || 0, CAMPAIGN.length - 1);
  state.wins = data.wins || 0;
  state.progression = data.progression || {};
  state.pendingRewards = (data.pendingRewards || []).map((reward) => {
    if (reward.id === "transform") return { id: "coins", amount: 120, icon: "◈", title: "旧版觉醒补偿", text: "觉醒核心已迁移至商店，补偿 120 金币。" };
    if (reward.id === "stone") return { id: "exp", amount: 140, icon: "▲", title: "旧版进化补偿", text: "进化已改为等级条件，补偿全队 140 经验。" };
    return reward;
  });
  state.unlocked = data.unlocked?.length ? data.unlocked : [...data.selected];
  state.relics = Array.isArray(data.relics) ? [...data.relics] : [];
  state.coins = Number.isFinite(data.coins) ? data.coins : 0;
  state.inventory = { ...DEFAULT_INVENTORY, ...(data.inventory || {}) };
  state.materials = { gene: 0, memory: 0, ...(data.materials || {}) };
  state.equipment = { ...(data.equipment || {}) };
  state.individuals = { ...(data.individuals || {}) };
  state.collection = JSON.parse(JSON.stringify(data.collection || {}));
  state.activeIndividuals = { ...(data.activeIndividuals || {}) };
  Object.entries(state.activeIndividuals).forEach(([species, id]) => {
    const individual = state.individuals[id];
    if (individual && !individual.transformation && state.progression[species]?.transformation) individual.transformation = state.progression[species].transformation;
  });
  state.teamIds = [...(data.teamIds || [])];
  state.route = { region: 0, map: 0, x: 5, y: 6, cleared: [], opened: [], events: [], positions: {}, ...(data.route || {}) };
  state.rewardClaims = { ...(data.rewardClaims || {}) };
  state.seen = [...(data.seen || data.unlocked || [])];
  state.chestState = data.chestState || "closed";
  state.chestId = data.chestId || null;
  state.pendingEncounter = data.pendingEncounter || null;
  state.pendingRegionAdvance = Number.isInteger(data.pendingRegionAdvance) ? data.pendingRegionAdvance : null;
  state.battleLoot = data.battleLoot || { coins: 0, exp: 0, drops: [] };
  state.tutorial = { enabled: true, currentChapter: null, currentStep: 0, completed: [], skipped: [], hintsShown: {}, firsts: {}, ...(data.tutorial || {}) };
  soundOn = data.soundOn !== false;
  musicVolume = Number.isFinite(data.musicVolume) ? data.musicVolume : musicVolume;
  sfxVolume = Number.isFinite(data.sfxVolume) ? data.sfxVolume : sfxVolume;
  animationSpeed = data.animationSpeed === 2 ? 2 : 1;
  state.freeSwitchUsed = Boolean(data.freeSwitchUsed);
  lastDamageCalculation = data.lastDamageCalculation || "";
  syncBackgroundMusic();
  state.teamBuilderMode = "team";
  state.quality = data.quality || "HIGH";
  soundOn = data.soundOn !== false;
  if (!data.inBattle && state.pendingRewards.length) {
    showRewards();
    return;
  }
  if (!data.inBattle || !data.playerTeam?.length || !data.enemyTeam?.length) {
    await startCampaign();
    return;
  }
  state.playerTeam = data.playerTeam;
  state.enemyTeam = data.enemyTeam;
  [...state.playerTeam, ...state.enemyTeam].forEach((member) => {
    const fresh = unit(member.key, member.enemy);
    member.attack ??= fresh.attack;
    member.defense ??= fresh.defense;
    member.transformMode ??= null;
    member.transformUsed ??= false;
    member.transformTurns ??= 0;
  });
  await Promise.all([...state.playerTeam, ...state.enemyTeam].map((member) => ensureModelStage(member.key, member.evolutionStage || 0)));
  await Promise.all(state.playerTeam.filter((member) => member.transformMode).map((member) => ensureTransformModel(member.key)));
  state.pIndex = Math.min(data.pIndex || 0, state.playerTeam.length - 1);
  state.eIndex = Math.min(data.eIndex || 0, state.enemyTeam.length - 1);
  state.round = Math.max(1, data.round || 1);
  state.turns = data.turns || 0;
  state.running = true;
  state.busy = false;
  const stage = CAMPAIGN[state.battle];
  setArena(state.pendingEncounter?.arena || REGION_ARENAS[state.route.region] || stage.arena);
  ui.battleCount.textContent = `挑战 ${state.battle + 1} / ${CAMPAIGN.length}`;
  showScreen(null);
  ui.battleUi.classList.add("is-visible");
  spawnActors();
  renderBattle();
  ui.message.textContent = `已恢复第 ${state.round} 回合`;
  ui.effect.textContent = lastDamageCalculation || matchupText(activeP(), activeE());
  $("#speed").textContent = `速度 ${animationSpeed}×`;
  $("#music").textContent = `音乐 ${Math.round(musicVolume * 100)}%`;
  $("#sfx").textContent = `音效 ${Math.round(sfxVolume * 100)}%`;
  log(`自动存档已恢复 · ${new Date(data.savedAt).toLocaleTimeString()}`);
  const badge = document.querySelector("#saveStatus");
  if (badge) badge.textContent = "已恢复存档";
}

// Main loop
let last = performance.now();
let perfFrames = 0;
let perfStarted = performance.now();
const frameShake = new THREE.Vector3();
window.__nexusMetrics = { fps: 0, quality: state.quality };
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) {
    last = now;
    return;
  }
  const dt = gamePaused ? 0 : Math.min(0.04, (now - last) / 1000) * animationSpeed;
  last = now;
  activeTime += dt;
  mixers.forEach((m) => m.update(dt));
  actors.children.forEach((actor) => updateActorAnimation(actor, now / 1000));
  if (ui.profileScreen.classList.contains("is-visible") && actors.children[0]) actors.children[0].rotation.y += dt * 0.22;
  cameraTask?.tick(activeTime);
  for (let i = tempFx.length - 1; i >= 0; i--) {
    const x = tempFx[i];
    x.life -= dt;
    x.update?.(dt, Math.max(0, x.life / x.max));
    if (x.life <= 0) {
      if (x.o) {
        fx.remove(x.o);
        x.o.traverse?.((q) => {
          q.geometry?.dispose();
          q.material?.dispose();
        });
      }
      tempFx.splice(i, 1);
    }
  }
  actionLight.intensity *= 0.91;
  environment.rotation.y += dt * 0.012;
  frameShake.set(0, 0, 0);
  if (shake > 0.005) {
    frameShake.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
    camera.position.add(frameShake);
    shake *= 0.82;
  }
  composer.render();
  camera.position.sub(frameShake);
  perfFrames++;
  if (now - perfStarted >= 2500) {
    const fps = (perfFrames * 1000) / (now - perfStarted);
    window.__nexusMetrics = { fps: Math.round(fps), quality: state.quality };
    document.body.dataset.fps = String(Math.round(fps));
    document.body.dataset.renderQuality = state.quality;
    if (fps < 34 && state.quality === "HIGH") {
      state.quality = "LOW";
      renderer.setPixelRatio(1);
      bloom.strength = 0.35;
      document.querySelector("#quality").textContent = "画质 LOW · 自动";
      autoSave(state.running);
      window.__nexusMetrics.quality = state.quality;
    }
    perfFrames = 0;
    perfStarted = now;
  }
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  cameraTask = null;
  state.busy = false;
  ui.message.textContent = "图形资源正在恢复，请稍候…";
  document.body.dataset.webgl = "lost";
});
canvas.addEventListener("webglcontextrestored", () => {
  document.body.dataset.webgl = "restored";
  resize();
  if (state.running) renderBattle();
});

const standardUnit = unit;
unit = function (key, enemy = false, forcedStage = null) {
  const u = standardUnit(key, enemy, forcedStage);
  if (enemy && state.battle === CAMPAIGN.length - 1 && key === "mew") {
    u.maxHp = Math.round(u.maxHp * 1.6);
    u.hp = u.maxHp;
    u.effects.boss = true;
  }
  return u;
};
const standardAi = aiMove;
aiMove = function () {
  const e = activeE();
  if (e.effects.boss && e.hp < e.maxHp * 0.5) {
    e.energy = Math.max(e.energy, 45);
    ui.effect.textContent = "梦幻释放了幻之力！";
    actionLight.color.set(0xff77cc);
    actionLight.intensity = 35;
  }
  return standardAi();
};
ui.confirm.addEventListener(
  "click",
  () => Object.values(models).forEach((g) => delete g.userData.mixer),
  { capture: true },
);

// Build 40: bag, individual growth, store and pixel overworld
const ITEM_META = {
  pokeBall: ["精灵球", "削弱未进化野生宝可梦后捕获"], greatBall: ["高级球", "捕获率为普通球的 1.35 倍"], masterBall: ["大师球", "符合捕获条件时必定成功"],
  potion: ["好伤药", "战斗中回复当前伙伴 30%"], fullRestore: ["全满药", "战斗中回复当前伙伴 100%"], reviveHerb: ["复活草", "使一名倒下伙伴恢复 40%"],
  smallCandy: ["小型经验糖果", "指定伙伴获得 500 经验"], largeCandy: ["大型经验糖果", "指定伙伴获得 1000 经验"],
  powerBoost: ["力量强化", "本场攻击提高 12%"], defenseBoost: ["防御强化", "本场防御提高 15%"], energyDrink: ["能量饮料", "当前伙伴恢复 50 能量"],
  gene: ["属性基因", "普通伙伴消耗 1 个使指定属性 +1%；神兽消耗 2 个"], memory: ["技能记忆", "消耗 1 个使指定技能潜能 +1"],
  refreshTicket: ["商店刷新券", "刷新一次随机货架"], awakeningCore: ["Mega/极巨化核心", "最终进化且伙伴 Lv.30 后解锁觉醒"],
};
const EQUIPMENT_META = Object.fromEntries(RELICS.map((relic) => [relic.key, [relic.name, relic.text]]));
Object.assign(EQUIPMENT_META, {
  "quick-claw": ["先制之爪", "12% 概率优先行动"],
  "wise-glasses": ["博识眼镜", "特殊技能伤害提高 10%"],
});
let bagTab = "pokemon";
let bagReturnContext = "home";
let shopCategory = "捕获";
let shopReturnContext = "bag";
let shopDisplayOrder = [];
let profileIndividualId = null;
function itemIcon(key, label = "") {
  return `<img src="./assets/pixel/items/${key}.png" alt="${label}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'pixel-icon',textContent:'${(label || key).slice(0, 1)}'}))">`;
}
function loadIndividualAsActive(individual) {
  state.activeIndividuals[individual.speciesKey] = individual.id;
  const progress = progressFor(individual.speciesKey);
  progress.level = individual.level;
  progress.exp = individual.exp;
  progress.evolutionStage = individual.evolutionStage;
  progress.transformation = individual.transformation || null;
}
function teamAverageLevel() {
  if (!state.selected.length) return 1;
  return Math.round(state.selected.reduce((sum, key) => sum + progressFor(key).level, 0) / state.selected.length);
}
function renderBagPokemon() {
  const individuals = Object.values(state.individuals).sort((a, b) => b.level - a.level || b.capturedAt.localeCompare(a.capturedAt));
  if (!individuals.length) return `<div class="item-card"><b>还没有伙伴</b><small>从御三家开始，并在草丛中亲自捕获新的宝可梦。</small></div>`;
  return individuals.map((individual) => {
    const mon = MONS[individual.speciesKey];
    const form = formFor(individual.speciesKey, individual.evolutionStage);
    const active = state.activeIndividuals[individual.speciesKey] === individual.id;
    const selected = state.selected.includes(individual.speciesKey) && active;
    const nextLevel = EVOLUTION_LEVELS[individual.speciesKey]?.[individual.evolutionStage + 1];
    const routeStatus = nextLevel ? (individual.level >= nextLevel ? "可以进化" : `Lv.${nextLevel} 可进化`) : "已到最终形态";
    return `<article class="bag-card ${selected ? "selected" : ""}" data-individual="${individual.id}"><img src="./assets/sprites/${form.id}.png" alt="${form.name}"><b>${form.name} · Lv.${individual.level}</b><small>${mon.type}属性 · EXP ${individual.exp}/${expNeeded(individual.level)}<br>个体 ${individual.id.slice(-8)} · ${active ? "主培养" : "备用个体"}</small><em>基因总强化 +${Object.values(individual.genes).reduce((sum, value) => sum + value, 0)}%</em><small class="route-status">${routeStatus}</small><button class="open-profile" data-profile="${individual.id}">查看 3D 主页与培养 →</button></article>`;
  }).join("");
}

function profileEvolutionText(individual) {
  const line = EVOLUTION_LINES[individual.speciesKey];
  if (individual.evolutionStage >= line.length - 1) return `已完成进化路线 · 当前为${formFor(individual.speciesKey, individual.evolutionStage).name}`;
  const nextStage = individual.evolutionStage + 1;
  const level = EVOLUTION_LEVELS[individual.speciesKey]?.[nextStage] || 1;
  const next = formFor(individual.speciesKey, nextStage);
  const move = EVOLUTION_SIGNATURES[individual.speciesKey]?.[nextStage];
  const ready = individual.level >= level;
  return `${ready ? "条件已满足" : `还需达到 Lv.${level}`} · 进化为 ${next.name} · 最大生命 +8% · 攻击 +10%${move ? ` · 解锁 ${move.name}（威力 ${move.power}）` : ""}`;
}
function equippedCount(key, exceptId = null) {
  return Object.values(state.individuals).filter((individual) => individual.id !== exceptId && individual.equipmentKey === key).length;
}
function availableEquipment(key, exceptId = null) {
  return Math.max(0, (state.equipment[key] || 0) - equippedCount(key, exceptId));
}
function awakeningStatus(individual) {
  const form = TRANSFORM_FORMS[individual.speciesKey];
  if (!form) return { ready: false, text: "该宝可梦没有 Mega／极巨化形态" };
  if (individual.evolutionStage < EVOLUTION_LINES[individual.speciesKey].length - 1) return { ready: false, text: `需先完成最终进化，再解锁${form.label}` };
  if (individual.transformation === form.mode || (state.activeIndividuals[individual.speciesKey] === individual.id && progressFor(individual.speciesKey).transformation === form.mode)) return { ready: false, owned: true, text: `已觉醒 ${form.label} · 战斗中可使用${form.move.name}` };
  if (!(state.inventory.awakeningCore || 0)) return { ready: false, text: `缺少觉醒核心 · 可在商店购买` };
  return { ready: true, text: `消耗觉醒核心 ×1，解锁${form.label}与${form.move.name}` };
}
function renderProfile() {
  const individual = state.individuals[profileIndividualId];
  if (!individual) return closeProfile();
  const mon = MONS[individual.speciesKey];
  const form = formFor(individual.speciesKey, individual.evolutionStage);
  const active = state.activeIndividuals[individual.speciesKey] === individual.id;
  const selected = state.selected.includes(individual.speciesKey) && active;
  const need = expNeeded(individual.level);
  ui.profileName.textContent = `${form.name} · Lv.${individual.level}`;
  ui.profileMeta.textContent = `${mon.type}属性 · 个体 ${individual.id.slice(-8)} · ${active ? "主培养个体" : "备用个体"}${individual.equipmentKey ? ` · 装备 ${EQUIPMENT_META[individual.equipmentKey]?.[0] || individual.equipmentKey}` : ""}`;
  ui.profileExpBar.style.width = `${individual.level >= 100 ? 100 : Math.min(100, individual.exp / need * 100)}%`;
  ui.profileExpText.textContent = individual.level >= 100 ? "已达到 Lv.100" : `EXP ${individual.exp} / ${need} · 下一级需要 ${need - individual.exp}`;
  const geneCost = mon.legendary ? 2 : 1;
  const geneTotal = Object.values(individual.genes).reduce((sum, value) => sum + value, 0);
  ui.profileStats.innerHTML = `<h3>个体属性</h3><div class="profile-stat-grid"><span>生命基因 <b>+${individual.genes.hp}%</b></span><span>攻击基因 <b>+${individual.genes.atk}%</b></span><span>防御基因 <b>+${individual.genes.def}%</b></span><span>速度基因 <b>+${individual.genes.speed}%</b></span></div><small>总强化 ${geneTotal}% / 80% · 每次 +1% · ${mon.legendary ? "神兽消耗属性基因 ×2" : "消耗属性基因 ×1"}。</small>`;
  const nextLevel = EVOLUTION_LEVELS[individual.speciesKey]?.[individual.evolutionStage + 1];
  const canEvolve = nextLevel && individual.level >= nextLevel;
  const awaken = awakeningStatus(individual);
  const equipmentButtons = Object.entries(EQUIPMENT_META).map(([key, meta]) => `<button data-equip-profile="${key}" data-target="${individual.id}" ${individual.equipmentKey !== key && !availableEquipment(key, individual.id) ? "disabled" : ""}>${individual.equipmentKey === key ? "✓ " : ""}${meta[0]}（可用 ${availableEquipment(key, individual.id)}）</button>`).join("");
  ui.profileTraining.innerHTML = `<div class="profile-evolution">${profileEvolutionText(individual)}<br>${awaken.text}</div><div class="profile-actions"><button data-active="${individual.id}">${active ? "主培养中" : "设为主培养"}</button><button data-team="${individual.id}" ${selected && state.selected.length === 1 ? "disabled" : ""}>${selected ? (state.selected.length === 1 ? "队伍至少1只" : "移出队伍") : "加入队伍"}</button><button data-candy="small" data-target="${individual.id}" ${!state.inventory.smallCandy ? "disabled" : ""}>小糖果 +500 EXP（${state.inventory.smallCandy || 0}）</button><button data-candy="large" data-target="${individual.id}" ${!state.inventory.largeCandy ? "disabled" : ""}>大糖果 +1000 EXP（${state.inventory.largeCandy || 0}）</button><button data-evolve="${individual.id}" ${canEvolve ? "" : "disabled"}>${nextLevel ? `进化（需 Lv.${nextLevel}）` : "已到最终形态"}</button><button data-awaken-profile="${individual.id}" ${awaken.ready ? "" : "disabled"}>${awaken.owned ? "觉醒已解锁" : "使用觉醒核心"}</button><button data-gene="hp" data-target="${individual.id}" ${state.materials.gene < geneCost || geneTotal >= 80 ? "disabled" : ""}>生命基因 +1%</button><button data-gene="atk" data-target="${individual.id}" ${state.materials.gene < geneCost || geneTotal >= 80 ? "disabled" : ""}>攻击基因 +1%</button><button data-gene="def" data-target="${individual.id}" ${state.materials.gene < geneCost || geneTotal >= 80 ? "disabled" : ""}>防御基因 +1%</button><button data-gene="speed" data-target="${individual.id}" ${state.materials.gene < geneCost || geneTotal >= 80 ? "disabled" : ""}>速度基因 +1%</button></div><h3>个体装备</h3><div class="profile-actions">${equipmentButtons}<button data-unequip="${individual.id}" ${individual.equipmentKey ? "" : "disabled"}>卸下当前装备</button></div>`;
  ui.profileSkills.innerHTML = `<div class="profile-skill-grid">${Object.entries(individual.skillPotential).map(([name, value]) => `<article><b>${name}</b><em>潜能 ${value}%</em><small>伤害 ×${potentialDamageMultiplier(value).toFixed(2)}</small><button data-memory="${individual.id}" data-move="${name}" ${!state.materials.memory || value >= 299 ? "disabled" : ""}>技能记忆 +1（持有 ${state.materials.memory}）</button></article>`).join("")}</div>`;
}
async function openProfile(id) {
  const individual = state.individuals[id];
  if (!individual) return;
  profileIndividualId = id;
  showScreen(ui.profileScreen);
  renderProfile();
  await ensureModelStage(individual.speciesKey, individual.evolutionStage);
  if (profileIndividualId !== id) return;
  actors.clear();
  const data = unit(individual.speciesKey, false, individual.evolutionStage);
  data.instanceId = individual.id;
  const source = modelForUnit(data);
  const actor = cloneActorModel(source);
  actor.userData = { ...source.userData, profile: true };
  actor.rotation.y = MONS[individual.speciesKey].rot + Math.PI + 0.25;
  actors.add(actor);
  alignActorToSlot(actor, new THREE.Vector3(-2.3, 0, 0));
  setupActorAnimation(actor, data, "p");
  setArena(["city", "forest", "city", "volcano"][state.route.region] || "city");
  camera.position.set(0, 4.3, 11.5);
  camera.lookAt(-1.4, 1.6, 0);
}
async function closeProfile() {
  profileIndividualId = null;
  openBagScreen(bagReturnContext);
  camera.position.set(0, 5.6, 15.5);
  camera.lookAt(0, 2, 0);
  if (state.running) spawnActors();
  else actors.clear();
}
function renderBagItems(type) {
  let entries = [];
  if (type === "balls") entries = ["pokeBall", "greatBall", "masterBall"];
  if (type === "consumable") entries = ["potion", "fullRestore", "reviveHerb", "smallCandy", "largeCandy", "powerBoost", "defenseBoost", "energyDrink", "refreshTicket"];
  if (type === "equipment") entries = Object.keys(EQUIPMENT_META);
  if (type === "materials") {
    return [["gene", "属性基因", state.materials.gene, "普通伙伴消耗 1 个使指定属性 +1%；神兽消耗 2 个；总上限 80%"], ["memory", "技能记忆", state.materials.memory, "消耗 1 个使指定技能潜能 +1，最高 299"], ["awakeningCore", "Mega/极巨化核心", state.inventory.awakeningCore || 0, "最终进化且伙伴 Lv.30 后解锁觉醒"]].map(([key, name, count, text]) => `<article class="item-card">${itemIcon(key, name)}<b>${name} ×${count}</b><small>${text}</small>${key === "awakeningCore" && count ? `<div class="card-actions"><button data-awaken="1">用于首发伙伴</button></div>` : ""}</article>`).join("");
  }
  return entries.map((key) => {
    const meta = ITEM_META[key] || EQUIPMENT_META[key] || [key, "永久装备"];
    const count = type === "equipment" ? (state.equipment[key] || 0) : (state.inventory[key] || 0);
    const usable = bagReturnContext === "battle" && ["potion", "fullRestore", "reviveHerb", "powerBoost", "defenseBoost", "energyDrink"].includes(key);
    const equippable = type === "equipment" && count > 0 && state.selected.length;
    return `<article class="item-card">${itemIcon(key, meta[0])}<b>${meta[0]} ×${count}</b><small>${meta[1]}${count ? "" : "<br>可通过战斗掉落、宝箱或商店获得"}</small><div class="card-actions">${usable ? `<button data-use="${key}" ${count ? "" : "disabled"}>战斗中使用</button>` : ""}${equippable ? `<button data-equip="${key}">装备给首发</button>` : ""}</div></article>`;
  }).join("");
}
function renderBag() {
  ui.bagTabs.querySelectorAll("button").forEach((button) => button.classList.toggle("active", button.dataset.tab === bagTab));
  ui.bagContent.innerHTML = bagTab === "pokemon" ? renderBagPokemon() : renderBagItems(bagTab);
  $("#bagSummary").textContent = `队伍 ${state.selected.length}/3 · 伙伴 ${Object.keys(state.individuals).length} · 属性基因 ${state.materials.gene} · 技能记忆 ${state.materials.memory}`;
}
function openBagScreen(context = "home") {
  if (!state.selected.length && context !== "home") return;
  bagReturnContext = context;
  bagTab = "pokemon";
  renderBag();
  showScreen(ui.bagScreen);
  startGuide("bag");
}
function closeBagScreen() {
  if (bagReturnContext === "battle" && state.running) {
    showScreen(null);
    ui.battleUi.classList.add("is-visible");
    renderBattle();
  } else if (bagReturnContext === "world") openWorldMap();
  else showScreen(ui.home);
}
async function useBattleItem(key) {
  if (!state.running || !state.inventory[key]) return;
  const player = activeP();
  if (key === "potion" && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.3));
  else if (key === "fullRestore" && player.hp < player.maxHp) player.hp = player.maxHp;
  else if (key === "energyDrink") player.energy = Math.min(ENERGY_MAX, player.energy + 50);
  else if (key === "powerBoost") player.damageMult *= 1.12;
  else if (key === "defenseBoost") player.defense = Math.round(player.defense * 1.15);
  else if (key === "reviveHerb") {
    const fainted = state.playerTeam.find((member) => member.hp <= 0);
    if (!fainted) return;
    fainted.hp = Math.round(fainted.maxHp * 0.4);
  } else return;
  state.inventory[key]--;
  closeBagScreen();
  ui.message.textContent = `使用了${ITEM_META[key][0]} · 对手开始行动`;
  autoSave(true);
  await wait(250);
  await act("e", aiMove());
  await resolveTurn();
}
function renderShop() {
  const categories = [...new Set(SHOP_ITEMS.map((item) => item.category))];
  if (!categories.includes(shopCategory)) shopCategory = categories[0];
  ui.shopTabs.innerHTML = categories.map((category) => `<button data-shop-tab="${category}" class="${category === shopCategory ? "active" : ""}">${category}</button>`).join("");
  $("#shopBalance").textContent = `金币 ${state.coins} · 商品购买后直接进入背包`;
  const shelfItems = SHOP_ITEMS.filter((item) => item.category === shopCategory).sort((a, b) => {
    if (!shopDisplayOrder.length) return 0;
    return shopDisplayOrder.indexOf(a.key) - shopDisplayOrder.indexOf(b.key);
  });
  ui.shopGrid.innerHTML = shelfItems.map((item) => {
    const owned = item.key === "gene" || item.key === "memory" ? state.materials[item.key] : (EQUIPMENT_META[item.key] ? state.equipment[item.key] : state.inventory[item.key]) || 0;
    const affordable = state.coins >= item.price;
    const locked = false;
    const stockKey = `shop:${item.key}:${state.route.region}`;
    const soldOut = item.limitPerRegion && (state.rewardClaims[stockKey] || 0) >= item.limitPerRegion;
    const meta = ITEM_META[item.key] || EQUIPMENT_META[item.key] || [item.name, "购买后进入背包"];
    const status = soldOut ? "本区域已售罄" : affordable ? `购买后余额 ${state.coins - item.price}` : `还差 ${item.price - state.coins} 金币`;
    return `<article class="shop-card ${affordable && !soldOut ? "" : "sold"}">${itemIcon(item.icon, item.name)}<b>${item.name}</b><small>${meta[1]}<br>持有 ${owned} · ${status}</small><em>${item.price} 金币</em><button data-purchase="${item.key}">${soldOut ? "已售罄" : affordable ? "购买" : "金币不足"}</button>${item.key === "refreshTicket" && owned ? `<button data-use-ticket="1">使用刷新券</button>` : ""}</article>`;
  }).join("");
}
function openPixelShop(context = ui.worldScreen.classList.contains("is-visible") ? "world" : "bag") {
  shopReturnContext = context;
  renderShop();
  showScreen(ui.shopScreen);
  startGuide("shop");
}
function purchaseShopItem(key) {
  const item = SHOP_ITEMS.find((entry) => entry.key === key);
  if (!item) return;
  const stockKey = `shop:${item.key}:${state.route.region}`;
  if (item.limitPerRegion && (state.rewardClaims[stockKey] || 0) >= item.limitPerRegion) {
    $("#shopBalance").textContent = `${item.name}在本区域已经售罄`;
    return;
  }
  if (state.coins < item.price) {
    $("#shopBalance").textContent = `金币不足：${item.name} 需要 ${item.price}，当前 ${state.coins}`;
    playSound("defeat", 0.3, 1.3);
    return;
  }
  state.coins -= item.price;
  if (key === "gene" || key === "memory") state.materials[key] += item.amount;
  else if (EQUIPMENT_META[key]) state.equipment[key] = (state.equipment[key] || 0) + item.amount;
  else state.inventory[key] = (state.inventory[key] || 0) + item.amount;
  if (item.limitPerRegion) state.rewardClaims[stockKey] = (state.rewardClaims[stockKey] || 0) + 1;
  autoSave(false);
  playSound("ogaCoins", 0.5, 1.1);
  renderShop();
  $("#shopBalance").textContent = `购买成功：${item.name} · 剩余金币 ${state.coins}`;
}

const REGION_ARENAS = ["city", "forest", "bay", "ruins"];
const REGION_ENTRIES = [{ x: 5, y: 6 }, { x: 2, y: 8 }, { x: 3, y: 5 }, { x: 5, y: 5 }];
const WORLD_LAYOUTS = [
  [
    { type: "shop", x: 4, y: 3, label: "商" }, { type: "camp", x: 15, y: 3, label: "站" },
    { type: "investigate", x: 8, y: 2, label: "讯" }, { type: "event", x: 11, y: 8, label: "?" },
    { type: "trainer", x: 14, y: 6, label: "战" }, { type: "chest", x: 3, y: 8, label: "箱" }, { type: "boss", x: 18, y: 6, label: "王" },
  ],
  [
    { type: "camp", x: 2, y: 8, label: "营" }, { type: "shop", x: 5, y: 6, label: "商" },
    { type: "investigate", x: 8, y: 3, label: "痕" }, { type: "event", x: 12, y: 7, label: "?" },
    { type: "elite", x: 14, y: 4, label: "精" }, { type: "chest", x: 9, y: 9, label: "箱" }, { type: "boss", x: 18, y: 2, label: "王" },
  ],
  [
    { type: "shop", x: 3, y: 5, label: "港" }, { type: "camp", x: 7, y: 8, label: "船" },
    { type: "investigate", x: 9, y: 3, label: "瓶" }, { type: "event", x: 14, y: 8, label: "?" },
    { type: "trainer", x: 12, y: 5, label: "战" }, { type: "chest", x: 17, y: 3, label: "箱" }, { type: "boss", x: 18, y: 8, label: "王" },
  ],
  [
    { type: "camp", x: 3, y: 5, label: "门" }, { type: "shop", x: 6, y: 3, label: "商" },
    { type: "investigate", x: 10, y: 5, label: "碑" }, { type: "event", x: 13, y: 5, label: "?" },
    { type: "elite", x: 15, y: 6, label: "精" }, { type: "chest", x: 9, y: 5, label: "箱" }, { type: "boss", x: 18, y: 5, label: "王" },
  ],
];
const WORLD_PALETTES = [
  { ground: "#1b4262", path: "#c49a5c", grass: "#39a866", edge: "#12283d", accent: "#54dcff" },
  { ground: "#174b38", path: "#9b7b4b", grass: "#32a852", edge: "#0a281d", accent: "#b9ef65" },
  { ground: "#196a83", path: "#e0bd6d", grass: "#39a3a2", edge: "#07334c", accent: "#73e4ff" },
  { ground: "#534a78", path: "#b5bad2", grass: "#7184ad", edge: "#242340", accent: "#e7efff" },
];
const worldTileImage = new Image();
worldTileImage.src = "./assets/pixel/sources/tiny-rpg-environment.png";
worldTileImage.onload = () => ui.worldScreen.classList.contains("is-visible") && drawWorld();
let worldEncounterCooldown = 0;
function worldPointNear() {
  return (WORLD_LAYOUTS[state.route.region] || WORLD_LAYOUTS[0]).find((point) => Math.abs(point.x - state.route.x) + Math.abs(point.y - state.route.y) <= 1);
}
function worldTile(region, x, y) {
  if (region === 0) {
    const road = y === 6 || x === 5 || x === 15;
    const building = !road && y < 5 && (x % 4 < 2);
    return building ? "block" : road ? "path" : "ground";
  }
  if (region === 1) {
    const trail = Math.abs(y - (6 + Math.round(Math.sin(x * 0.55) * 2))) <= 1;
    const stream = x === 10 && !trail;
    return stream ? "water" : trail ? "path" : "grass";
  }
  if (region === 2) {
    const water = y < 3 || (y > 7 && x < 6) || ((x + y) % 11 === 0 && x > 8);
    const boardwalk = y === 5 || (x > 13 && y === 8);
    return boardwalk ? "path" : water ? "water" : "sand";
  }
  const platform = y === 5 || Math.abs(x - 5) + Math.abs(y - 3) < 4 || Math.abs(x - 14) + Math.abs(y - 7) < 5;
  return platform ? (x % 5 === 0 ? "rune" : "path") : "void";
}
function drawWorld() {
  const ctx = ui.worldCanvas.getContext("2d");
  const palette = WORLD_PALETTES[state.route.region] || WORLD_PALETTES[0];
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, 320, 180);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 20; x++) {
    const tile = worldTile(state.route.region, x, y);
    const colors = { ground: palette.ground, path: palette.path, grass: palette.grass, block: "#102238", water: "#0b5475", sand: "#d8b76a", rune: "#d9d6ff", void: "#070614" };
    ctx.fillStyle = colors[tile] || palette.ground;
    ctx.fillRect(x * 16, y * 16, 16, 16);
    if (worldTileImage.complete && worldTileImage.naturalWidth) {
      ctx.globalAlpha = 0.16;
      const textured = tile === "grass" || tile === "ground";
      const sourceX = textured ? 104 : 430;
      const sourceY = textured ? 350 : 260;
      ctx.drawImage(worldTileImage, sourceX, sourceY, 32, 32, x * 16, y * 16, 16, 16);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = palette.edge;
    if (tile === "grass") {
      ctx.fillRect(x * 16 + 3, y * 16 + 4, 2, 5);
      ctx.fillRect(x * 16 + 10, y * 16 + 8, 2, 5);
    } else if (tile === "block") {
      ctx.fillStyle = (x + y) % 2 ? "#e64b8c" : "#37d6ff";
      ctx.fillRect(x * 16 + 3, y * 16 + 3, 10, 5);
      ctx.fillStyle = "#ffe12b"; ctx.fillRect(x * 16 + 6, y * 16 + 11, 4, 3);
    } else if (tile === "water") {
      ctx.fillStyle = "#63d8ef"; ctx.fillRect(x * 16 + ((y * 5) % 8), y * 16 + 7, 8, 1);
    } else if (tile === "rune") {
      ctx.fillStyle = "#785bba"; ctx.fillRect(x * 16 + 5, y * 16 + 5, 6, 6);
    }
  }
  (WORLD_LAYOUTS[state.route.region] || WORLD_LAYOUTS[0]).forEach((point) => {
    const key = `${REGIONS[state.route.region].key}:${state.route.map}:${point.type}`;
    if ((point.type === "chest" && state.route.opened.includes(key)) || (["event", "investigate"].includes(point.type) && state.route.events.includes(key))) return;
    ctx.fillStyle = point.type === "boss" ? "#ff5c79" : "#07101d";
    ctx.fillRect(point.x * 16 + 2, point.y * 16 + 2, 12, 12);
    ctx.fillStyle = point.type === "boss" ? "#fff" : palette.accent;
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    ctx.fillText(point.label, point.x * 16 + 8, point.y * 16 + 11);
  });
  ctx.fillStyle = "#ffe12b";
  ctx.fillRect(state.route.x * 16 + 4, state.route.y * 16 + 3, 8, 10);
  ctx.fillStyle = "#25304c";
  ctx.fillRect(state.route.x * 16 + 6, state.route.y * 16 + 1, 4, 4);
  const region = REGIONS[state.route.region];
  $("#worldRegion").textContent = region.name;
  $("#worldLevel").textContent = `伙伴最高 Lv.${Math.max(...state.selected.map((key) => progressFor(key).level), 1)}`;
  $("#worldCoins").textContent = `金币 ${state.coins}`;
  $("#worldBalls").textContent = `精灵球 ${(state.inventory.pokeBall || 0) + (state.inventory.greatBall || 0)}`;
  const point = worldPointNear();
  $("#worldPrompt").textContent = point ? `附近：${{ shop: "像素商店", camp: "营地", elite: "精英对手", event: "神秘事件", investigate: "调查线索", trainer: "巡游对手", chest: "探索宝箱", boss: "区域首领" }[point.type]} · 点击调查` : "方向键或虚拟摇杆移动";
}
function openWorldMap() {
  if (!state.selected.length) {
    showScreen(ui.home);
    return;
  }
  state.pendingEncounter = null;
  showScreen(ui.worldScreen);
  drawWorld();
  autoSave(false);
}
function unlockedRegionCount() {
  let count = 1;
  for (let index = 0; index < REGIONS.length - 1; index++) {
    if (!state.route.cleared.includes(REGIONS[index].key)) break;
    count++;
  }
  return count;
}
function switchWorldRegion(index) {
  if (index < 0 || index >= unlockedRegionCount()) return;
  state.route.positions ||= {};
  state.route.positions[state.route.region] = { x: state.route.x, y: state.route.y };
  state.route.region = index;
  const position = state.route.positions[index] || REGION_ENTRIES[index];
  state.route.x = position.x;
  state.route.y = position.y;
  state.pendingRegionAdvance = null;
  closeWorldEvent(`已前往 ${REGIONS[index].name}`);
  drawWorld();
  autoSave(false);
}
function openRegionSelector() {
  const count = unlockedRegionCount();
  showWorldEvent("REGION MAP", "区域地图", "可自由返回所有已解锁区域；每个区域会使用自己的战斗场景。", REGIONS.slice(0, count).map((region, index) => ({
    label: `${index === state.route.region ? "● " : ""}${region.name}`,
    detail: state.route.cleared.includes(region.key) ? "首领已击败 · 可继续探索" : "当前推进区域",
    action: () => switchWorldRegion(index),
  })));
}
function showRegionAdvancePrompt(index) {
  if (!REGIONS[index]) return;
  showWorldEvent("AREA CLEAR", "区域首领已击败", `通往${REGIONS[index].name}的道路已经开启。`, [
    { label: `前往 ${REGIONS[index].name}`, detail: "立即进入下一区域", action: () => switchWorldRegion(index) },
    { label: "继续探索当前区域", detail: "稍后可从区域地图前往", action: () => { state.pendingRegionAdvance = null; closeWorldEvent("继续探索"); autoSave(false); } },
  ]);
}
function isGrassTile(x, y) {
  return ["grass", "ground", "sand"].includes(worldTile(state.route.region, x, y)) && (x * 7 + y * 3 + state.route.region) % 4 === 0;
}
function moveWorld(dx, dy) {
  if (!ui.worldScreen.classList.contains("is-visible")) return;
  const nextX = Math.max(1, Math.min(18, state.route.x + dx));
  const nextY = Math.max(1, Math.min(9, state.route.y + dy));
  const point = (WORLD_LAYOUTS[state.route.region] || []).some((entry) => entry.x === nextX && entry.y === nextY);
  if (!point && ["block", "water", "void"].includes(worldTile(state.route.region, nextX, nextY))) {
    $("#worldPrompt").textContent = "该地形无法通行，请寻找道路";
    return;
  }
  state.route.x = nextX;
  state.route.y = nextY;
  drawWorld();
  autoSave(false);
  if (worldEncounterCooldown > 0) worldEncounterCooldown--;
  if (!worldEncounterCooldown && isGrassTile(state.route.x, state.route.y) && Math.random() < 0.13) {
    worldEncounterCooldown = 5;
    const wild = REGIONS[state.route.region].wild.filter((key) => MONS[key]);
    const starterType = MONS[state.selected[0]]?.type;
    const favorable = wild.filter((key) => TYPES[starterType]?.strong.includes(MONS[key].type));
    const pool = state.wins === 0 && favorable.length ? favorable : wild;
    const key = pool[Math.floor(Math.random() * pool.length)] || STARTERS[0];
    state.seen = [...new Set([...state.seen, key])];
    state.pendingEncounter = { type: "wild", keys: [key], stage: 0, region: state.route.region, arena: REGION_ARENAS[state.route.region] };
    state.battle = Math.min(CAMPAIGN.length - 1, state.wins % CAMPAIGN.length);
    void startBattle();
  }
}
function startWorldEncounter(type) {
  const region = state.route.region;
  const wild = REGIONS[region].wild.filter((key) => MONS[key]);
  const key = type === "boss" ? [gengarKey(), "venusaur", "gyarados", "mewtwo"][region] : wild[(state.wins + (type === "elite" ? 2 : 0)) % wild.length];
  state.seen = [...new Set([...state.seen, key])];
  state.pendingEncounter = { type, keys: [key], stage: type === "boss" || type === "elite" || type === "trainer" ? Math.min(EVOLUTION_LINES[key].length - 1, type === "trainer" ? 1 : 2) : 0, boss: type === "boss", region, arena: REGION_ARENAS[region] };
  state.battle = Math.min(CAMPAIGN.length - 1, Math.max(region * 2, state.wins % CAMPAIGN.length));
  void startBattle();
}
function gengarKey() { return MONS.gengar ? "gengar" : STARTERS[0]; }
function showWorldEvent(kicker, title, text, choices) {
  ui.worldEventKicker.textContent = kicker;
  ui.worldEventTitle.textContent = title;
  ui.worldEventText.textContent = text;
  ui.worldEventChoices.innerHTML = choices.map((choice, index) => `<button data-world-choice="${index}"><b>${choice.label}</b><small>${choice.detail || ""}</small></button>`).join("");
  ui.worldEvent.hidden = false;
  ui.worldEventChoices.onclick = (event) => {
    const button = event.target.closest("button[data-world-choice]");
    if (button) choices[Number(button.dataset.worldChoice)]?.action?.();
  };
}
function closeWorldEvent(message = "调查完成") {
  ui.worldEvent.hidden = true;
  ui.worldEventChoices.onclick = null;
  $("#worldPrompt").textContent = message;
  autoSave(false);
  drawWorld();
}
function openWorldChest(key) {
  showWorldEvent("LOCKED FIELD CHEST", "发现未开启的宝箱", "奖励尚未生成。点击宝箱，开锁动画结束后才会揭示内容。", [{
    label: "▣ 点击开启宝箱", detail: "开启前不会显示或发放任何奖励", action: () => {
      ui.worldEventTitle.textContent = "正在开锁…";
      ui.worldEventText.textContent = "咔哒——箱盖正在打开。";
      ui.worldEventChoices.innerHTML = `<button disabled><b>宝箱开启中…</b><small>正在确定战利品</small></button>`;
      playSound("ogaCoins", 0.55, 0.85);
      setTimeout(() => {
        const coins = 35 + state.route.region * 10;
        const ball = state.route.region >= 2 ? "greatBall" : "pokeBall";
        const material = state.route.region >= 1 ? "memory" : "gene";
        ui.worldEventTitle.textContent = "宝箱已开启";
        ui.worldEventText.textContent = "三件奖励现已揭示，点击收取后才会写入存档。";
        ui.worldEventChoices.innerHTML = `<button disabled><b>金币 ×${coins}</b><small>区域探索奖励</small></button><button disabled><b>${ball === "greatBall" ? "高级球" : "精灵球"} ×2</b><small>捕获补给</small></button><button disabled><b>${material === "memory" ? "技能记忆" : "属性基因"} ×1</b><small>培养材料</small></button><button data-world-collect="1"><b>全部收入背包</b><small>只能领取一次</small></button>`;
        ui.worldEventChoices.onclick = (event) => {
          if (!event.target.closest("button[data-world-collect]")) return;
          if (state.route.opened.includes(key)) return closeWorldEvent("这个宝箱已经领取过了");
          state.coins += coins;
          state.inventory[ball] = (state.inventory[ball] || 0) + 2;
          state.materials[material] += 1;
          state.route.opened.push(key);
          closeWorldEvent(`宝箱结算：金币 +${coins} · 捕获球 +2 · 培养材料 +1`);
        };
      }, FAST_MODE ? 80 : 650);
    },
  }, { label: "暂时离开", detail: "宝箱会保留在地图上", action: () => closeWorldEvent("宝箱尚未开启") }]);
}
function openInvestigation(key) {
  const copy = [
    ["故障广告屏", "屏幕残留着挑战者的对战记录。", "破解记录", "技能记忆 +1"],
    ["巨木爪痕", "树干上有不属于普通野生宝可梦的爪痕。", "采集样本", "属性基因 +1"],
    ["漂流瓶", "瓶中记录了暴风雨前的洋流与宝藏坐标。", "读取海图", "高级球 +1"],
    ["星象石碑", "古代符号会随伙伴的呼吸闪烁。", "共鸣碑文", "技能记忆 +1、金币 +20"],
  ][state.route.region];
  showWorldEvent("INVESTIGATION", copy[0], copy[1], [{ label: copy[2], detail: copy[3], action: () => {
    if (state.route.region === 1) state.materials.gene += 1;
    else if (state.route.region === 2) state.inventory.greatBall = (state.inventory.greatBall || 0) + 1;
    else { state.materials.memory += 1; if (state.route.region === 3) state.coins += 20; }
    state.route.events.push(key);
    closeWorldEvent(`调查完成 · ${copy[3]}`);
  } }, { label: "先做标记", detail: "不消耗事件，稍后再来", action: () => closeWorldEvent("线索已标记") }]);
}
function openMysteryEvent(key) {
  const events = [
    { title: "失控的霓虹终端", text: "终端需要能量才能恢复。", safe: ["重启终端", "金币 +25", () => state.coins += 25], risk: ["提取核心", "技能记忆 +1，但消耗好伤药 ×1", () => { if (state.inventory.potion) state.inventory.potion--; state.materials.memory++; }] },
    { title: "沉睡的森林神龛", text: "石盘中央放着一枚正在发芽的种子。", safe: ["献上祝福", "全队获得 45 EXP", () => state.selected.forEach((species) => grantExperience(species, 45))], risk: ["研究种子", "属性基因 +2", () => state.materials.gene += 2] },
    { title: "幽灵沉船", text: "船舱传出金属碰撞声，潮水正在上涨。", safe: ["打捞甲板", "金币 +35", () => state.coins += 35], risk: ["潜入船舱", "高级球 +2", () => state.inventory.greatBall = (state.inventory.greatBall || 0) + 2] },
    { title: "裂隙祭坛", text: "选择稳定裂隙，或让伙伴直面未知能量。", safe: ["封印裂隙", "技能记忆 +2", () => state.materials.memory += 2], risk: ["吸收星能", "全队 80 EXP", () => state.selected.forEach((species) => grantExperience(species, 80))] },
  ][state.route.region];
  const finish = (choice) => { choice[2](); state.route.events.push(key); closeWorldEvent(`${events.title} · ${choice[1]}`); };
  showWorldEvent("MYSTERY EVENT", events.title, events.text, [
    { label: events.safe[0], detail: events.safe[1], action: () => finish(events.safe) },
    { label: events.risk[0], detail: events.risk[1], action: () => finish(events.risk) },
    { label: "暂时离开", detail: "事件不会消失", action: () => closeWorldEvent("神秘事件仍在等待选择") },
  ]);
}
function interactWorld() {
  const point = worldPointNear();
  if (!point) return;
  const region = REGIONS[state.route.region];
  const key = `${region.key}:${state.route.map}:${point.type}`;
  if (point.type === "shop") return openPixelShop();
  if (point.type === "camp") {
    if (!state.route.events.includes(key)) {
      state.inventory.potion = (state.inventory.potion || 0) + 1;
      state.route.events.push(key);
    }
    $("#worldPrompt").textContent = "营地休整完成 · 好伤药 +1";
  } else if (point.type === "chest" && !state.route.opened.includes(key)) {
    return openWorldChest(key);
  } else if (point.type === "investigate" && !state.route.events.includes(key)) {
    return openInvestigation(key);
  } else if (point.type === "event" && !state.route.events.includes(key)) {
    return openMysteryEvent(key);
  } else if (["trainer", "elite"].includes(point.type)) startWorldEncounter(point.type);
  else if (point.type === "boss") {
    if (state.route.cleared.includes(region.key)) {
      $("#worldPrompt").textContent = state.route.region < REGIONS.length - 1 ? "首领已击败 · 使用区域地图前往下一区" : "最终首领已击败 · 可继续探索与培养";
    } else startWorldEncounter("boss");
  }
  autoSave(false);
  drawWorld();
}

// Three independent save slots
function resetGameState() {
  state.battle = 0;
  state.wins = 0;
  state.round = 1;
  state.turns = 0;
  state.running = false;
  state.busy = false;
  state.selected = [];
  state.playerTeam = [];
  state.enemyTeam = [];
  state.progression = {};
  state.pendingRewards = [];
  state.unlocked = [];
  state.relics = [];
  state.coins = 0;
  state.inventory = { ...DEFAULT_INVENTORY };
  state.materials = { gene: 0, memory: 0 };
  state.equipment = {};
  state.individuals = {};
  state.collection = {};
  state.activeIndividuals = {};
  state.teamIds = [];
  state.route = { region: 0, map: 0, x: 5, y: 6, cleared: [], opened: [], events: [], positions: {} };
  state.rewardClaims = {};
  state.seen = [];
  state.chestState = "closed";
  state.battleLoot = { coins: 0, exp: 0, drops: [] };
  state.pendingEncounter = null;
  state.pendingRegionAdvance = null;
  state.teamBuilderMode = "starter";
  state.tutorial = { enabled: true, currentChapter: null, currentStep: 0, completed: [], skipped: [], hintsShown: {}, firsts: {} };
}
function slotStatusLabel(meta) {
  return { battle: "战斗中", reward: "奖励待领取", world: "探索中" }[meta.status] || "冒险中";
}
function renderSaveSlots() {
  saveIndex = loadSaveIndex();
  activeSlot = Math.max(1, Math.min(3, Number(saveIndex.activeSlot) || activeSlot || 1));
  for (let slot = 1; slot <= 3; slot++) {
    const data = getSave(slot);
    if (data) saveIndex.slots[slot] = { ...saveSummary(data, slot), name: saveIndex.slots[slot]?.name || `冒险${slot}` };
    else saveIndex.slots[slot] = { exists: false };
  }
  persistSaveIndex();
  ui.saveSlots.innerHTML = [1, 2, 3].map((slot) => {
    const meta = saveIndex.slots[slot];
    if (!meta?.exists) return `<article class="save-card empty"><small>SAVE SLOT ${slot}</small><h3>空存档</h3><p>创建一条独立冒险路线，金币、伙伴和图鉴不会与其他存档共享。</p><div class="save-actions"><button class="primary-save" data-new-slot="${slot}">新建冒险</button></div></article>`;
    const team = (meta.team || []).map((key) => MONS[key] ? `<img src="./assets/sprites/${formFor(key, 0).id}.png" alt="${MONS[key].name}">` : "").join("");
    const region = REGIONS[Math.min(REGIONS.length - 1, meta.region || 0)]?.name || "未知区域";
    return `<article class="save-card ${slot === activeSlot ? "active" : ""}"><small>SAVE SLOT ${slot} · ${slotStatusLabel(meta)}</small><h3>${meta.name}</h3><div class="save-team">${team}</div><p>${region} · 最高 Lv.${meta.highestLevel}<br>图鉴 ${meta.pokedexCaught} · 胜场 ${meta.wins}<br>最后保存 ${new Date(meta.savedAt).toLocaleString()}</p><div class="save-actions"><button class="primary-save" data-continue-slot="${slot}">继续冒险</button><button data-rename-slot="${slot}">重命名</button><button data-copy-slot="${slot}">复制</button><button data-export-slot="${slot}">导出</button><button class="danger" data-delete-slot="${slot}">删除</button></div></article>`;
  }).join("");
  $("#saveHint").textContent = `当前设备已使用 ${[1, 2, 3].filter((slot) => saveIndex.slots[slot]?.exists).length} / 3 个存档位`;
}
function openSaveScreen() {
  renderSaveSlots();
  showScreen(ui.saveScreen);
}
function beginNewSlot(slot) {
  activeSlot = slot;
  saveIndex.activeSlot = slot;
  saveIndex.slots[slot] = { exists: false, name: `冒险${slot}` };
  persistSaveIndex();
  resetGameState();
  rosterPage = 0;
  renderRoster();
  ui.teamTitle.textContent = "选择初始宝可梦";
  ui.pickHint.textContent = "先查看定位和进化路线，再选择 1 只伙伴";
  ui.confirm.textContent = "确认伙伴 →";
  showScreen(ui.select);
  startGuide("starter");
}
async function continueSlot(slot) {
  const data = getSave(slot);
  if (!data) return;
  activeSlot = slot;
  saveIndex.activeSlot = slot;
  persistSaveIndex();
  syncBackgroundMusic();
  await resumeGame(data);
}
function exportSlot(slot) {
  const data = getSave(slot);
  if (!data) return;
  const bundle = { format: "pokemon-nexus-pksave", exportedAt: new Date().toISOString(), name: saveIndex.slots[slot]?.name || `冒险${slot}`, data };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `宝可梦肉鸽对战-存档${slot}-${new Date().toISOString().slice(0, 10)}.pksave`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function importSaveFile(file) {
  const emptySlot = [1, 2, 3].find((slot) => !getSave(slot));
  if (!emptySlot) return alert("三个存档位都已使用，请先删除或导出一个存档。");
  try {
    const parsed = JSON.parse(await file.text());
    const data = parsed?.format === "pokemon-nexus-pksave" ? parsed.data : parsed;
    if (!data?.selected?.length || !data.version) throw new Error("缺少队伍或版本信息");
    localStorage.setItem(slotKey(emptySlot), JSON.stringify(data));
    saveIndex.slots[emptySlot] = saveSummary(data, emptySlot, parsed.name || `导入冒险${emptySlot}`);
    persistSaveIndex();
    renderSaveSlots();
    $("#saveHint").textContent = `导入成功：已写入存档${emptySlot}`;
  } catch (error) {
    alert(`导入失败：${error.message}`);
  }
}

// Events
$("#goHome").onclick = () => {
  if (state.running) {
    autoSave(true);
    state.running = false;
  } else autoSave(false);
  showScreen(ui.home);
  $("#continueGame").disabled = false;
};
$("#openWorld").onclick = openWorldMap;
$("#openBag").onclick = () => openBagScreen("home");
$("#worldBag").onclick = () => openBagScreen("world");
$("#worldRegions").onclick = openRegionSelector;
$("#worldHome").onclick = $("#goHome").onclick;
$("#worldInteract").onclick = interactWorld;
$("#worldPad").addEventListener("pointerdown", (event) => {
  const button = event.target.closest("button[data-dir]");
  if (!button) return;
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[button.dataset.dir];
  moveWorld(...delta);
});
addEventListener("keydown", (event) => {
  if (!ui.worldScreen.classList.contains("is-visible")) return;
  const delta = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[event.code];
  if (delta) { event.preventDefault(); moveWorld(...delta); }
  if (event.code === "Space" || event.code === "Enter") interactWorld();
});
ui.bagTabs.onclick = (event) => {
  const button = event.target.closest("button[data-tab]");
  if (!button) return;
  bagTab = button.dataset.tab;
  renderBag();
};
async function handleGrowthAction(button) {
  if (button.dataset.use) return void useBattleItem(button.dataset.use);
  if (button.dataset.active) {
    loadIndividualAsActive(state.individuals[button.dataset.active]);
    state.teamIds = state.selected.map((species) => activeIndividualFor(species)?.id).filter(Boolean);
  } else if (button.dataset.team) {
    const individual = state.individuals[button.dataset.team];
    loadIndividualAsActive(individual);
    const key = individual.speciesKey;
    const index = state.selected.indexOf(key);
    if (index >= 0 && state.selected.length > 1) state.selected.splice(index, 1);
    else if (state.selected.length < 3) state.selected.push(key);
    state.teamIds = state.selected.map((species) => activeIndividualFor(species)?.id).filter(Boolean);
  } else if (button.dataset.candy) {
    const individual = state.individuals[button.dataset.target];
    const item = button.dataset.candy === "large" ? "largeCandy" : "smallCandy";
    if (individual && state.inventory[item]) {
      loadIndividualAsActive(individual);
      state.inventory[item]--;
      grantExperience(individual.speciesKey, item === "largeCandy" ? 1000 : 500);
    }
  } else if (button.dataset.evolve) {
    const individual = state.individuals[button.dataset.evolve];
    loadIndividualAsActive(individual);
    const nextLevel = EVOLUTION_LEVELS[individual.speciesKey]?.[individual.evolutionStage + 1];
    if (nextLevel && individual.level >= nextLevel) {
      await playEvolution(individual.speciesKey);
      syncIndividualProgress(individual.speciesKey);
      if (profileIndividualId) await openProfile(individual.id);
      else openBagScreen(bagReturnContext);
    }
  } else if (button.dataset.gene) {
    const individual = state.individuals[button.dataset.target];
    const total = Object.values(individual.genes).reduce((sum, value) => sum + value, 0);
    const cost = MONS[individual.speciesKey].legendary ? 2 : 1;
    if (state.materials.gene >= cost && total < 80) {
      state.materials.gene -= cost;
      individual.genes[button.dataset.gene] = Math.min(80, individual.genes[button.dataset.gene] + 1);
      if (state.activeIndividuals[individual.speciesKey] === individual.id) loadIndividualAsActive(individual);
    }
  } else if (button.dataset.memory) {
    const individual = state.individuals[button.dataset.memory];
    if (state.materials.memory >= 1) {
      const move = button.dataset.move || Object.keys(individual.skillPotential)[0];
      individual.skillPotential[move] = Math.min(299, individual.skillPotential[move] + 1);
      state.materials.memory -= 1;
    }
  } else if (button.dataset.equip) {
    const key = state.selected[0];
    const individual = key && activeIndividualFor(key);
    if (individual && availableEquipment(button.dataset.equip, individual.id)) individual.equipmentKey = button.dataset.equip;
  } else if (button.dataset.equipProfile) {
    const individual = state.individuals[button.dataset.target];
    if (individual && (individual.equipmentKey === button.dataset.equipProfile || availableEquipment(button.dataset.equipProfile, individual.id))) individual.equipmentKey = button.dataset.equipProfile;
  } else if (button.dataset.unequip) {
    const individual = state.individuals[button.dataset.unequip];
    if (individual) individual.equipmentKey = null;
  } else if (button.dataset.awakenProfile) {
    const individual = state.individuals[button.dataset.awakenProfile];
    const status = individual && awakeningStatus(individual);
    if (individual && status.ready) {
      const form = TRANSFORM_FORMS[individual.speciesKey];
      individual.transformation = form.mode;
      if (state.activeIndividuals[individual.speciesKey] === individual.id) progressFor(individual.speciesKey).transformation = form.mode;
      state.inventory.awakeningCore--;
      startGuide("transform");
    }
  } else if (button.dataset.awaken) {
    const key = state.selected[0];
    const progress = key && progressFor(key);
    if (key && progress.level >= 30 && progress.evolutionStage >= EVOLUTION_LINES[key].length - 1 && TRANSFORM_FORMS[key] && state.inventory.awakeningCore) {
      progress.transformation = TRANSFORM_FORMS[key].mode;
      state.inventory.awakeningCore--;
    }
  }
  autoSave(state.running);
  if (profileIndividualId) renderProfile();
  else renderBag();
}
ui.bagContent.onclick = async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.profile) return void openProfile(button.dataset.profile);
  await handleGrowthAction(button);
};
ui.profileScreen.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-active],button[data-team],button[data-candy],button[data-evolve],button[data-gene],button[data-memory],button[data-equip-profile],button[data-unequip],button[data-awaken-profile]");
  if (button) void handleGrowthAction(button);
});
$("#closeProfile").onclick = () => void closeProfile();
$("#openShop").onclick = () => openPixelShop("bag");
$("#closeBag").onclick = closeBagScreen;
$("#saveTeam").onclick = () => { autoSave(false); $("#bagSummary").textContent = "队伍与培养数据已保存"; };
$("#battleBag").onclick = () => openBagScreen("battle");
ui.shopTabs.onclick = (event) => {
  const button = event.target.closest("button[data-shop-tab]");
  if (!button) return;
  shopCategory = button.dataset.shopTab;
  renderShop();
};
ui.shopGrid.onclick = (event) => {
  const refresh = event.target.closest("button[data-use-ticket]");
  if (refresh && state.inventory.refreshTicket) {
    state.inventory.refreshTicket--;
    const categories = [...new Set(SHOP_ITEMS.map((item) => item.category))].filter((category) => category !== "特殊");
    shopCategory = categories[Math.floor(Math.random() * categories.length)];
    shopDisplayOrder = shuffled(SHOP_ITEMS.filter((item) => item.category === shopCategory).map((item) => item.key));
    autoSave(false);
    renderShop();
    $("#shopBalance").textContent = `刷新成功：发现新的「${shopCategory}」货架 · 刷新券剩余 ${state.inventory.refreshTicket}`;
    return;
  }
  const button = event.target.closest("button[data-purchase]");
  if (button) purchaseShopItem(button.dataset.purchase);
};
$("#closeShop").onclick = () => shopReturnContext === "world" ? openWorldMap() : openBagScreen(bagReturnContext);
ui.roster.addEventListener("click", (e) => {
  const c = e.target.closest(".mon-card");
  if (!c) return;
  const k = c.dataset.mon,
    i = state.selected.indexOf(k);
  if (i >= 0) state.selected.splice(i, 1);
  else if (state.selected.length < (state.teamBuilderMode === "starter" ? 1 : 3)) state.selected.push(k);
  ui.roster
    .querySelectorAll(".mon-card")
    .forEach((x) =>
      x.classList.toggle("selected", state.selected.includes(x.dataset.mon)),
    );
  const max = state.teamBuilderMode === "starter" ? 1 : 3;
  ui.pickHint.textContent = state.teamBuilderMode === "starter" ? `已选择 ${state.selected.length} / ${max}` : `已选择 ${state.selected.length} / 3 · 至少选择 1 只`;
  ui.confirm.disabled = state.selected.length < 1;
});
ui.rosterPrev.onclick = () => {
  if (rosterPage <= 0) return;
  rosterPage--;
  renderRoster();
};
ui.rosterNext.onclick = () => {
  rosterPage++;
  renderRoster();
};
$("#newGame").onclick = openSaveScreen;
$("#openPokedex").onclick = () => {
  renderPokedex();
  showScreen(ui.pokedex);
};
$("#closePokedex").onclick = () => showScreen(ui.home);
$("#continueGame").onclick = openSaveScreen;
$("#closeSaves").onclick = () => showScreen(ui.home);
$("#importSave").onclick = () => $("#saveFile").click();
$("#saveFile").onchange = (event) => { const file = event.target.files?.[0]; if (file) void importSaveFile(file); event.target.value = ""; };
ui.saveSlots.onclick = (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const slot = Number(button.dataset.newSlot || button.dataset.continueSlot || button.dataset.renameSlot || button.dataset.copySlot || button.dataset.exportSlot || button.dataset.deleteSlot);
  if (button.dataset.newSlot) return beginNewSlot(slot);
  if (button.dataset.continueSlot) return void continueSlot(slot);
  if (button.dataset.renameSlot) {
    const name = prompt("输入新的存档名称（最多12个字）", saveIndex.slots[slot]?.name || `冒险${slot}`)?.trim().slice(0, 12);
    if (name) { saveIndex.slots[slot].name = name; persistSaveIndex(); renderSaveSlots(); }
  }
  if (button.dataset.copySlot) {
    const target = [1, 2, 3].find((candidate) => !getSave(candidate));
    if (!target) return alert("没有空存档位，无法复制。");
    const data = getSave(slot);
    localStorage.setItem(slotKey(target), JSON.stringify({ ...data, savedAt: new Date().toISOString(), inBattle: false }));
    saveIndex.slots[target] = saveSummary(data, target, `${saveIndex.slots[slot].name}副本`);
    persistSaveIndex();
    renderSaveSlots();
  }
  if (button.dataset.exportSlot) exportSlot(slot);
  if (button.dataset.deleteSlot && confirm(`确定删除“${saveIndex.slots[slot]?.name}”吗？此操作不能撤销。`)) {
    localStorage.setItem(`${slotKey(slot)}-deleted-backup`, localStorage.getItem(slotKey(slot)) || "");
    localStorage.removeItem(slotKey(slot));
    saveIndex.slots[slot] = { exists: false };
    if (activeSlot === slot) {
      activeSlot = [1, 2, 3].find((candidate) => getSave(candidate)) || 1;
      resetGameState();
    }
    persistSaveIndex();
    renderSaveSlots();
  }
};
ui.confirm.onclick = () => {
  syncBackgroundMusic();
  if (state.teamBuilderMode === "starter") startCampaign();
  else startBattle();
};
ui.moves.addEventListener("click", (e) => {
  const b = e.target.closest(".move");
  if (!b || gamePaused) return;
  const index = +b.dataset.move;
  const mobilePreview = matchMedia("(pointer: coarse)").matches || innerWidth <= 900;
  if (mobilePreview && previewMoveIndex !== index) {
    previewMoveIndex = index;
    ui.moves.querySelectorAll(".move").forEach((button) => button.classList.toggle("previewing", button === b));
    const move = movesForUnit(activeP())[index];
    const estimate = move.power ? estimateDamage(move, activeP(), activeE()) : null;
    ui.message.textContent = `${move.name} · 威力${move.power || "—"} · 消耗${move.cost} · ${estimate ? `预计${estimate.low}-${estimate.high}` : moveDescription(move)} · 再点释放`;
    return;
  }
  previewMoveIndex = -1;
  b.classList.add("chosen");
  chooseMove(index);
});
ui.bench.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) switchMon(+b.dataset.switch);
});
ui.transformAction.onclick = () => void activateTransformation();
ui.captureActions.onclick = (event) => {
  const button = event.target.closest("button[data-ball]");
  if (button) void attemptCapture(button.dataset.ball);
};
ui.next.onclick = () => {
  if (state.pendingRewards.length) showRewards();
  else if (state.battle >= CAMPAIGN.length) {
    state.battle = 0;
    showScreen(ui.home);
  } else startBattle();
};
ui.rewardChoices.addEventListener("click", (event) => {
  const card = event.target.closest(".reward-card");
  if (!card) return;
  ui.rewardChoices.querySelectorAll("button").forEach((button) => button.disabled = true);
  void applyReward(state.pendingRewards[Number(card.dataset.reward)]);
});
let chestTimer = null;
function revealChest() {
  if (state.chestState === "choice" || state.chestState === "claimed") return;
  clearTimeout(chestTimer);
  state.chestState = "choice";
  ui.chestOpen.classList.add("revealed");
  ui.chestSkip.hidden = true;
  setTimeout(() => {
    ui.chestOpen.hidden = true;
    renderRewardCards();
    ui.rewardChoices.hidden = false;
    ui.rewardChoices.querySelectorAll(".reward-card").forEach((card, index) => card.style.animationDelay = `${index * 90}ms`);
  }, 180);
  playSound("confirm", 0.72, 1.14);
  autoSave(false);
}
ui.chestOpen.onclick = () => {
  if (state.chestState !== "closed") return;
  state.chestState = "opening";
  ui.chestOpen.classList.add("opening");
  ui.chestSkip.hidden = false;
  playSound("ogaCoins", 0.65, 0.82);
  chestTimer = setTimeout(revealChest, 820);
  setTimeout(revealChest, 1600);
};
ui.chestSkip.onclick = revealChest;
const GUIDE_CHAPTERS = {
  starter: { title: "选择初始伙伴", summary: "定位、难度和进化路线", focus: null, steps: [
    "先点击宝可梦卡片查看定位。小火龙偏爆发，杰尼龟最稳定，妙蛙种子擅长中毒与回复。",
    "初始选择会创建第一个独立个体；以后捕获的同种宝可梦也会保留自己的等级、基因和技能潜能。",
  ] },
  world: { title: "地图探索", summary: "移动、调查、区域切换", focus: "world", steps: [
    "使用方向键、WASD或左下虚拟方向键移动。水面、建筑和虚空不能直接穿过。",
    "靠近商店、宝箱、调查点或训练家后，点击右下方“调查”。地图下方会提示附近目标。",
    "“区域地图”可以返回已经解锁的地区。击败区域首领后，可立即前往下一区或继续探索。",
  ] },
  battle: { title: "战斗基础", summary: "属性、能量和换人", focus: "battle", steps: [
    "生命归零会倒下。蓝色能量上限为200；招式会消耗能量，每回合结束回复10点。",
    "手机上第一次点击招式会展开威力、消耗、潜能和预计伤害；再次点击才会释放。",
    "黄色边框表示属性克制。白色是普通伤害，蓝色是效果拔群，灰紫色是效果不佳，黄色文字才是暴击。",
    "更换宝可梦通常会消耗回合并让对手行动；新手阶段第一次更换会获得保护。",
  ] },
  capture: { title: "捕获伙伴", summary: "捕获资格、概率和精灵球", focus: "capture", steps: [
    "只有未进化形态、没有进化路线的宝可梦和神兽可以捕获；进化后的训练家宝可梦禁止投球且不会消耗球。",
    "降低目标生命并施加中毒或麻痹可以提高捕获率。大师球在符合捕获资格时必定成功。",
    "捕获成功的新个体会进入“背包与伙伴”，不会自动替换当前队伍。",
  ] },
  reward: { title: "奖励与宝箱", summary: "击倒奖励和战利品揭示", focus: "reward", steps: [
    "每击倒一只敌人会立即获得金币和经验，多敌人战斗还会出现一次战术路线三选一。",
    "战后先点击关闭的宝箱。只有开锁动画完成后才会显示三项奖励，再选择一项带走。",
  ] },
  bag: { title: "背包与个人主页", summary: "培养、装备和个体管理", focus: "bag", steps: [
    "伙伴列表只展示摘要；点击“查看3D主页与培养”进入该宝可梦的个人页面。",
    "经验糖果、进化、四项基因、技能潜能和觉醒都在个人主页操作。",
    "装备属于具体个体。同一件装备只有一份时，不能同时装备给多个伙伴。",
  ] },
  evolution: { title: "等级与进化", summary: "条件、属性提升和新技能", focus: "bag", steps: [
    "经验满足后等级自动提升；达到进化等级后，个人主页会开放进化按钮。",
    "进化会提高生命、攻击和防御，并把第一招升级为当前形态的代表技能；技能潜能会继承原技能槽。",
  ] },
  shop: { title: "商店与金币", summary: "价格、库存和购买结果", focus: "shop", steps: [
    "商品卡显示价格、持有数量与购买后余额。商店没有训练家等级购买门槛。",
    "部分稀有商品每个区域限购；购买后会明确进入精灵球、消耗品、装备或培养材料标签。",
  ] },
  transform: { title: "Mega与极巨化", summary: "核心、条件和专属招式", focus: "transform", steps: [
    "兼容伙伴完成最终进化后，可在个人主页消耗觉醒核心解锁Mega进化或极巨化。",
    "战斗中觉醒按钮会显示条件。极巨化持续3回合并提高生命，Mega形态提高攻击与防御。",
    "觉醒后第一招会变成专属招式；本场使用一次后不能再次使用。",
  ] },
};
let guideReplayFromManual = false;
function clearGuideFocus() {
  document.body.classList.remove("tutorial-skills", ...Object.keys(GUIDE_CHAPTERS).map((key) => `guide-focus-${GUIDE_CHAPTERS[key].focus}`).filter((name) => !name.endsWith("-null")));
}
function startGuide(chapter, force = false) {
  const guide = GUIDE_CHAPTERS[chapter];
  if (!force && (ROSTER_QA || TRANSFORM_QA || MODEL_QA || REWARD_QA || SHOP_QA || BUILD40_QA)) return;
  if (!guide || (!force && (!state.tutorial?.enabled || state.tutorial.completed?.includes(chapter) || state.tutorial.skipped?.includes(chapter)))) return;
  state.tutorial ||= { enabled: true, currentChapter: null, currentStep: 0, completed: [], skipped: [], hintsShown: {}, firsts: {} };
  state.tutorial.currentChapter = chapter;
  state.tutorial.currentStep = force ? 0 : Math.max(0, state.tutorial.currentStep || 0);
  showGuideStep();
}
function showGuideStep() {
  const chapter = state.tutorial.currentChapter;
  const guide = GUIDE_CHAPTERS[chapter];
  if (!guide) return;
  const index = Math.min(guide.steps.length - 1, state.tutorial.currentStep || 0);
  clearGuideFocus();
  if (guide.focus) document.body.classList.add(`guide-focus-${guide.focus}`);
  if (chapter === "battle") document.body.classList.add("tutorial-skills");
  ui.tutorialTitle.textContent = `${guide.title} ${index + 1} / ${guide.steps.length}`;
  ui.tutorialText.textContent = guide.steps[index];
  $("#closeTutorial").textContent = index === guide.steps.length - 1 ? "完成" : "下一步";
  ui.tutorial.classList.add("show");
}
function finishGuide(skipped = false) {
  const chapter = state.tutorial.currentChapter;
  if (chapter) {
    const list = skipped ? state.tutorial.skipped : state.tutorial.completed;
    if (!list.includes(chapter)) list.push(chapter);
  }
  state.tutorial.currentChapter = null;
  state.tutorial.currentStep = 0;
  clearGuideFocus();
  ui.tutorial.classList.remove("show");
  if (state.selected.length) autoSave(state.running);
  if (guideReplayFromManual) { guideReplayFromManual = false; renderManual(); showScreen(ui.manualScreen); }
}
$("#closeTutorial").onclick = () => {
  const guide = GUIDE_CHAPTERS[state.tutorial.currentChapter];
  if (!guide) return finishGuide();
  if ((state.tutorial.currentStep || 0) < guide.steps.length - 1) {
    state.tutorial.currentStep++;
    showGuideStep();
  } else finishGuide(false);
};
$("#skipTutorial").onclick = () => finishGuide(true);
function renderManual() {
  ui.manualGrid.innerHTML = Object.entries(GUIDE_CHAPTERS).map(([key, guide], index) => {
    const learned = state.tutorial?.completed?.includes(key);
    const skipped = state.tutorial?.skipped?.includes(key);
    return `<article class="manual-card"><b>${index + 1}. ${guide.title}</b><p>${guide.summary}<br>${learned ? "✓ 已学习" : skipped ? "已跳过 · 可重播" : "未学习"}</p><button data-replay-guide="${key}">播放教学</button></article>`;
  }).join("");
}
$("#openManual").onclick = () => { renderManual(); showScreen(ui.manualScreen); };
$("#closeManual").onclick = () => showScreen(ui.home);
ui.manualGrid.onclick = (event) => {
  const button = event.target.closest("button[data-replay-guide]");
  if (!button) return;
  guideReplayFromManual = true;
  startGuide(button.dataset.replayGuide, true);
};
$("#speed").onclick = (e) => {
  animationSpeed = animationSpeed === 1 ? 2 : 1;
  e.currentTarget.textContent = `速度 ${animationSpeed}×`;
  autoSave(state.running);
};
$("#skip").onclick = (e) => {
  skipAnimations = true;
  e.currentTarget.textContent = "正在跳过";
};
$("#pause").onclick = (e) => {
  gamePaused = !gamePaused;
  e.currentTarget.textContent = gamePaused ? "继续" : "暂停";
  document.body.classList.toggle("game-paused", gamePaused);
  ui.message.textContent = gamePaused ? "游戏已暂停 · 当前回合已保存" : "继续战斗 · 请选择行动";
  if (gamePaused) autoSave(state.running);
};
$("#music").onclick = (e) => {
  musicVolume = musicVolume >= 1 ? 0 : Math.round((musicVolume + 0.2) * 10) / 10;
  e.currentTarget.textContent = `音乐 ${Math.round(musicVolume * 100)}%`;
  syncBackgroundMusic();
  autoSave(state.running);
};
$("#sfx").onclick = (e) => {
  sfxVolume = sfxVolume >= 1 ? 0 : Math.round((sfxVolume + 0.2) * 10) / 10;
  e.currentTarget.textContent = `音效 ${Math.round(sfxVolume * 100)}%`;
  autoSave(state.running);
};
$("#quality").onclick = (e) => {
  state.quality = state.quality === "HIGH" ? "LOW" : "HIGH";
  renderer.setPixelRatio(
    state.quality === "HIGH" ? Math.min(devicePixelRatio, 1.7) : 1,
  );
  bloom.strength = state.quality === "HIGH" ? 0.85 : 0.35;
  e.currentTarget.textContent = `画质 ${state.quality}`;
};

function syncClock(now) {
  clock.elapsedTime = now / 1000;
  requestAnimationFrame(syncClock);
}
requestAnimationFrame(syncClock);
function localizeSprites() {
  document
    .querySelectorAll('[style*="raw.githubusercontent.com/PokeAPI"]')
    .forEach((el) => {
      const match = el.style.backgroundImage.match(/\/(\d+)\.png/);
      if (match)
        el.style.backgroundImage = `url("./assets/sprites/${match[1]}.png")`;
    });
}
const spriteObserver = new MutationObserver(localizeSprites);
spriteObserver.observe(document.body, { childList: true, subtree: true });
async function boot() {
  migrateLegacySaveToSlots();
  if (ROSTER_QA) {
    state.teamBuilderMode = "team";
    state.unlocked = Object.keys(MONS);
    state.selected = [STARTERS[0]];
    showScreen(ui.select);
  }
  renderRoster();
  localizeSprites();
  $("#continueGame").disabled = false;
  setArena("city");
  loop(performance.now());
  try {
    ui.loadText.textContent = "正在载入竞技场建筑…";
    await loadArenaAssets();
    ui.loadText.textContent = "正在载入初始伙伴…";
    await Promise.all(STARTERS.map((key) => ensureModelStage(key, 0)));
    await Promise.all([loadBallModel("pokeball"), loadBallModel("masterball")]);
    if (["trainer", "wild", "duplicate"].includes(BUILD40_QA)) {
      state.selected = ["charizard"];
      state.unlocked = ["charizard"];
      state.progression.charizard = { level: 12, exp: 0, evolutionStage: 0, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
      ensureIndividual("charizard", { starter: true });
      if (BUILD40_QA === "duplicate") {
        state.progression.blastoise = { level: 8, exp: 0, evolutionStage: 0, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
        ensureIndividual("blastoise");
        state.unlocked.push("blastoise");
      }
      state.pendingEncounter = { type: BUILD40_QA, keys: ["blastoise"], stage: BUILD40_QA === "trainer" ? 1 : 0 };
      localStorage.setItem("pokemon-nexus-tutorial", "1");
      await startBattle();
    } else if (BUILD40_QA === "bag") {
      state.selected = ["charizard"];
      state.unlocked = ["charizard", "blastoise", "venusaur", "pikachu", "eevee", "snorlax", "gardevoir", "scizor", "greninja"];
      for (const key of state.unlocked) {
        state.progression[key] = { level: key === "charizard" ? 32 : 18, exp: 20, evolutionStage: key === "charizard" ? 1 : 0, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
        ensureIndividual(key, { starter: key === "charizard" });
      }
      state.materials = { gene: 9, memory: 6 };
      state.inventory = { ...DEFAULT_INVENTORY, smallCandy: 3, largeCandy: 2, awakeningCore: 1 };
      state.equipment = { "shell-bell": 1, "quick-claw": 1 };
      state.coins = 500;
      openBagScreen("home");
    } else if (TRANSFORM_QA) {
      const key = TRANSFORM_QA === "gmax" ? "blastoise" : "charizard";
      state.progression[key] = {
        level: 12, evolutionStage: EVOLUTION_LINES[key].length - 1, hpBonus: 0.2,
        damageBonus: 0.15, startEnergy: 40, ultimateBonus: 0.15,
        transformation: TRANSFORM_FORMS[key].mode,
      };
      state.selected = [key];
      state.unlocked = [key];
      localStorage.setItem("pokemon-nexus-tutorial", "1");
      ensureIndividual(key, { starter: true });
      state.pendingEncounter = { type: "trainer", keys: [key === "blastoise" ? "charizard" : "blastoise"], stage: 0, region: 0, arena: "city" };
      await startBattle();
    } else if (MODEL_QA && MONS[MODEL_QA]) {
      state.progression[MODEL_QA] = { level: 50, exp: 0, evolutionStage: EVOLUTION_LINES[MODEL_QA].length - 1, hpBonus: 0, damageBonus: 0, startEnergy: 20, ultimateBonus: 0, transformation: null };
      state.selected = [MODEL_QA];
      state.unlocked = [MODEL_QA];
      localStorage.setItem("pokemon-nexus-tutorial", "1");
      await startCampaign();
    } else if (REWARD_QA) {
      state.selected = ["charizard"];
      state.unlocked = ["charizard"];
      state.progression.charizard = { level: 15, exp: 330, evolutionStage: 0, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
      state.battleLoot = { coins: 42, exp: 78, drops: ["精灵球 ×1"] };
      state.pendingRewards = [
        { id: "smallCandy", amount: 1, icon: "▲", title: "小型经验糖果", text: "进入背包，可令指定伙伴获得 500 经验。" },
        { id: "coins", amount: 45, icon: "◈", title: "联盟金币袋", text: "立即获得 45 金币。" },
        { id: "balls", amount: 2, icon: "●", title: "精灵球补给", text: "获得 2 个精灵球。" },
      ];
      state.chestState = "closed";
      showRewards();
    } else if (SHOP_QA) {
      state.selected = ["charizard"];
      state.unlocked = ["charizard"];
      state.coins = 1000;
      state.progression.charizard = { level: 40, exp: 0, evolutionStage: 2, hpBonus: 0, damageBonus: 0, startEnergy: 0, ultimateBonus: 0, transformation: null };
      void showShop();
    }
    setArena("city");
  } catch (err) {
    console.error("模型载入失败", err);
    ui.loadText.textContent = `模型载入失败：${err?.message || err}`;
    document.body.dataset.loadError = err?.stack || String(err);
    return;
  }
  ui.loading.classList.add("hide");
  document.addEventListener("pointerdown", (event) => {
    syncBackgroundMusic();
    if (event.target.closest("button")) playSound("click", 0.28);
  }, { once: true });
  setTimeout(() => ui.loading.remove(), 650);
}
window.__nexusDebug = { THREE, scene, actors, camera, models };
window.nexusBack = () => {
  if (ui.home.classList.contains("is-visible")) return false;
  if (state.running) autoSave(true);
  else autoSave(false);
  state.running = false;
  showScreen(ui.home);
  $("#continueGame").disabled = false;
  return true;
};
boot();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
