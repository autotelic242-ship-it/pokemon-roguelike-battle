export const BUILD_VERSION = 40;
export const POTENTIAL_MIN = 50;
export const POTENTIAL_INITIAL_MAX = 125;
export const POTENTIAL_MAX = 299;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

export function claimOnce(ledger, key) {
  if (!ledger || ledger[key]) return false;
  ledger[key] = true;
  return true;
}

export function expNeeded(level) {
  return 55 + clamp(level, 1, 100) * 8;
}

export function potentialDamageMultiplier(potential) {
  return 0.8 + clamp(potential, POTENTIAL_MIN, POTENTIAL_MAX) / 250;
}

export function potentialEnergyMultiplier(potential) {
  return Math.max(0.55, 1.12 - clamp(potential, POTENTIAL_MIN, POTENTIAL_MAX) / 520);
}

export function potentialEnergyCost(baseCost, potential) {
  return Math.max(10, Math.round(Math.max(0, baseCost) * potentialEnergyMultiplier(potential)));
}

export function captureEligibility({ evolutionStage = 0, legendary = false, boss = false } = {}) {
  if (boss) return { allowed: false, reason: "首领形态受到结界保护" };
  if (legendary) return { allowed: true, reason: "神兽可以捕获" };
  if (evolutionStage > 0) return { allowed: false, reason: "进化形态无法捕获，请寻找其初始形态" };
  return { allowed: true, reason: "可以捕获" };
}

export function captureChance({ ball = "poke", hp = 1, maxHp = 1, status = false, legendary = false } = {}) {
  if (ball === "master") return 1;
  const lostRatio = 1 - clamp(hp, 0, Math.max(1, maxHp)) / Math.max(1, maxHp);
  let chance = Math.min(0.86, 0.24 + lostRatio * 0.65 + (status ? 0.08 : 0));
  if (ball === "great") chance = Math.min(0.92, chance * 1.35);
  if (legendary) chance *= 0.45;
  return clamp(chance, 0.01, 1);
}

export function hashText(text) {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSkillPotential(moveNames, seed, starter = false) {
  const random = seededRandom(typeof seed === "number" ? seed : hashText(seed));
  const result = {};
  moveNames.forEach((name, index) => {
    const rolled = POTENTIAL_MIN + Math.floor(random() * (POTENTIAL_INITIAL_MAX - POTENTIAL_MIN + 1));
    result[name] = starter && index === 0 ? Math.max(90, rolled) : rolled;
  });
  return result;
}

export function createIndividual(speciesKey, moveNames, options = {}) {
  const capturedAt = options.capturedAt || new Date().toISOString();
  const serial = options.serial || hashText(`${speciesKey}:${capturedAt}`).toString(36);
  const id = options.id || `${speciesKey}-${serial}`;
  return {
    id,
    speciesKey,
    level: clamp(options.level || 1, 1, 100),
    exp: Math.max(0, Number(options.exp) || 0),
    evolutionStage: Math.max(0, Number(options.evolutionStage) || 0),
    skillPotential: options.skillPotential || createSkillPotential(moveNames, hashText(id), options.starter),
    genes: {
      hp: Math.max(0, Number(options.genes?.hp) || 0),
      atk: Math.max(0, Number(options.genes?.atk) || 0),
      def: Math.max(0, Number(options.genes?.def) || 0),
      speed: Math.max(0, Number(options.genes?.speed) || 0),
    },
    equipmentKey: options.equipmentKey || null,
    capturedAt,
  };
}

export function extractionGain(donorPotential, targetPotential, sameMove = true) {
  const donor = clamp(donorPotential, POTENTIAL_MIN, POTENTIAL_MAX);
  const target = clamp(targetPotential, POTENTIAL_MIN, POTENTIAL_MAX);
  if (donor <= target) return 0;
  const efficiency = sameMove ? 1 : 0.5;
  return Math.max(1, Math.ceil(Math.ceil((donor - target) * 0.35) * efficiency));
}

export const DEFAULT_INVENTORY = Object.freeze({
  pokeBall: 15,
  greatBall: 0,
  masterBall: 1,
  potion: 2,
  fullRestore: 0,
  reviveHerb: 0,
  smallCandy: 0,
  largeCandy: 0,
  powerBoost: 0,
  defenseBoost: 0,
  energyDrink: 0,
  refreshTicket: 0,
});

export const SHOP_ITEMS = Object.freeze([
  { key: "pokeBall", category: "捕获", name: "精灵球 ×3", price: 30, amount: 3, icon: "ball-red" },
  { key: "greatBall", category: "捕获", name: "高级球 ×2", price: 55, amount: 2, level: 15, icon: "ball-blue" },
  { key: "masterBall", category: "捕获", name: "大师球", price: 300, amount: 1, level: 30, limitPerRegion: 1, icon: "ball-master" },
  { key: "potion", category: "回复", name: "好伤药 ×2", price: 20, amount: 2, icon: "potion" },
  { key: "fullRestore", category: "回复", name: "全满药", price: 40, amount: 1, icon: "full-restore" },
  { key: "reviveHerb", category: "回复", name: "复活草", price: 50, amount: 1, icon: "revive" },
  { key: "smallCandy", category: "培养", name: "小型经验糖果", price: 40, amount: 1, icon: "candy-small" },
  { key: "largeCandy", category: "培养", name: "大型经验糖果", price: 80, amount: 1, icon: "candy-large" },
  { key: "gene", category: "培养", name: "属性基因", price: 69, amount: 1, icon: "gene" },
  { key: "memory", category: "培养", name: "技能记忆", price: 59, amount: 1, icon: "memory" },
  { key: "powerBoost", category: "战斗", name: "力量强化", price: 15, amount: 1, icon: "power" },
  { key: "defenseBoost", category: "战斗", name: "防御强化", price: 15, amount: 1, icon: "defense" },
  { key: "energyDrink", category: "战斗", name: "能量饮料", price: 10, amount: 1, icon: "energy" },
  { key: "shell-bell", category: "装备", name: "贝壳之铃", price: 100, amount: 1, icon: "bell" },
  { key: "leftovers", category: "装备", name: "吃剩的东西", price: 100, amount: 1, icon: "leftovers" },
  { key: "rocky-helmet", category: "装备", name: "凸凸头盔", price: 100, amount: 1, icon: "helmet" },
  { key: "sitrus-berry", category: "装备", name: "文柚果", price: 90, amount: 1, icon: "berry" },
  { key: "quick-claw", category: "装备", name: "先制之爪", price: 110, amount: 1, icon: "claw" },
  { key: "wise-glasses", category: "装备", name: "博识眼镜", price: 115, amount: 1, icon: "glasses" },
  { key: "awakeningCore", category: "觉醒", name: "Mega/极巨化核心", price: 260, amount: 1, level: 30, icon: "core" },
  { key: "refreshTicket", category: "特殊", name: "商店刷新券", price: 29, amount: 1, icon: "ticket" },
]);

export const REGIONS = Object.freeze([
  { key: "neon", name: "霓虹训练镇", theme: "town", wild: ["charizard", "blastoise", "venusaur", "pikachu", "eevee"] },
  { key: "forest", name: "翠影森林", theme: "forest", wild: ["venusaur", "gardevoir", "scizor", "snorlax", "lucario"] },
  { key: "bay", name: "风暴海湾", theme: "bay", wild: ["blastoise", "gyarados", "greninja", "dragonite", "garchomp"] },
  { key: "sky", name: "天空遗迹", theme: "ruins", wild: ["metagross", "tyranitar", "mew", "rayquaza", "lugia", "hooh", "kyogre"] },
]);

export function migrateSave(data, moveNamesForSpecies = () => []) {
  const source = data && typeof data === "object" ? structuredClone(data) : {};
  if (source.version >= BUILD_VERSION && source.individuals && source.collection) {
    source.inventory = { ...DEFAULT_INVENTORY, ...(source.inventory || {}) };
    source.materials = { gene: 0, memory: 0, ...(source.materials || {}) };
    return source;
  }
  const species = [...new Set([...(source.unlocked || []), ...(source.selected || [])])];
  const individuals = {};
  const collection = {};
  const activeIndividuals = {};
  species.forEach((key) => {
    const progress = source.progression?.[key] || {};
    const individual = createIndividual(key, moveNamesForSpecies(key), {
      id: `legacy-${key}`,
      serial: `legacy-${key}`,
      level: progress.level || 1,
      exp: progress.exp || 0,
      evolutionStage: progress.evolutionStage || 0,
      genes: {
        hp: Math.round((progress.hpBonus || 0) * 100),
        atk: Math.round((progress.damageBonus || 0) * 100),
        def: 0,
        speed: 0,
      },
      starter: (source.selected || [])[0] === key,
      capturedAt: source.savedAt || "legacy",
    });
    individuals[individual.id] = individual;
    collection[key] = [individual.id];
    activeIndividuals[key] = individual.id;
  });
  return {
    ...source,
    version: BUILD_VERSION,
    inventory: { ...DEFAULT_INVENTORY, ...(source.inventory || {}) },
    materials: { gene: 0, memory: 0, ...(source.materials || {}) },
    equipment: Object.fromEntries((source.relics || []).map((key) => [key, 1])),
    individuals,
    collection,
    activeIndividuals,
    teamIds: (source.selected || []).map((key) => activeIndividuals[key]).filter(Boolean),
    route: {
      region: 0,
      map: 0,
      x: 5,
      y: 6,
      cleared: [],
      opened: [],
      events: [],
      ...(source.route || {}),
    },
    rewardClaims: source.rewardClaims || {},
  };
}
