const state = {
  view: "home",
  miniPage: "",
  miniPayload: null,
  navStack: [],
  mainTab: "heroes",
  heroTab: "builds",
  selectedHero: "",
  heroFilter: "全部",
  heroSortMode: "play",
  augmentRarity: "all",
  augmentVersion: "全部",
  augmentSortMode: "winRate",
  itemViewMode: "category",
  search: "",
  modalSkills: false,
  modalType: "",
  modalPayload: null,
  syncing: false,
  syncStatus: "",
  syncDetail: {},
  discoverShuffleSeed: 0,
  helperFilter: "all",
  assistantTab: "all",
  assistantBuildIndex: 0,
  assistantSearch: "",
  heroRecommendSearch: "",
  heroRecommendRarity: "prismatic",
  assistantSlots: ["", "", "", ""],
  assistantUsePlayerGuides: false,
  buildCompactMode: true,
  highlightBuildName: "",
  hiddenBuildsMap: {},
  resetScrollOnRender: false,
  data: null,
};


const LEVEL_WEIGHT = {
  SSS: 5,
  SS: 4,
  S: 3,
  A: 2,
  B: 1,
  UNKNOW: 0,
  UNKNOWN: 0,
};

const ROLE_ORDER = ["战士", "法师", "坦克", "刺客", "射手", "软辅", "辅助"];
const BUILD_LEVEL_WEIGHT = {
  SSS: 6,
  SS: 5,
  S: 4,
  A: 3,
  B: 2,
  UNKNOW: 0,
  UNKNOWN: 0,
};
const LOCAL_STATE_KEY = "hks_local_state_v1";

const DISCOVER_FEED_TABS = [
  ["discover", "随便看看"],
  ["builds", "构建方案"],
  ["combos", "通用搭配"],
  ["links", "海克斯联动"],
  ["special", "特殊联动"],
  ["trap", "陷阱联动"],
];
const DISCOVER_BUILD_LEVEL_FILTERS = [
  ["all", "全部"],
  ["SSS", "SSS"],
  ["SS", "SS"],
  ["S", "S"],
  ["A", "A"],
  ["B", "B"],
];
const DISCOVER_RARITY_FILTERS = [
  ["all", "全部"],
  ["prismatic", "棱彩"],
  ["gold", "黄金"],
  ["silver", "白银"],
];
const DISCOVER_BATCH_SIZE = {
  discover: 6,
  builds: 6,
  combos: 6,
  links: 8,
  special: 8,
  trap: 8,
};

const el = (html) => {
  const div = document.createElement("div");
  div.innerHTML = html.trim();
  return div.firstElementChild;
};

const safeArray = (value) => Array.isArray(value) ? value : [];

function getSearchKeyword() {
  return normalizeSearchKeyword(state.search || "");
}

function hasSearchKeyword() {
  return !!getSearchKeyword();
}

function stripSearchHtml(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-zA-Z0-9#]+;/g, " ");
}

function normalizeSearchKeyword(value) {
  return stripSearchHtml(value)
    .toLowerCase()
    .replace(/[\s\-_'·,，.。/\\()（）【】\[\]{}:：;；!！?？<>&|“”"’]+/g, "")
    .trim();
}

const PINYIN_INITIAL_BOUNDS = [
  ["a", "阿"], ["b", "八"], ["c", "嚓"], ["d", "咑"], ["e", "妸"], ["f", "发"],
  ["g", "旮"], ["h", "哈"], ["j", "讥"], ["k", "咔"], ["l", "垃"], ["m", "妈"],
  ["n", "拿"], ["o", "噢"], ["p", "啪"], ["q", "七"], ["r", "然"], ["s", "撒"],
  ["t", "他"], ["w", "挖"], ["x", "昔"], ["y", "压"], ["z", "匝"],
];
const PINYIN_COLLATOR = (() => {
  try { return new Intl.Collator("zh-Hans-u-co-pinyin"); } catch { return null; }
})();
const PINYIN_SYLLABLES = "a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lue lun luo lv lve ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nue nuo nv nve o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo".split(" ").sort((a, b) => b.length - a.length);

function pinyinInitialChar(char) {
  if (!char) return "";
  if (/^[a-z0-9]$/i.test(char)) return char.toLowerCase();
  if (!/[\u4e00-\u9fff]/.test(char)) return "";
  if (!PINYIN_COLLATOR) return "";
  let letter = "z";
  for (const [initial, bound] of PINYIN_INITIAL_BOUNDS) {
    if (PINYIN_COLLATOR.compare(char, bound) >= 0) letter = initial;
    else break;
  }
  return letter;
}

function pinyinInitials(value) {
  return Array.from(stripSearchHtml(value)).map(pinyinInitialChar).join("");
}

function latinPinyinToInitials(value) {
  const text = normalizeSearchKeyword(value);
  if (!/^[a-z]+$/.test(text)) return "";
  let output = "";
  let index = 0;
  while (index < text.length) {
    const found = PINYIN_SYLLABLES.find((syllable) => text.startsWith(syllable, index));
    if (found) {
      output += found[0];
      index += found.length;
    } else {
      output += text[index];
      index += 1;
    }
  }
  return output;
}

function isSubsequenceSearch(needle, haystack) {
  if (!needle || !haystack) return false;
  let cursor = 0;
  for (const char of haystack) {
    if (char === needle[cursor]) cursor += 1;
    if (cursor >= needle.length) return true;
  }
  return false;
}

function textMatches(value, keyword = getSearchKeyword()) {
  const key = normalizeSearchKeyword(keyword);
  if (!key) return true;
  const text = normalizeSearchKeyword(value);
  if (text.includes(key)) return true;
  const initials = pinyinInitials(value);
  if (initials.includes(key)) return true;
  if (key.length >= 2 && /^[a-z0-9]+$/.test(key) && isSubsequenceSearch(key, initials)) return true;
  const queryInitials = key.length >= 5 ? latinPinyinToInitials(key) : "";
  return !!queryInitials && queryInitials !== key && (initials === queryInitials || initials.startsWith(queryInitials));
}

function directTextMatches(value, keyword = getSearchKeyword()) {
  const key = normalizeSearchKeyword(keyword);
  if (!key) return true;
  return normalizeSearchKeyword(value).includes(key);
}

function anyTextMatches(values, keyword = getSearchKeyword()) {
  return safeArray(values).some((value) => textMatches(value, keyword));
}

function searchMatches(values, keyword = getSearchKeyword()) {
  return safeArray(values).flat(Infinity).some((value) => textMatches(value, keyword));
}

function directSearchMatches(values, keyword = getSearchKeyword()) {
  return safeArray(values).flat(Infinity).some((value) => directTextMatches(value, keyword));
}

function readLocalState() {
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalState(next) {
  try {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(next || {}));
  } catch {}
}

function updateLocalState(mutator) {
  const snapshot = readLocalState();
  mutator(snapshot);
  writeLocalState(snapshot);
  return snapshot;
}

function favoriteListKey(kind) {
  return kind === "augment" ? "favoriteAugments" : "favoriteHeroes";
}

function getFavoriteList(kind) {
  return safeArray(readLocalState()[favoriteListKey(kind)]).filter(Boolean);
}

function isHeroFavorite(name) {
  return getFavoriteList("hero").includes(name);
}

function isAugmentFavorite(name) {
  return getFavoriteList("augment").includes(name);
}

function toggleFavorite(kind, name) {
  if (!name) return;
  updateLocalState((snapshot) => {
    const key = favoriteListKey(kind);
    const list = new Set(safeArray(snapshot[key]).filter(Boolean));
    if (list.has(name)) list.delete(name);
    else list.add(name);
    snapshot[key] = [...list];
    snapshot.assistantUsePlayerGuides = !!state.assistantUsePlayerGuides;
  });
  render();
}

function persistAssistantPrefs() {
  updateLocalState((snapshot) => {
    snapshot.assistantUsePlayerGuides = !!state.assistantUsePlayerGuides;
  });
}

function refreshHeroBuildsInPlace() {
  if (state.heroTab !== "builds") return false;
  const hero = getHero(state.selectedHero);
  const container = document.getElementById("hero-content");
  if (!hero || !container) return false;
  container.innerHTML = "";
  container.appendChild(renderHeroBuilds(hero));
  bindInteractiveEntities(container);
  return true;
}

function refreshBuildConfigModalInPlace() {
  if (state.modalType !== "build-config" || !state.modalSkills) return;
  const content = document.getElementById("skill-content");
  if (!content) return;
  content.innerHTML = renderBuildConfigContent(state.modalPayload?.heroName || state.selectedHero || "");
  bindInteractiveEntities(content);
}

function refreshBuildPageAndConfigModal() {
  // 配置弹窗不关闭，底层英雄页强制重绘；然后再刷新弹窗内容，保证开关/勾选实时生效。
  render();
  refreshBuildConfigModalInPlace();
}

function persistBuildCompactMode() {
  updateLocalState((snapshot) => {
    snapshot.buildCompactMode = !!state.buildCompactMode;
  });
}

function toggleBuildCompactMode() {
  state.buildCompactMode = !state.buildCompactMode;
  persistBuildCompactMode();
  refreshHeroBuildsInPlace();
  refreshBuildConfigModalInPlace();
  showToast(state.buildCompactMode ? "已开启卡片紧凑模式" : "已关闭卡片紧凑模式", "success");
}

function getBuildHiddenKey(build) {
  if (!build) return "";
  const heroName = build.heroName || state.selectedHero || "";
  const buildName = build.name || "";
  const suffix = build.isUserCreate && build._openid ? `::${build._openid}` : "";
  return `${heroName}::${buildName}${suffix}`;
}

function isBuildHidden(build) {
  const key = getBuildHiddenKey(build);
  return !!(key && state.hiddenBuildsMap[key]);
}

function forEachBuildCardByKey(key, handler) {
  if (!key) return;
  document.querySelectorAll(".official-build-card[data-build-key]").forEach((card) => {
    if (card.dataset.buildKey === key) handler(card);
  });
}

function applyBuildHiddenToDom(key, hidden) {
  forEachBuildCardByKey(key, (card) => card.classList.toggle("is-hidden-by-config", !!hidden));
}

function applyBuildCompactToDom() {
  document.querySelectorAll(".official-builds-wrap").forEach((node) => {
    node.classList.toggle("is-compact", !!state.buildCompactMode);
  });
  document.querySelectorAll(".official-build-card").forEach((node) => {
    node.classList.toggle("is-compact", !!state.buildCompactMode);
  });
  document.querySelectorAll("[data-toggle-build-compact]").forEach((node) => {
    node.classList.toggle("on", !!state.buildCompactMode);
    node.setAttribute("aria-pressed", state.buildCompactMode ? "true" : "false");
  });
  document.querySelectorAll("[data-build-compact-text]").forEach((node) => {
    node.textContent = state.buildCompactMode ? "已开启" : "已关闭";
  });
}

function setBuildHidden(build, hidden) {
  const key = getBuildHiddenKey(build);
  if (!key) return;
  const next = updateLocalState((snapshot) => {
    const map = snapshot.hiddenBuildsMap && typeof snapshot.hiddenBuildsMap === "object" ? snapshot.hiddenBuildsMap : {};
    if (hidden) map[key] = true;
    else delete map[key];
    snapshot.hiddenBuildsMap = map;
  });
  state.hiddenBuildsMap = next.hiddenBuildsMap || {};
  applyBuildHiddenToDom(key, hidden);
  refreshBuildConfigModalInPlace();
  showToast(hidden ? "构筑已隐藏" : "构筑已恢复", "success");
}

function toggleBuildHidden(build) {
  setBuildHidden(build, !isBuildHidden(build));
}

function clearHiddenBuilds(heroName = "") {
  const next = updateLocalState((snapshot) => {
    const map = snapshot.hiddenBuildsMap && typeof snapshot.hiddenBuildsMap === "object" ? snapshot.hiddenBuildsMap : {};
    if (heroName) {
      Object.keys(map).forEach((key) => {
        if (key.startsWith(`${heroName}::`)) delete map[key];
      });
    } else {
      Object.keys(map).forEach((key) => delete map[key]);
    }
    snapshot.hiddenBuildsMap = map;
  });
  state.hiddenBuildsMap = next.hiddenBuildsMap || {};
  document.querySelectorAll(".official-build-card.is-hidden-by-config").forEach((card) => card.classList.remove("is-hidden-by-config"));
  refreshBuildConfigModalInPlace();
  showToast(heroName ? "已恢复当前英雄隐藏构筑" : "已恢复全部隐藏构筑", "success");
}

let toastTimer = null;

const escapeHtml = (text = "") =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function normalizeLevel(level) {
  const value = String(level || "").trim().toUpperCase();
  return ["SSS", "SS", "S", "A", "B"].includes(value) ? value : null;
}

function levelWeight(level) {
  return LEVEL_WEIGHT[String(level || "").toUpperCase()] ?? 0;
}

function tierClass(tier) {
  return {
    SSS: "tier-sss",
    SS: "tier-ss",
    S: "tier-s",
    A: "tier-a",
    B: "tier-b",
  }[tier] || "tier-b";
}

function rarityZh(rarity) {
  return {
    prismatic: "棱彩",
    gold: "黄金",
    silver: "白银",
  }[rarity] || "未知";
}

function dateValueToText(value = "") {
  if (!value) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  if (typeof value === "number") {
    const timestamp = value > 100000000000 ? value : value * 1000;
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString();
  }
  if (typeof value === "object") {
    const cloudDate = value.$date;
    if (cloudDate) {
      if (typeof cloudDate === "string" || typeof cloudDate === "number") return dateValueToText(cloudDate);
      const longValue = cloudDate.$numberLong || cloudDate.numberLong || cloudDate.value;
      if (longValue) return dateValueToText(Number(longValue));
    }
    const nestedValue = value.iso || value.ISODate || value.date || value.time || value.timestamp || value.value;
    if (nestedValue) return dateValueToText(nestedValue);
    return "";
  }
  return String(value || "").trim();
}

function dateValueToTimestamp(value = "") {
  const raw = dateValueToText(value);
  if (!raw) return 0;
  if (/^\d{10,13}$/.test(raw)) {
    const numberValue = Number(raw);
    return numberValue > 100000000000 ? numberValue : numberValue * 1000;
  }
  const timestamp = new Date(raw).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function formatDate(dateText = "") {
  const raw = dateValueToText(dateText);
  if (!raw) return "-";
  const timestamp = dateValueToTimestamp(raw);
  if (timestamp) {
    const date = new Date(timestamp);
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return raw.replace("T", " ").replace(/\.\d{3}Z$/, "").replace(/Z$/, "").slice(0, 16) || "-";
}

function versionParts(version = "") {
  return String(version || "")
    .match(/\d+/g)
    ?.map((part) => Number(part)) || [];
}

function compareVersionDesc(a = "", b = "") {
  const left = versionParts(a);
  const right = versionParts(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (right[index] || 0) - (left[index] || 0);
    if (diff !== 0) return diff;
  }
  return String(b).localeCompare(String(a));
}

function getAugmentChangeVersions(augment = {}) {
  return [
    ...safeArray(augment.version),
    ...safeArray(augment.changes).map((item) => item?.version),
    ...safeArray(augment.bugFixes).map((item) => item?.version),
  ].filter(Boolean).map((item) => String(item));
}

function augmentMatchesVersion(augment, version) {
  if (!version || version === "全部") return true;
  return getAugmentChangeVersions(augment).includes(String(version));
}

function getVersionChangeEntries(version = "") {
  const rows = [];
  safeArray(state.data?.augments).forEach((augment) => {
    safeArray(augment.changes).forEach((item) => {
      if (!version || item?.version === version) rows.push({ type: "海克斯", kind: "改动", name: augment.name, icon: augment.icon, rarity: augment.rarity, ...item });
    });
    safeArray(augment.bugFixes).forEach((item) => {
      if (!version || item?.version === version) rows.push({ type: "海克斯", kind: "修复", name: augment.name, icon: augment.icon, rarity: augment.rarity, ...item });
    });
  });
  safeArray(state.data?.items).forEach((item) => {
    safeArray(item.changes).forEach((change) => {
      if (!version || change?.version === version) rows.push({ type: "装备", kind: "改动", name: item.name, icon: item.icon, ...change });
    });
    safeArray(item.bugFixes).forEach((change) => {
      if (!version || change?.version === version) rows.push({ type: "装备", kind: "修复", name: item.name, icon: item.icon, ...change });
    });
  });
  safeArray(state.data?.heroes).forEach((hero) => {
    safeArray(hero.changes).forEach((change) => {
      if (!version || change?.version === version) rows.push({ type: "英雄", kind: "改动", name: hero.name, icon: hero.avatar, ...change });
    });
    safeArray(hero.bugFixes).forEach((change) => {
      if (!version || change?.version === version) rows.push({ type: "英雄", kind: "修复", name: hero.name, icon: hero.avatar, ...change });
    });
  });
  return rows;
}

function latestDateValue(values) {
  return [...values]
    .filter(Boolean)
    .map((value) => ({ value, timestamp: dateValueToTimestamp(value), text: dateValueToText(value) }))
    .sort((a, b) => (a.timestamp - b.timestamp) || a.text.localeCompare(b.text))
    .map((item) => item.value)
    .at(-1) || "";
}

function formatDesc(text = "") {
  const source = String(text || "");
  const tokens = [];
  const tokenized = source.replace(
    /<\/?(speed|onhit|attackspeed|abilityhaste|adaptiveforce|healshield|lifesteal|magicdamage|physicaldamage|truedamage|armor|mr|health|mana|healing|passive|active|keywordMajor|keywordStealth|keywordMinor|scaleAD|scaleAP|scaleHealth|scaleMana|attention|li|mainText|stats|rules|flavortext|section|row|col|br)\s*>/gi,
    (tag) => `\u0000${tokens.push(tag) - 1}\u0000`,
  );
  return escapeHtml(tokenized)
    .replace(/\u0000(\d+)\u0000/g, (_match, index) => {
      const tag = String(tokens[Number(index)] || "").toLowerCase();
      if (tag === "<li>") return "<br/>• ";
      if (tag === "</li>") return "";
      if (tag === "<br>") return "<br/>";
      if (/^<\/?(maintext|stats|rules|flavortext|section|row|col)>$/.test(tag)) return "";
      if (tag.startsWith("</")) return "</span>";
      return '<span class="hl">';
    });
}

function getHero(name) {
  return state.data.heroes.find((hero) => hero.name === name);
}

function getHeroRec(name) {
  const base = state.data.heroRecommendByHero[name]?.data || null;
  const override = state.data.runtimeRecommendOverrides?.[name];
  if (!override) return base;
  return {
    ...(base || {}),
    ...(override || {}),
    recommendAugments: safeArray(override.recommendAugments).length ? override.recommendAugments : safeArray(base?.recommendAugments),
  };
}

function getRuntimeHeroRelations(name) {
  const override = state.data?.runtimeRecommendOverrides?.[name];
  if (!override) return null;
  return {
    specialAugments: safeArray(override.specialAugments),
    trapAugments: safeArray(override.trapAugments),
  };
}

function getHeroSkills(name) {
  return state.data.heroSkills.data?.[name] || null;
}

function getHeroRelations(name) {
  return getRuntimeHeroRelations(name) || state.data.heroAugmentRelations[name] || { specialAugments: [], trapAugments: [] };
}

function getAugment(name) {
  return state.data.augmentsIndex.data?.[name] || null;
}

function getItem(name) {
  return state.data.itemsIndex.data?.[name] || null;
}

function getItemCategories() {
  return safeArray(state.data?.itemCategories);
}

function getItemTypeLabels() {
  return state.data?.itemTypeLabels || {};
}

function getHeroAramBuff(name) {
  return state.data?.heroAramBuffs?.[name] || null;
}

function hashString(text = "") {
  let hash = 0;
  for (const char of String(text || "")) {
    hash = ((hash << 5) - hash) + char.charCodeAt(0);
    hash |= 0;
  }
  return Math.abs(hash);
}

function openHero(name, heroTab = "builds", options = {}) {
  if (!name) return;
  if (options.pushHistory !== false) pushRouteSnapshot();
  state.modalSkills = false;
  state.modalType = "";
  state.modalPayload = null;
  state.selectedHero = name;
  state.heroTab = heroTab;
  state.helperFilter = options.helperFilter || "all";
  state.assistantTab = "all";
  state.assistantSearch = "";
  state.heroRecommendSearch = "";
  state.heroRecommendRarity = "prismatic";
  state.assistantSlots = ["", "", "", ""];
  state.highlightBuildName = options.highlightBuildName || "";
  state.view = "hero";
  markResetScrollOnNextRender();
  render();
}

function openHeroBuild(heroName, buildName = "") {
  openHero(heroName, "builds", { highlightBuildName: buildName });
}

function cloneRoutePayload(value) {
  try { return value == null ? value : JSON.parse(JSON.stringify(value)); } catch (_) { return value; }
}

function getRouteSnapshot() {
  return {
    view: state.view,
    miniPage: state.miniPage,
    miniPayload: cloneRoutePayload(state.miniPayload),
    selectedHero: state.selectedHero,
    heroTab: state.heroTab,
    helperFilter: state.helperFilter,
    assistantTab: state.assistantTab,
    assistantBuildIndex: state.assistantBuildIndex,
    assistantSearch: state.assistantSearch,
    heroRecommendSearch: state.heroRecommendSearch,
    heroRecommendRarity: state.heroRecommendRarity,
    assistantSlots: safeArray(state.assistantSlots).slice(0, 4),
    highlightBuildName: state.highlightBuildName,
  };
}

function isSameRouteSnapshot(a, b) {
  if (!a || !b) return false;
  return a.view === b.view &&
    a.miniPage === b.miniPage &&
    a.selectedHero === b.selectedHero &&
    a.heroTab === b.heroTab &&
    JSON.stringify(a.miniPayload || null) === JSON.stringify(b.miniPayload || null);
}

function pushRouteSnapshot() {
  const snapshot = getRouteSnapshot();
  const stack = safeArray(state.navStack);
  const last = stack[stack.length - 1];
  if (!isSameRouteSnapshot(last, snapshot)) {
    stack.push(snapshot);
    state.navStack = stack.slice(-40);
  }
}

function applyRouteSnapshot(snapshot) {
  if (!snapshot) return false;
  state.view = snapshot.view || "home";
  state.miniPage = snapshot.miniPage || "";
  state.miniPayload = cloneRoutePayload(snapshot.miniPayload) || null;
  state.selectedHero = snapshot.selectedHero || "";
  state.heroTab = snapshot.heroTab || "builds";
  state.helperFilter = snapshot.helperFilter || "all";
  state.assistantTab = snapshot.assistantTab || "all";
  state.assistantBuildIndex = Number(snapshot.assistantBuildIndex || 0) || 0;
  state.assistantSearch = snapshot.assistantSearch || "";
  state.heroRecommendSearch = snapshot.heroRecommendSearch || "";
  state.heroRecommendRarity = snapshot.heroRecommendRarity || "prismatic";
  state.assistantSlots = safeArray(snapshot.assistantSlots).concat(["", "", "", ""]).slice(0, 4);
  state.highlightBuildName = snapshot.highlightBuildName || "";
  state.modalSkills = false;
  state.modalType = "";
  state.modalPayload = null;
  return true;
}

function getHksShadowHost() {
  const app = document.getElementById("app");
  const root = app?.getRootNode?.();
  return root?.host || null;
}

function setImportantStyle(node, name, value) {
  if (!node?.style?.setProperty) return;
  node.style.setProperty(name, value, "important");
}

function ensureModalInViewport() {
  const modal = document.getElementById("skill-modal");
  if (!modal) return;
  const panel = modal.querySelector(".modal-panel");
  if (!panel) return;
  const host = getHksShadowHost();

  if (host) {
    const rect = host.getBoundingClientRect();
    const visibleLeft = Math.max(rect.left, 0);
    const visibleRight = Math.min(rect.right, window.innerWidth || rect.right);
    const visibleTop = Math.max(rect.top, 0);
    const visibleBottom = Math.min(rect.bottom, window.innerHeight || rect.bottom);
    const viewportCenterX = visibleRight > visibleLeft ? (visibleLeft + visibleRight) / 2 : (window.innerWidth || rect.width) / 2;
    const viewportCenterY = visibleBottom > visibleTop ? (visibleTop + visibleBottom) / 2 : (window.innerHeight || rect.height) / 2;
    const leftInHost = Math.max(24, viewportCenterX - rect.left);
    const topInHost = Math.max(24, viewportCenterY - rect.top);
    const frame = document.getElementById("window-frame");
    const contentHeight = Math.max(frame?.scrollHeight || 0, host.scrollHeight || 0, topInHost + 420);

    setImportantStyle(modal, "position", "absolute");
    setImportantStyle(modal, "left", "0");
    setImportantStyle(modal, "top", "0");
    setImportantStyle(modal, "right", "auto");
    setImportantStyle(modal, "bottom", "auto");
    setImportantStyle(modal, "width", "100%");
    setImportantStyle(modal, "height", `${Math.ceil(contentHeight)}px`);
    setImportantStyle(modal, "z-index", "9999");
    setImportantStyle(panel, "position", "absolute");
    setImportantStyle(panel, "left", `${Math.round(leftInHost)}px`);
    setImportantStyle(panel, "top", `${Math.round(topInHost)}px`);
    setImportantStyle(panel, "transform", "translate(-50%, -50%)");
    return;
  }

  setImportantStyle(modal, "position", "fixed");
  setImportantStyle(modal, "inset", "0");
  setImportantStyle(modal, "z-index", "9999");
  setImportantStyle(panel, "position", "fixed");
  setImportantStyle(panel, "left", "50vw");
  setImportantStyle(panel, "top", "50vh");
  setImportantStyle(panel, "transform", "translate(-50%, -50%)");
}

function collectHksScrollContainers() {
  const nodes = new Set();
  const add = (node) => {
    if (node && node !== window && node.nodeType === 1) nodes.add(node);
  };
  const app = document.getElementById("app");
  const host = getHksShadowHost();
  add(app);
  add(document.querySelector(".app-shell"));
  add(document.getElementById("window-frame"));
  add(host);

  const shadowRoot = app?.getRootNode?.();
  shadowRoot?.querySelectorAll?.("*").forEach((node) => {
    if ((node.scrollTop || node.scrollLeft || node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)) add(node);
  });

  for (let node = host; node; node = node.parentElement) add(node);
  const realDoc = window.document;
  add(realDoc.scrollingElement);
  add(realDoc.documentElement);
  add(realDoc.body);
  realDoc.querySelectorAll?.("*").forEach((node) => {
    if (node.scrollTop || node.scrollLeft || node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) add(node);
  });
  return [...nodes];
}

function resetHksScrollPosition() {
  const reset = () => {
    try { window.__HKS_RESET_PARENT_SCROLL__?.(); } catch (_) {}
    try { window.dispatchEvent?.(new CustomEvent("hks:reset-scroll")); } catch (_) {}
    collectHksScrollContainers().forEach((node) => {
      try {
        if (typeof node.scrollTo === "function") node.scrollTo({ top: 0, left: 0, behavior: "auto" });
        node.scrollTop = 0;
        node.scrollLeft = 0;
      } catch (_) {}
    });
    try { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch (_) {}
  };
  reset();
  requestAnimationFrame(reset);
  requestAnimationFrame(() => requestAnimationFrame(reset));
  setTimeout(reset, 0);
  setTimeout(reset, 60);
}

function markResetScrollOnNextRender() {
  state.resetScrollOnRender = true;
}

function openModal(type, payload = null) {
  state.modalType = String(type || "").trim();
  state.modalPayload = payload;
  state.modalSkills = true;
  ensureModalInViewport();
  renderSkillModal();
}

function updateModal() {
  if (state.modalSkills) renderSkillModal();
}

function closeModal() {
  state.modalSkills = false;
  state.modalType = "";
  state.modalPayload = null;
  renderSkillModal();
}

function openAugmentDetail(name, extra = {}) {
  if (!name) return;
  openMiniPage("augmentDetail", { name, ...extra });
}

function openItemDetail(name) {
  if (!name) return;
  openMiniPage("itemDetail", { name });
}

function openComboDetail(name, extra = {}) {
  if (!name) return;
  openMiniPage("augmentComboDetail", { name, ...extra });
}

function openGuideModal() {
  openModal("guide", {});
}

function openFavoritesModal() {
  openModal("favorites", {});
}

function getHksMountRoot() {
  return (
    document.getElementById("window-frame")
    || document.getElementById("app")
    || document.body
    || null
  );
}

function showToast(message, tone = "info", duration = 1600) {
  const text = String(message || "").trim();
  if (!text) return;
  let toast = document.getElementById("hks-toast");
  if (!toast) {
    const root = getHksMountRoot();
    if (!root || typeof root.appendChild !== "function") return;
    toast = document.createElement("div");
    toast.id = "hks-toast";
    toast.className = "hks-toast hidden";
    root.appendChild(toast);
  }
  toast.textContent = text;
  toast.className = `hks-toast tone-${tone}`;
  requestAnimationFrame(() => toast.classList.add("show"));
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
    toast.classList.add("hidden");
  }, duration);
}

async function openExternalUrl(value) {
  const text = String(value || "").trim();
  if (!text) return false;
  let opened = false;
  try {
    if (/^https?:\/\//i.test(text)) {
      const popup = window.open(text, "_blank", "noopener,noreferrer");
      opened = !!popup;
      if (!opened) {
        const anchor = document.createElement("a");
        anchor.href = text;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.click();
        opened = true;
      }
    }
  } catch {}

  const copied = await copyText(text);
  if (opened && copied) {
    showToast("已尝试打开来源，链接已同步复制", "success");
    return true;
  }
  if (opened) {
    showToast("已尝试打开来源链接", "success");
    return true;
  }
  if (copied) {
    showToast("链接已复制，可手动打开", "info");
    return true;
  }
  showToast("打开失败", "error");
  return false;
}

function focusHeroAramPanel() {
  const target = document.querySelector(".aram-panel");
  if (!target) {
    showToast("暂无 ARAM 改动数据", "info");
    return;
  }
  target.scrollIntoView({ behavior: "smooth", block: "start" });
  showToast("已定位到 ARAM 改动", "success");
}

async function copyText(value) {
  const text = String(value || "").trim();
  if (!text) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  try {
    const root = getHksMountRoot();
    if (!root || typeof root.appendChild !== "function") return false;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    root.appendChild(textarea);
    textarea.select();
    if (typeof document.execCommand === "function") {
      document.execCommand("copy");
    }
    textarea.remove();
    return true;
  } catch {
    return false;
  }
}

function renderGuideContent() {
  return `
    <div class="build-card">
      <div class="build-name">海斗小助手桌面版说明</div>
      <div class="bullet-list" style="margin-top:14px">
        <div class="bullet-item">首页支持英雄 / 海克斯 / 装备 / 通用搭配搜索。</div>
        <div class="bullet-item">点击英雄可查看最新构筑、推荐海克斯、常规玩法、对局助手。</div>
        <div class="bullet-item">对局助手支持 4 个槽位筛选、仅官方 / 含投稿切换，以及命中构筑匹配。</div>
        <div class="bullet-item">来源链接支持直接打开，失败时会自动复制到剪贴板。</div>
        <div class="bullet-item">收藏的英雄和海克斯会保存在本地，下次打开仍会保留。</div>
        <div class="bullet-item">首页右上角可直接保存数据，不再需要每次重新解包。</div>
      </div>
    </div>
  `;
}

function renderFavoritesContent() {
  const heroes = getFavoriteList("hero");
  const augments = getFavoriteList("augment");
  return `
    <div class="build-card">
      <div class="card-title-row">
        <div class="build-name">我的收藏</div>
        <div class="badge-group">
          <span class="badge blue">英雄 ${heroes.length}</span>
          <span class="badge purple">海克斯 ${augments.length}</span>
        </div>
      </div>
      <div class="items-block" style="margin-top:14px">
        <div class="label">收藏英雄</div>
        <div class="badge-group">
          ${heroes.length
            ? heroes.map((name) => `<span class="hero-tag" data-open-hero="${escapeHtml(name)}">${escapeHtml(name)}</span>`).join("")
            : '<span class="desc">暂无收藏英雄</span>'}
        </div>
      </div>
      <div class="items-block" style="margin-top:14px">
        <div class="label">收藏海克斯</div>
        <div class="badge-group">
          ${augments.length
            ? augments.map((name) => `<span class="hero-tag" data-open-augment="${escapeHtml(name)}">${escapeHtml(name)}</span>`).join("")
            : '<span class="desc">暂无收藏海克斯</span>'}
        </div>
      </div>
    </div>
  `;
}

function shuffleDiscoverCards() {
  state.discoverShuffleSeed += 1;
  render();
}

function getShuffledDiscoverCards(cards) {
  const list = [...safeArray(cards)];
  const seed = Number(state.discoverShuffleSeed || 0);
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swapIndex = hashString(`${seed}:${index}:${list[index]?.heroName || list[index]?.augmentName || ""}`) % (index + 1);
    [list[index], list[swapIndex]] = [list[swapIndex], list[index]];
  }
  return list;
}

function normalizeDiscoverFeedTab(tab) {
  const key = String(tab || "").trim();
  return DISCOVER_FEED_TABS.some(([value]) => value === key) ? key : "discover";
}

function normalizeDiscoverBuildLevel(level) {
  const key = String(level || "").trim().toUpperCase();
  return DISCOVER_BUILD_LEVEL_FILTERS.some(([value]) => value === key) ? key : "all";
}

function normalizeDiscoverRarity(rarity) {
  const key = String(rarity || "").trim().toLowerCase();
  return DISCOVER_RARITY_FILTERS.some(([value]) => value === key) ? key : "all";
}

function seededShuffle(list, keyBuilder = null) {
  const rows = [...safeArray(list)];
  const seed = Number(state.discoverShuffleSeed || 0);
  for (let index = rows.length - 1; index > 0; index -= 1) {
    const key = keyBuilder ? keyBuilder(rows[index], index) : `${rows[index]?.heroName || rows[index]?.augmentName || rows[index]?.name || index}`;
    const swapIndex = hashString(`${seed}:${index}:${key}`) % (index + 1);
    [rows[index], rows[swapIndex]] = [rows[swapIndex], rows[index]];
  }
  return rows;
}

function getDiscoverVersionCount() {
  return safeArray(state.data?.versions).length;
}

function getDiscoverFeedBatchSize(tab) {
  return DISCOVER_BATCH_SIZE[tab] || 6;
}

function getDiscoverFeedPayload() {
  return state.miniPayload || {};
}

function buildDiscoverHeroLinkRows(kind = "all") {
  const rows = [];
  safeArray(state.data?.heroes).forEach((hero, heroIndex) => {
    const relation = getHeroRelations(hero.name);
    if (kind === "all" || kind === "special") {
      safeArray(relation.specialAugments).forEach((entry, index) => {
        const augment = getAugment(entry.name) || {};
        rows.push({
          cardType: "heroLink",
          kind: "special",
          heroName: hero.name,
          heroAvatar: hero.avatar || "",
          heroLevel: hero.topLevel || hero.tier || "A",
          augmentName: entry.name || "",
          augmentIcon: augment.icon || augmentIcon(entry.name),
          rarity: String(augment.rarity || "").toLowerCase() || "gold",
          reason: entry.reason || augment.description || "",
          typeLabel: "特殊",
          cornerText: "特殊海克斯",
          sourceIndex: heroIndex * 1000 + index,
        });
      });
    }
    if (kind === "all" || kind === "trap") {
      safeArray(relation.trapAugments).forEach((entry, index) => {
        const augment = getAugment(entry.name) || {};
        rows.push({
          cardType: "heroLink",
          kind: "trap",
          heroName: hero.name,
          heroAvatar: hero.avatar || "",
          heroLevel: hero.topLevel || hero.tier || "A",
          augmentName: entry.name || "",
          augmentIcon: augment.icon || augmentIcon(entry.name),
          rarity: String(augment.rarity || "").toLowerCase() || "gold",
          reason: entry.reason || "该海克斯与当前英雄契合度较低",
          typeLabel: "陷阱",
          cornerText: "避坑提醒",
          sourceIndex: heroIndex * 1000 + 500 + index,
        });
      });
    }
  });
  return rows;
}

function buildDiscoverAugmentLinkRows() {
  const map = new Map();
  safeArray(state.data?.combos?.data).forEach((combo, comboIndex) => {
    const comboDate = combo.last_update || combo.updateTime || "";
    const comboDescription = combo.description || combo.desc || "";
    const groups = [combo, ...safeArray(combo.combinations)];
    groups.forEach((group, groupIndex) => {
      const augments = safeArray(group?.augments)
        .map((item) => typeof item === "string" ? { name: item, core: false, reason: "" } : item)
        .filter((item) => item?.name);
      if (!augments.length) return;
      let coreList = augments.filter((item) => item.core);
      let otherList = augments.filter((item) => !item.core);
      if (!coreList.length) {
        coreList = augments.slice(0, 1);
        otherList = augments.slice(1);
      }
      if (!otherList.length) {
        otherList = augments.filter((item) => item.name !== coreList[0]?.name);
      }
      coreList.forEach((left, leftIndex) => {
        const leftAugment = getAugment(left.name) || {};
        otherList.forEach((right, rightIndex) => {
          if (!right?.name || right.name === left.name) return;
          const rightAugment = getAugment(right.name) || {};
          const key = `${left.name}::${right.name}`;
          const row = {
            cardType: "augmentLink",
            kind: "link",
            leftName: left.name,
            leftIcon: leftAugment.icon || augmentIcon(left.name),
            leftRarity: String(leftAugment.rarity || "").toLowerCase() || "gold",
            rightName: right.name,
            rightIcon: rightAugment.icon || augmentIcon(right.name),
            rightRarity: String(rightAugment.rarity || "").toLowerCase() || "gold",
            reason: right.reason || left.reason || group?.description || comboDescription || "两个海克斯存在联动效果",
            cornerText: "海克斯联动",
            typeLabel: "联动",
            comboName: combo.name || combo.title || "",
            lastUpdate: comboDate,
            sourceIndex: comboIndex * 1000 + groupIndex * 100 + leftIndex * 10 + rightIndex,
          };
          const current = map.get(key);
          if (!current) {
            map.set(key, row);
            return;
          }
          const currentScore = (current.reason ? 10 : 0) + (current.lastUpdate ? 5 : 0);
          const nextScore = (row.reason ? 10 : 0) + (row.lastUpdate ? 5 : 0);
          if (nextScore > currentScore) map.set(key, row);
        });
      });
    });
  });
  return [...map.values()].sort((a, b) =>
    String(b.lastUpdate || "").localeCompare(String(a.lastUpdate || "")) ||
    a.sourceIndex - b.sourceIndex
  );
}

function buildDiscoverBuildRows() {
  const rows = [];
  safeArray(state.data?.heroes).forEach((hero, heroIndex) => {
    safeArray(state.data?.latestBuildsByHero?.[hero.name]).forEach((build, index) => {
      if (isBuildHidden(build)) return;
      const augments = splitBuildAugments(build);
      const items = safeArray(build.items)
        .map((item) => typeof item === "string" ? { name: item } : item)
        .filter((item) => item?.name)
        .slice(0, 6);
      rows.push({
        cardType: "build",
        heroName: hero.name,
        heroAvatar: hero.avatar || "",
        heroLevel: normalizeLevel(build.level) || hero.topLevel || hero.tier || "A",
        buildName: build.name || `${hero.name}构建方案`,
        description: build.description || build.tips || "",
        lastUpdate: build.lastUpdate || build.updateTime || "",
        isOfficial: !!build.isOfficial,
        augments: [...safeArray(augments.core), ...safeArray(augments.backup)].slice(0, 4),
        items,
        sourceIndex: heroIndex * 1000 + index,
      });
    });
  });
  return rows.sort((a, b) => {
    const levelDiff = (BUILD_LEVEL_WEIGHT[String(b.heroLevel || "").toUpperCase()] || 0) - (BUILD_LEVEL_WEIGHT[String(a.heroLevel || "").toUpperCase()] || 0);
    if (levelDiff !== 0) return levelDiff;
    const dateDiff = String(b.lastUpdate || "").localeCompare(String(a.lastUpdate || ""));
    if (dateDiff !== 0) return dateDiff;
    if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
    return a.sourceIndex - b.sourceIndex;
  });
}

function buildDiscoverComboRows() {
  return safeArray(state.data?.combos?.data).map((combo, index) => {
    const heroNames = [...new Set(
      safeArray(combo.combinations).flatMap((entry) => safeArray(entry.heros)).filter(Boolean),
    )];
    const augments = safeArray(combo.augments)
      .map((item) => typeof item === "string" ? { name: item } : item)
      .filter((item) => item?.name)
      .slice(0, 4);
    return {
      cardType: "combo",
      name: combo.name || combo.title || `通用搭配 ${index + 1}`,
      description: combo.description || combo.desc || "",
      lastUpdate: combo.last_update || combo.updateTime || "",
      heroNames: heroNames.slice(0, 8),
      heroCount: heroNames.length,
      augments,
      rarity: String(getAugment(augments[0]?.name)?.rarity || "").toLowerCase() || "gold",
      sourceIndex: index,
    };
  }).sort((a, b) => String(b.lastUpdate || "").localeCompare(String(a.lastUpdate || "")) || a.sourceIndex - b.sourceIndex);
}

function buildMixedDiscoverFeedRows() {
  const links = seededShuffle(buildDiscoverHeroLinkRows("all"), (item) => `${item.heroName}|${item.augmentName}|${item.kind}|${item.sourceIndex}`);
  const builds = seededShuffle(buildDiscoverBuildRows(), (item) => `${item.heroName}|${item.buildName}|${item.sourceIndex}`);
  const combos = seededShuffle(buildDiscoverComboRows(), (item) => `${item.name}|${item.sourceIndex}`);
  const rows = [];
  let linkIndex = 0;
  let buildIndex = 0;
  let comboIndex = 0;
  let cycle = 0;
  while (rows.length < 42 && (linkIndex < links.length || buildIndex < builds.length || comboIndex < combos.length)) {
    for (let step = 0; step < 3 && linkIndex < links.length && rows.length < 42; step += 1) {
      rows.push(links[linkIndex]);
      linkIndex += 1;
    }
    if (buildIndex < builds.length && rows.length < 42) {
      rows.push(builds[buildIndex]);
      buildIndex += 1;
    }
    if (cycle % 2 === 0 && comboIndex < combos.length && rows.length < 42) {
      rows.push(combos[comboIndex]);
      comboIndex += 1;
    }
    cycle += 1;
  }
  return rows;
}

function renderDiscoverFeedFilterBar(activeTab) {
  const payload = getDiscoverFeedPayload();
  if (activeTab === "builds") {
    const level = normalizeDiscoverBuildLevel(payload.buildLevel || "all");
    return `
      <div class="wx-discover-filter-row">
        ${DISCOVER_BUILD_LEVEL_FILTERS.map(([key, label]) => `
          <button
            type="button"
            class="wx-discover-filter-chip ${level === key ? "active" : ""}"
            data-open-feed-level="${key}"
            data-feed-tab="builds"
          >${label}</button>
        `).join("")}
      </div>
    `;
  }
  if (["links", "special", "trap"].includes(activeTab)) {
    const rarity = normalizeDiscoverRarity(payload.rarity || "all");
    return `
      <div class="wx-discover-filter-row">
        ${DISCOVER_RARITY_FILTERS.map(([key, label]) => `
          <button
            type="button"
            class="wx-discover-filter-chip ${rarity === key ? "active" : ""}"
            data-open-feed-rarity="${key}"
            data-feed-tab="${activeTab}"
          >${label}</button>
        `).join("")}
      </div>
    `;
  }
  return "";
}

function renderDiscoverFeedHeader(activeTab) {
  const stats = state.data?.stats || {};
  const versionCount = getDiscoverVersionCount();
  return `
    <section class="wx-discover-head">
      <div class="wx-discover-brand">
        <h1>发现</h1>
        <p>DISCOVER TRENDS</p>
      </div>
      <div class="wx-discover-stats">
        <span><b>${stats.buildCount || 0}</b>构建方案</span>
        <span><b>${stats.comboCount || 0}</b>通用搭配</span>
        <span><b>${stats.specialCount || 0}</b>特殊</span>
        <span><b>${stats.trapCount || 0}</b>陷阱</span>
        <span><b>${versionCount || 0}</b>版本</span>
      </div>
      <div class="wx-discover-tabs">
        ${DISCOVER_FEED_TABS.map(([key, label]) => `
          <button type="button" class="wx-discover-tab ${activeTab === key ? "active" : ""}" data-open-feed-tab="${key}">${label}</button>
        `).join("")}
      </div>
      ${renderDiscoverFeedFilterBar(activeTab)}
    </section>
  `;
}

function renderDiscoverFeedHeroLinkCard(card) {
  return `
    <article class="wx-discover-card wx-discover-link-card ${card.kind}">
      <span class="wx-discover-corner ${card.kind}">${escapeHtml(card.cornerText || "海克斯联动")}</span>
      <div class="wx-discover-link-top">
        <button class="wx-discover-hero-anchor" type="button" data-open-hero="${escapeHtml(card.heroName)}">
          <img src="${card.heroAvatar || ""}" alt="${escapeHtml(card.heroName)}" />
          <div>
            <b>${escapeHtml(card.heroName || "")}</b>
          </div>
        </button>
        <div class="wx-discover-link-line">
          <span class="wx-discover-link-badge ${card.kind}">${escapeHtml(card.typeLabel || "联动")}</span>
        </div>
        <button class="wx-discover-augment-anchor" type="button" data-open-augment="${escapeHtml(card.augmentName)}">
          <img src="${card.augmentIcon || ""}" alt="${escapeHtml(card.augmentName)}" />
          <span>${escapeHtml(card.augmentName || "")}</span>
        </button>
      </div>
      <div class="wx-discover-link-reason">
        <span>&#128161;</span>
        <p>${escapeHtml(card.reason || "暂无联动说明")}</p>
      </div>
    </article>
  `;
}

function renderDiscoverFeedAugmentLinkCard(card) {
  return `
    <article class="wx-discover-card wx-discover-link-card augment-link">
      <span class="wx-discover-corner combo">${escapeHtml(card.cornerText || "海克斯联动")}</span>
      <div class="wx-discover-link-top">
        <button class="wx-discover-hero-anchor augment" type="button" data-open-augment="${escapeHtml(card.leftName)}">
          <img src="${card.leftIcon || ""}" alt="${escapeHtml(card.leftName)}" />
          <div>
            <b>${escapeHtml(card.leftName || "")}</b>
          </div>
        </button>
        <div class="wx-discover-link-line">
          <span class="wx-discover-link-badge link">${escapeHtml(card.typeLabel || "联动")}</span>
        </div>
        <button class="wx-discover-augment-anchor" type="button" data-open-augment="${escapeHtml(card.rightName)}">
          <img src="${card.rightIcon || ""}" alt="${escapeHtml(card.rightName)}" />
          <span>${escapeHtml(card.rightName || "")}</span>
        </button>
      </div>
      <div class="wx-discover-link-reason purple">
        <span>🔹</span>
        <p>${escapeHtml(card.reason || "暂无联动说明")}</p>
      </div>
    </article>
  `;
}

function renderDiscoverFeedBuildCard(card) {
  return `
    <article class="wx-discover-card wx-discover-build-card" data-open-hero-build="${escapeHtml(card.heroName)}" data-build-name="${escapeHtml(card.buildName)}">
      <span class="wx-discover-corner build">${card.isOfficial ? "官方构建" : "构建方案"}</span>
      <div class="wx-discover-build-head">
        <img src="${card.heroAvatar || ""}" alt="${escapeHtml(card.heroName)}" />
        <div class="wx-discover-build-main">
          <div class="wx-discover-build-meta">
            <span class="level-tag ${String(card.heroLevel || "A").toLowerCase()}">${escapeHtml(card.heroLevel || "A")}</span>
            <b>${escapeHtml(card.heroName || "")}</b>
          </div>
          <h3>${escapeHtml(card.buildName || "构建方案")}</h3>
          <p>${escapeHtml(card.description || (card.lastUpdate ? `最近更新 ${card.lastUpdate}` : "点击查看英雄方案详情"))}</p>
        </div>
      </div>
      <div class="wx-discover-icon-row">
        ${safeArray(card.augments).map((augment) => `
          <button class="wx-discover-icon-chip augment" type="button" data-open-augment="${escapeHtml(augment.name)}">
            <img src="${augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
          </button>
        `).join("")}
      </div>
      <div class="wx-discover-icon-row items">
        ${safeArray(card.items).map((item) => `
          <button class="wx-discover-icon-chip item" type="button" data-open-item="${escapeHtml(item.name)}">
            <img src="${itemIcon(item.name)}" alt="${escapeHtml(item.name)}" />
          </button>
        `).join("")}
      </div>
    </article>
  `;
}

function renderDiscoverFeedComboCard(card) {
  return `
    <article class="wx-discover-card wx-discover-combo-card" data-open-mini="augmentComboDetail" data-name="${escapeHtml(card.name)}">
      <span class="wx-discover-corner combo">通用搭配</span>
      <div class="wx-discover-combo-head">
        <div>
          <h3>${escapeHtml(card.name || "通用搭配")}</h3>
          <p>${escapeHtml(card.description || "点击查看完整搭配详情")}</p>
        </div>
        <em>${card.heroCount || 0} 英雄</em>
      </div>
      <div class="wx-discover-icon-row">
        ${safeArray(card.augments).map((augment) => `
          <button class="wx-discover-icon-chip augment" type="button" data-open-augment="${escapeHtml(augment.name)}">
            <img src="${augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
          </button>
        `).join("")}
      </div>
      <div class="wx-discover-chip-row">
        ${safeArray(card.heroNames).slice(0, 6).map((heroName) => `<button type="button" class="wx-discover-hero-chip" data-open-hero="${escapeHtml(heroName)}">${escapeHtml(heroName)}</button>`).join("")}
      </div>
    </article>
  `;
}

function filterDiscoverFeedRows(tab, rows) {
  const payload = getDiscoverFeedPayload();
  if (tab === "builds") {
    const level = normalizeDiscoverBuildLevel(payload.buildLevel || "all");
    if (level !== "all") {
      return rows.filter((row) => String(row.heroLevel || "").toUpperCase() === level);
    }
  }
  if (["links", "special", "trap"].includes(tab)) {
    const rarity = normalizeDiscoverRarity(payload.rarity || "all");
    if (rarity !== "all") {
      return rows.filter((row) => String(row.rarity || row.leftRarity || "").toLowerCase() === rarity);
    }
  }
  return rows;
}

function getDiscoverFeedRows(tab) {
  if (tab === "discover") return buildMixedDiscoverFeedRows();
  if (tab === "builds") return buildDiscoverBuildRows();
  if (tab === "combos") return buildDiscoverComboRows();
  if (tab === "links") return buildDiscoverAugmentLinkRows();
  if (tab === "special") return buildDiscoverHeroLinkRows("special");
  if (tab === "trap") return buildDiscoverHeroLinkRows("trap");
  return [];
}

function renderDiscoverFeedFloatingButton(tab, hasRows) {
  if (!hasRows) return "";
  return `
    <div class="wx-discover-floating-refresh">
      <button class="mini-primary wx-discover-refresh" type="button" data-mini-action="shuffle-discover">换一批</button>
    </div>
  `;
}

function renderDiscoverFeedList(activeTab) {
  const tab = normalizeDiscoverFeedTab(activeTab);
  const rows = filterDiscoverFeedRows(tab, getDiscoverFeedRows(tab));
  const visibleRows = seededShuffle(rows, (item) =>
    `${tab}:${item.leftName || item.heroName || item.name || item.augmentName || ""}:${item.rightName || item.buildName || item.sourceIndex || 0}`
  ).slice(0, getDiscoverFeedBatchSize(tab));
  const content = visibleRows.map((card) => {
    if (card.cardType === "augmentLink") return renderDiscoverFeedAugmentLinkCard(card);
    if (card.cardType === "build") return renderDiscoverFeedBuildCard(card);
    if (card.cardType === "combo") return renderDiscoverFeedComboCard(card);
    return renderDiscoverFeedHeroLinkCard(card);
  }).join("");
  return `
    <section class="wx-discover-list-wrap">
      <div class="wx-discover-list">${content || '<div class="empty">暂无发现内容</div>'}</div>
      ${renderDiscoverFeedFloatingButton(tab, visibleRows.length > 0)}
    </section>
  `;
}

function bindInteractiveEntities(root) {
  if (!root) return;

  root.querySelectorAll("[data-open-mini]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMiniPage(node.dataset.openMini || "my", {
        name: node.dataset.name || "",
        title: node.dataset.title || "",
        version: node.dataset.version || "",
        tab: node.dataset.tab || "",
      });
    };
  });

  root.querySelectorAll("[data-open-feed-tab]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMiniPage("feed", {
        ...(state.miniPayload || {}),
        tab: node.dataset.openFeedTab || "discover",
      });
    };
  });

  root.querySelectorAll("[data-open-feed-level]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMiniPage("feed", {
        ...(state.miniPayload || {}),
        tab: node.dataset.feedTab || "builds",
        buildLevel: node.dataset.openFeedLevel || "all",
      });
    };
  });

  root.querySelectorAll("[data-open-feed-rarity]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMiniPage("feed", {
        ...(state.miniPayload || {}),
        tab: node.dataset.feedTab || "links",
        rarity: node.dataset.openFeedRarity || "all",
      });
    };
  });

  root.querySelectorAll("[data-page-back]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      navigateBack();
    };
  });

  root.querySelectorAll("[data-open-hero]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openHero(node.dataset.openHero || "");
    };
  });

  root.querySelectorAll("[data-open-augment]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openAugmentDetail(node.dataset.openAugment || "");
    };
  });

  root.querySelectorAll("[data-open-augment-detail-tab]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMiniPage("augmentDetail", {
        ...(state.miniPayload || {}),
        name: node.dataset.augmentName || state.miniPayload?.name || "",
        tab: node.dataset.openAugmentDetailTab || "info",
      }, { replace: true, pushHistory: false });
    };
  });

  root.querySelectorAll("[data-open-item]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openItemDetail(node.dataset.openItem || "");
    };
  });

  root.querySelectorAll("[data-toggle-favorite-hero]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleFavorite("hero", node.dataset.toggleFavoriteHero || "");
    };
  });

  root.querySelectorAll("[data-toggle-favorite-augment]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleFavorite("augment", node.dataset.toggleFavoriteAugment || "");
    };
  });

  root.querySelectorAll("[data-copy-text]").forEach((node) => {
    node.onclick = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const ok = await copyText(node.dataset.copyText || "");
      if (ok) {
        node.classList.add("is-copied");
        showToast("已复制到剪贴板", "success");
        setTimeout(() => node.classList.remove("is-copied"), 900);
      }
    };
  });

  root.querySelectorAll("[data-open-article]").forEach((node) => {
    node.onclick = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      await openExternalUrl(node.dataset.openArticle || "");
    };
  });

  root.querySelectorAll("[data-open-combo]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openComboDetail(node.dataset.openCombo || "", {
        heroName: node.dataset.heroName || "",
      });
    };
  });

  root.querySelectorAll("[data-open-hero-build]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openHeroBuild(node.dataset.openHeroBuild || "", node.dataset.buildName || "");
    };
  });

  root.querySelectorAll("[data-open-hero-tab]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const tab = node.dataset.openHeroTab || "builds";
      const helperFilter = node.dataset.helperFilterValue || "all";
      openHero(state.selectedHero, tab, { helperFilter });
    };
  });

  root.querySelectorAll("[data-open-build-detail]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openModal("build", {
        heroName: node.dataset.heroName || state.selectedHero || "",
        buildName: node.dataset.buildName || "",
      });
    };
  });

  root.querySelectorAll("[data-open-build-config]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openModal("build-config", { heroName: node.dataset.heroName || state.selectedHero || "" });
    };
  });

  root.querySelectorAll("[data-toggle-build-compact]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleBuildCompactMode();
    };
  });

  root.querySelectorAll("[data-open-hero-aram]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      openModal("aram", { heroName: node.dataset.heroName || state.selectedHero || "" });
    };
  });

  root.querySelectorAll("[data-scroll-to-aram]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      focusHeroAramPanel();
    };
  });

  root.querySelectorAll("[data-assistant-tab]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.assistantTab = node.dataset.assistantTab || "all";
      render();
    };
  });

  root.querySelectorAll("[data-assistant-build-index]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.assistantBuildIndex = Number(node.dataset.assistantBuildIndex || 0) || 0;
      render();
    };
  });

  root.querySelectorAll("[data-assistant-remove]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const value = node.dataset.assistantRemove || "";
      const index = state.assistantSlots.indexOf(value);
      if (index > -1) {
        state.assistantSlots.splice(index, 1, "");
        render();
      }
    };
  });

  root.querySelectorAll("[data-assistant-select]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const name = node.dataset.assistantSelect || "";
      if (!name) return;
      const existIndex = state.assistantSlots.indexOf(name);
      if (existIndex > -1) {
        state.assistantSlots.splice(existIndex, 1, "");
        render();
        return;
      }
      const emptyIndex = state.assistantSlots.indexOf("");
      if (emptyIndex === -1) return;
      state.assistantSlots.splice(emptyIndex, 1, name);
      render();
    };
  });

  root.querySelectorAll("[data-toggle-assistant-guides]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.assistantUsePlayerGuides = !state.assistantUsePlayerGuides;
      persistAssistantPrefs();
      render();
    };
  });

  root.querySelectorAll("[data-clear-assistant]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.assistantSlots = ["", "", "", ""];
      render();
    };
  });

  root.querySelectorAll("[data-toggle-build-hidden]").forEach((node) => {
    node.onchange = (event) => {
      event.stopPropagation();
      const heroName = node.dataset.heroName || "";
      const buildName = node.dataset.buildName || "";
      const openid = node.dataset.buildOpenid || "";
      setBuildHidden({
        heroName,
        name: buildName,
        isUserCreate: !!openid,
        _openid: openid,
      }, !node.checked);
    };
    node.onclick = (event) => event.stopPropagation();
  });

  root.querySelectorAll("[data-clear-hidden-builds]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      clearHiddenBuilds(node.dataset.clearHiddenBuilds || "");
    };
  });


  root.querySelectorAll("[data-mini-action]").forEach((node) => {
    node.onclick = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = node.dataset.miniAction || "";
      if (action === "refresh-cloud") {
        await refreshCloudData();
      } else if (action === "reset-cache") {
        try { localStorage.removeItem(LOCAL_STATE_KEY); } catch {}
        state.assistantUsePlayerGuides = false;
        state.buildCompactMode = true;
        state.hiddenBuildsMap = {};
        state.syncDetail = {};
        state.syncStatus = "";
        showToast("本地缓存已清除", "success");
        render();
      } else if (action === "home") {
        navigateHome();
      } else if (action === "shuffle-discover" || action === "start-game" || action === "gold-draw") {
        state.discoverShuffleSeed += 1;
        render();
      } else if (action === "save-combo") {
        showToast("草稿已保存在本地展示", "success");
      } else if (action === "use-adfree") {
        showToast("免广告卡入口已保留，桌面版不播放广告", "info");
      } else if (action === "share") {
        const ok = await copyText("海斗小助手");
        showToast(ok ? "分享文案已复制" : "分享入口已触发", ok ? "success" : "info");
      }
    };
  });
}

function formatAramBuffEntries(heroName) {
  const raw = getHeroAramBuff(heroName);
  if (!raw) return [];
  return Object.entries(raw).flatMap(([label, value]) => {
    if (label === "专属改动") return [];
    if (typeof value !== "number") return [];
    if (label === "技能急速") {
      return [{
        label,
        value: `${value > 0 ? "+" : ""}${Math.round(value)}`,
        positive: value > 0,
      }];
    }
    const percent = Math.round((value - 1) * 100);
    return [{
      label,
      value: `${percent > 0 ? "+" : ""}${percent}%`,
      positive: label === "承受伤害" ? percent < 0 : percent > 0,
    }];
  });
}

function getHeroExclusiveChanges(heroName) {
  return safeArray(getHeroAramBuff(heroName)?.["专属改动"]);
}

function renderHeroAramPanel(hero) {
  const entries = formatAramBuffEntries(hero.name);
  const exclusiveChanges = getHeroExclusiveChanges(hero.name);
  const recentChanges = safeArray(hero.changes).slice(0, 2);
  if (!entries.length && !exclusiveChanges.length && !recentChanges.length) {
    return "";
  }

  return `
    <div class="build-card aram-panel">
      <div class="build-title-row">
        <div class="build-name">ARAM 改动</div>
        <div class="badge-group">
          ${entries.length ? `<span class="badge blue">${entries.length} 项数据</span>` : ""}
          ${exclusiveChanges.length ? `<span class="badge purple">${exclusiveChanges.length} 项专属</span>` : ""}
        </div>
      </div>
      ${entries.length ? `
        <div class="aram-buff-grid">
          ${entries.map((entry) => `
            <div class="aram-buff-chip ${entry.positive ? "positive" : "negative"}">
              <span>${entry.label}</span>
              <b>${entry.value}</b>
            </div>
          `).join("")}
        </div>
      ` : ""}
      ${exclusiveChanges.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">专属改动</div>
          <div class="bullet-list">
            ${exclusiveChanges.map((text) => `<div class="bullet-item">${escapeHtml(text)}</div>`).join("")}
          </div>
        </div>
      ` : ""}
      ${recentChanges.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">最近版本</div>
          ${recentChanges.map((change) => `
            <div class="tip-box">
              <div class="badge-group" style="margin-bottom:8px">
                <span class="badge yellow">${escapeHtml(change.version || "-")}</span>
              </div>
              ${formatDesc(change.changesHtml || change.description || "")}
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function getHeroUniversalCombinations(heroName, rec = null) {
  const fallbackItems = safeArray(rec?.highRate?.itemsList).slice(0, 3).map((name) => ({ name }));
  return safeArray(state.data?.combos?.data)
    .filter((combo) => safeArray(combo.combinations).some((entry) => safeArray(entry.heros).includes(heroName)))
    .map((combo) => {
      const related = safeArray(combo.combinations).find((entry) => safeArray(entry.heros).includes(heroName)) || {};
      let items = safeArray(related.items);
      if (!items.length) items = safeArray(combo.items);
      if (!items.length) items = fallbackItems;
      const augments = safeArray(combo.augments).map((item) =>
        typeof item === "string" ? { name: item, core: false } : { ...item, name: item?.name || "" },
      ).filter((item) => item.name);
      return {
        ...combo,
        heroName,
        desc: related.description || combo.description || "",
        level: normalizeLevel(related.level) || "",
        items,
        augments,
        coreAugmentsList: augments.filter((item) => item.core),
        otherAugmentsList: augments.filter((item) => !item.core),
        isUniversal: true,
        isOfficial: true,
        isUserCreate: false,
      };
    });
}

function getHeroAssistantAugmentPool(hero, rec) {
  const relation = getHeroRelations(hero.name);
  const trapSet = new Set(safeArray(relation.trapAugments).map((item) => item.name));
  const specialSet = new Set(safeArray(relation.specialAugments).map((item) => item.name));
  const builds = safeArray(state.data?.latestBuildsByHero?.[hero.name]).filter((build) =>
    state.assistantUsePlayerGuides ? true : build.source !== "user",
  );
  const universalCombinations = getHeroUniversalCombinations(hero.name, rec);
  const pool = new Map();

  const ensureEntry = (raw, extra = {}) => {
    const name = typeof raw === "string" ? raw : raw?.name;
    if (!name || trapSet.has(name)) return null;
    const augment = getAugment(name) || {};
    const current = pool.get(name) || {
      name,
      level: "",
      rarity: augment.rarity || "",
      winRate: augment.winRate || 0,
      _isCore: false,
      _buildName: "",
      _comboName: "",
      _setName: "",
      isSpecial: specialSet.has(name),
      isTrap: trapSet.has(name),
      isSkillEnhancement: !!augment.isSkillEnhancement,
      isDeleted: !!augment.isDeleted,
    };
    const next = {
      ...current,
      ...extra,
      name,
      rarity: extra.rarity || current.rarity || augment.rarity || "",
      winRate: Number(extra.winRate ?? current.winRate ?? augment.winRate ?? 0) || 0,
      isSpecial: current.isSpecial || specialSet.has(name),
      isTrap: current.isTrap || trapSet.has(name),
      isSkillEnhancement: current.isSkillEnhancement || !!augment.isSkillEnhancement,
      isDeleted: current.isDeleted || !!augment.isDeleted,
    };
    next._isCore = !!(current._isCore || extra._isCore);
    next._buildName = current._buildName || extra._buildName || "";
    next._comboName = current._comboName || extra._comboName || "";
    next._setName = current._setName || extra._setName || "";
    const currentWeight = BUILD_LEVEL_WEIGHT[String(current.level || "").toUpperCase()] || 0;
    const nextWeight = BUILD_LEVEL_WEIGHT[String(next.level || "").toUpperCase()] || 0;
    if (nextWeight < currentWeight) {
      next.level = current.level;
    }
    pool.set(name, next);
    return next;
  };

  // 小程序 rawAugmentPool 的基础是已经过 loadData 合并后的 recommendAugments。
  getHeroRecommendRows(hero, rec).forEach((entry) => {
    ensureEntry(entry, {
      level: entry.level || "",
      rarity: entry.rarity || "",
      winRate: getAugment(entry.name)?.winRate || 0,
      _isCore: !!entry.isBuildCore,
      _buildName: entry.isBuildCore ? entry._buildName || "" : "",
    });
  });

  // heroDetail.combinations 只把“核心海克斯”补入候选池；旧投稿没有 core:true 时按线上表现整条视作核心。
  builds.forEach((build) => {
    const augments = safeArray(build.augments);
    const hasExplicitCore = augments.some((item) => typeof item === "object" && !!item?.core);
    const legacyUserAllCore = !hasExplicitCore && (build.source === "user" || build.isUserCreate);
    augments.forEach((entry) => {
      const isCore = (typeof entry === "object" && !!entry?.core) || legacyUserAllCore;
      if (!isCore) return;
      const target = ensureEntry(entry, {
        level: build.level || "",
        _buildName: build.name,
        _isCore: true,
      });
      if (!target) return;
      target._isCore = true;
      target._buildName = target._buildName || build.name;
      pool.set(target.name, target);
    });
  });

  // 通用搭配 heroAugmentCombinations 会把整组海克斯加入池子，低等级项提升到 A。
  universalCombinations.forEach((combo) => {
    safeArray(combo.augments).forEach((entry) => {
      const name = typeof entry === "string" ? entry : entry?.name;
      const old = pool.get(name);
      const target = ensureEntry(entry, {
        level: (old && levelWeight(old.level) >= levelWeight("A")) ? old.level : "A",
        _comboName: combo.name,
      });
      if (!target) return;
      if (entry.core) {
        target._isCore = true;
        target._comboName = target._comboName || combo.name;
        pool.set(target.name, target);
      }
    });
  });

  return [...pool.values()];
}

function getFilteredAssistantAugmentPool(hero, rec) {
  let list = getHeroAssistantAugmentPool(hero, rec);
  const selected = safeArray(state.assistantSlots).filter(Boolean);

  list = list.filter((entry) => !selected.includes(entry.name));
  if (state.assistantTab === "prismatic") {
    list = list.filter((entry) => ["3", "prismatic", "棱彩"].includes(String(entry.rarity || "").toLowerCase()) || String(entry.rarity) === "3");
  } else if (state.assistantTab === "gold") {
    list = list.filter((entry) => ["2", "gold", "黄金"].includes(String(entry.rarity || "").toLowerCase()) || String(entry.rarity) === "2");
  } else if (state.assistantTab === "silver") {
    list = list.filter((entry) => ["1", "silver", "白银"].includes(String(entry.rarity || "").toLowerCase()) || String(entry.rarity) === "1");
  } else if (state.assistantTab === "core") {
    list = list.filter((entry) => entry._isCore);
  }

  if (state.assistantSearch) {
    const keyword = normalizeSearchKeyword(state.assistantSearch);
    list = list.filter((entry) => searchMatches([entry.name, entry._buildName, entry._comboName, entry.level], keyword));
  }

  const boostSet = new Set();
  const allSources = [
    ...safeArray(state.data?.latestBuildsByHero?.[hero.name]).filter((build) => state.assistantUsePlayerGuides ? true : build.source !== "user"),
    ...getHeroUniversalCombinations(hero.name, rec),
  ];
  allSources.forEach((entry) => {
    const augments = safeArray(entry.augments);
    const hasSelectedCore = augments.some((item) => {
      const name = typeof item === "string" ? item : item?.name;
      return name && selected.includes(name) && (typeof item === "string" ? false : !!item.core);
    });
    if (hasSelectedCore) {
      augments.forEach((item) => {
        const name = typeof item === "string" ? item : item?.name;
        if (name) boostSet.add(name);
      });
    }
  });

  const levelBonus = { SSS: 15, SS: 12, S: 10, A: 5, B: 2 };
  return list
    .map((entry) => ({
      ...entry,
      _sortScore:
        Number(entry.winRate || 0) +
        (levelBonus[String(entry.level || "").toUpperCase()] || 0) +
        (entry._isCore ? 10 : 0) +
        (entry._buildName || entry._comboName || entry._setName ? 5 : 0) +
        (boostSet.has(entry.name) ? 20 : 0),
    }))
    .sort((a, b) => {
      if (b._sortScore !== a._sortScore) return b._sortScore - a._sortScore;
      return Number(b.winRate || 0) - Number(a.winRate || 0);
    });
}

function getAssistantMatchedBuilds(hero, rec) {
  const selected = safeArray(state.assistantSlots).filter(Boolean);
  if (!selected.length) return [];

  const heroBuilds = safeArray(state.data?.latestBuildsByHero?.[hero.name])
    .filter((build) => state.assistantUsePlayerGuides ? true : build.source !== "user")
    .filter((build) => !isBuildHidden(build))
    .map((build) => ({ ...build, isUniversal: false, isUserCreate: build.source === "user" }));
  const universalCombinations = getHeroUniversalCombinations(hero.name, rec).map((build) => ({
    ...build,
    level: build.level || "A",
    isUniversal: true,
  }));
  const allBuilds = [...heroBuilds, ...universalCombinations];

  return allBuilds
    .flatMap((build) => {
      const augments = safeArray(build.augments);
      if (!augments.length) return [];

      const augmentNames = augments.map((item) => (typeof item === "string" ? item : item?.name)).filter(Boolean);
      const coreAugments = augments.filter((item) => typeof item === "object" && item?.core);
      const basis = coreAugments.length ? coreAugments : augments;
      const totalNeeded = basis.length;
      const matchCount = basis.filter((item) => {
        const name = typeof item === "string" ? item : item?.name;
        return name && selected.includes(name);
      }).length;
      const selectedHits = augmentNames.filter((name) => selected.includes(name));
      if (!selectedHits.length) return [];

      const coreAugmentsList = [];
      const otherAugmentsList = [];
      augments.forEach((item) => {
        const name = typeof item === "string" ? item : item?.name;
        if (!name) return;
        const augment = getAugment(name) || {};
        const normalized = {
          ...(typeof item === "object" ? item : {}),
          name,
          selected: selected.includes(name),
          isCore: typeof item === "object" && !!item?.core,
          isDeleted: !!augment.isDeleted,
        };
        if (normalized.isCore) coreAugmentsList.push(normalized);
        else otherAugmentsList.push(normalized);
      });

      const percentage = Math.min(totalNeeded > 4 ? 25 * matchCount : totalNeeded > 0 ? (matchCount / totalNeeded) * 100 : 0, 100);
      return [{
        heroName: build.heroName || hero.name,
        name: build.name,
        level: build.level || "A",
        desc: build.description || build.desc || "",
        tips: build.tips || "",
        origin: build.origin || "",
        items: safeArray(build.items).map((item) => typeof item === "string" ? { name: item } : item),
        totalNeeded,
        matchCount,
        percentage,
        coreAugmentsList,
        otherAugmentsList,
        weight: 10 * matchCount + (BUILD_LEVEL_WEIGHT[String(build.level || "").toUpperCase()] || 1),
        isOfficial: !!build.isOfficial,
        isUserCreate: !!build.isUserCreate,
        isUniversal: !!build.isUniversal,
      }];
    })
    .sort((a, b) => {
      const userA = a.isUserCreate ? 1 : 0;
      const userB = b.isUserCreate ? 1 : 0;
      if (userA !== userB) return userA - userB;
      const levelDiff = (BUILD_LEVEL_WEIGHT[String(b.level || "").toUpperCase()] || 0) - (BUILD_LEVEL_WEIGHT[String(a.level || "").toUpperCase()] || 0);
      if (levelDiff !== 0) return levelDiff;
      return b.weight - a.weight;
    });
}

function getAugmentRelatedHeroEffects(name) {
  const rows = [];
  safeArray(state.data?.heroes).forEach((hero) => {
    const relation = state.data?.heroAugmentRelations?.[hero.name];
    if (!relation) return;
    const special = safeArray(relation.specialAugments).find((entry) => entry.name === name);
    if (special) {
      rows.push({
        heroName: hero.name,
        heroAvatar: hero.avatar,
        reason: special.reason || "",
        type: "special",
      });
    }
    const trap = safeArray(relation.trapAugments).find((entry) => entry.name === name);
    if (trap) {
      rows.push({
        heroName: hero.name,
        heroAvatar: hero.avatar,
        reason: trap.reason || "",
        type: "trap",
      });
    }
  });
  return rows.sort((a, b) => {
    if (a.type !== b.type) return a.type === "trap" ? -1 : 1;
    return a.heroName.localeCompare(b.heroName, "zh-CN");
  });
}

function getAugmentCoreBuilds(name) {
  const rows = [];
  safeArray(state.data?.heroes).forEach((hero) => {
    safeArray(state.data?.latestBuildsByHero?.[hero.name]).forEach((build) => {
      const matched = safeArray(build.augments).find((entry) => entry.name === name && entry.core);
      if (!matched) return;
      rows.push({
        heroName: hero.name,
        heroAvatar: hero.avatar,
        buildName: build.name,
        level: build.level,
        desc: build.description || build.tips || "",
        isOfficial: !!build.isOfficial,
      });
    });
  });
  return rows.sort((a, b) => {
    const levelDiff = (BUILD_LEVEL_WEIGHT[String(b.level || "").toUpperCase()] || 0) - (BUILD_LEVEL_WEIGHT[String(a.level || "").toUpperCase()] || 0);
    if (levelDiff !== 0) return levelDiff;
    if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
    return a.heroName.localeCompare(b.heroName, "zh-CN");
  });
}

function getAugmentUniversalCombos(name) {
  return safeArray(state.data?.combos?.data)
    .filter((combo) => safeArray(combo.augments).some((entry) => (typeof entry === "string" ? entry : entry?.name) === name));
}

function getItemUsageEntries(name) {
  const rows = [];
  const seen = new Set();
  safeArray(state.data?.heroes).forEach((hero) => {
    safeArray(state.data?.latestBuildsByHero?.[hero.name]).forEach((build) => {
      const items = safeArray(build.items).map((entry) => typeof entry === "string" ? entry : entry?.name).filter(Boolean);
      if (!items.includes(name)) return;
      const key = `${hero.name}|${build.name}`;
      if (seen.has(key)) return;
      seen.add(key);
      rows.push({
        heroName: hero.name,
        heroAvatar: hero.avatar,
        buildName: build.name,
        level: build.level || "A",
        desc: build.description || build.tips || "",
        isOfficial: !!build.isOfficial,
      });
    });
  });
  return rows.sort((a, b) => {
    const levelDiff = (BUILD_LEVEL_WEIGHT[String(b.level || "").toUpperCase()] || 0) - (BUILD_LEVEL_WEIGHT[String(a.level || "").toUpperCase()] || 0);
    if (levelDiff !== 0) return levelDiff;
    if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
    return a.heroName.localeCompare(b.heroName, "zh-CN");
  });
}

function renderDetailHeroChips(heroes = []) {
  return safeArray(heroes).slice(0, 12).map((hero) => {
    const heroName = typeof hero === "string" ? hero : hero?.name;
    if (!heroName) return "";
    return `<span class="hero-tag" data-open-hero="${escapeHtml(heroName)}">${escapeHtml(heroName)}</span>`;
  }).join("");
}

function getCombo(name) {
  return safeArray(state.data?.combos?.data).find((combo) => combo.name === name) || null;
}

function renderComboDetailContent(name, extra = {}) {
  const combo = getCombo(name);
  if (!combo) {
    return `<div class="empty">未找到通用搭配：${escapeHtml(name)}</div>`;
  }

  const relatedHero = String(extra?.heroName || "").trim();
  const rows = safeArray(combo.combinations).slice(0, 10);
  return `
    <div class="build-card">
      <div class="card-title-row">
        <div>
          <div class="build-name">${combo.name}</div>
          <div class="badge-group" style="margin-top:8px">
            <span class="badge green">通用搭配</span>
            <span class="badge blue">${rows.length} 套玩法</span>
            ${relatedHero ? `<span class="badge purple">当前英雄 ${escapeHtml(relatedHero)}</span>` : ""}
          </div>
        </div>
      </div>
      <div class="desc" style="margin-top:12px">${formatDesc(combo.description || "暂无描述")}</div>
      <div class="items-block" style="margin-top:14px">
        <div class="label">核心海克斯</div>
        <div class="icon-strip">
          ${safeArray(combo.augments).map((entry) => iconWithLabel(entry.name || entry, augmentIcon(entry.name || entry), entry.core ? "核心" : "", "augment")).join("") || '<span class="desc">暂无</span>'}
        </div>
      </div>
      ${rows.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">适用玩法</div>
          <div class="detail-list">
            ${rows.map((row) => {
              const heroes = safeArray(row.heros);
              const rowClass = relatedHero && heroes.includes(relatedHero) ? " build-card-highlight" : "";
              return `
                <div class="detail-combo-card${rowClass}">
                  <div class="build-name">${row.name || combo.name}</div>
                  ${row.description ? `<div class="desc" style="margin-top:6px">${formatDesc(row.description)}</div>` : ""}
                  ${safeArray(row.items).length ? `
                    <div class="icon-strip" style="margin-top:10px">
                      ${safeArray(row.items).map((item) => iconWithLabel(item.name || item, itemIcon(item.name || item), item.core ? "核心" : "", "item")).join("")}
                    </div>
                  ` : ""}
                  ${heroes.length ? `
                    <div class="badge-group" style="margin-top:10px">
                      ${heroes.map((heroName) => `<span class="hero-tag" data-open-hero="${escapeHtml(heroName)}">${escapeHtml(heroName)}</span>`).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

function renderAugmentDetailContent(name, extra = {}) {
  const augment = getAugment(name);
  if (!augment) {
    return `<div class="empty">未找到海克斯数据：${escapeHtml(name)}</div>`;
  }

  const reason = String(extra?.reason || "").trim();
  const recommendHeroes = getAugmentCompatibleHeroes(name);
  const bugFixes = safeArray(augment.bugFixes);
  const relatedHeroEffects = getAugmentRelatedHeroEffects(name).slice(0, 10);
  const coreBuilds = getAugmentCoreBuilds(name).slice(0, 10);
  const universalCombos = getAugmentUniversalCombos(name).slice(0, 6);

  return `
    <div class="build-card">
      <div class="card-title-row">
        <div style="display:flex;align-items:center;gap:12px">
          <img src="${augment.icon || ""}" alt="${escapeHtml(augment.name)}" style="width:52px;height:52px;border-radius:14px;border:2px solid rgba(255,255,255,.08)" />
          <div>
            <div class="build-name">${augment.name}</div>
            <div class="badge-group">
              <span class="badge ${augment.rarity === "prismatic" ? "purple" : augment.rarity === "gold" ? "yellow" : "blue"}">${rarityZh(augment.rarity)}</span>
              <span class="badge blue">胜率 ${(augment.winRate || 0).toFixed(2)}%</span>
              <span class="badge blue">版本 ${safeArray(augment.version).join("/") || "-"}</span>
            </div>
          </div>
        </div>
        <button class="mini-action-btn ${isAugmentFavorite(name) ? "active" : ""}" data-toggle-favorite-augment="${escapeHtml(name)}">
          ${isAugmentFavorite(name) ? "已收藏" : "收藏"}
        </button>
      </div>
      <div class="desc" style="margin-top:12px">${formatDesc(augment.description || "暂无描述")}</div>
      ${reason ? `<div class="tip-box" style="margin-top:14px">${formatDesc(reason)}</div>` : ""}
      ${recommendHeroes.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">推荐英雄 / 适配英雄 (${recommendHeroes.length})</div>
          <div class="badge-group">${renderDetailHeroChips(recommendHeroes)}</div>
        </div>
      ` : ""}
      ${relatedHeroEffects.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">特殊 / 陷阱英雄</div>
          <div class="detail-list">
            ${relatedHeroEffects.map((item) => `
              <div class="detail-row-card" data-open-hero="${escapeHtml(item.heroName)}">
                <img src="${item.heroAvatar}" alt="${escapeHtml(item.heroName)}" />
                <div>
                  <div class="build-name">${item.heroName}</div>
                  <div class="desc">${item.type === "trap" ? "避坑提醒" : "特殊推荐"}</div>
                </div>
                <div class="badge ${item.type === "trap" ? "red" : "blue"}">${item.type === "trap" ? "陷阱" : "特殊"}</div>
              </div>
              ${item.reason ? `<div class="tip-box">${formatDesc(item.reason)}</div>` : ""}
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${coreBuilds.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">核心构筑</div>
          <div class="detail-list">
            ${coreBuilds.map((item) => `
              <div class="detail-row-card" data-open-hero-build="${escapeHtml(item.heroName)}" data-build-name="${escapeHtml(item.buildName)}">
                <img src="${item.heroAvatar}" alt="${escapeHtml(item.heroName)}" />
                <div>
                  <div class="build-name">${item.heroName} · ${item.buildName}</div>
                  <div class="desc">${item.desc || "点击查看该英雄详情"}</div>
                </div>
                <div class="badge ${item.isOfficial ? "blue" : "green"}">${item.level || "-"}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${universalCombos.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">通用搭配</div>
          <div class="detail-list">
            ${universalCombos.map((combo) => `
              <div class="detail-combo-card" data-open-combo="${escapeHtml(combo.name)}">
                <div class="build-name">${combo.name}</div>
                <div class="desc">${combo.description || ""}</div>
                <div class="icon-strip" style="margin-top:10px">
                  ${safeArray(combo.augments).map((entry) => iconWithLabel(entry.name || entry, augmentIcon(entry.name || entry), entry.core ? "核心" : "", "augment")).join("")}
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${bugFixes.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">改动 / 修复</div>
          ${bugFixes.slice(0, 3).map((item) => `
            <div class="tip-box">
              <div class="badge-group" style="margin-bottom:8px">
                <span class="badge yellow">${escapeHtml(item.version || "-")}</span>
              </div>
              ${formatDesc(item.changesHtml || "")}
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function renderItemDetailContent(name) {
  const item = getItem(name);
  if (!item) {
    return `<div class="empty">未找到装备数据：${escapeHtml(name)}</div>`;
  }

  const usages = getItemUsageEntries(name).slice(0, 10);
  const changes = safeArray(item.changes);
  const bugFixes = safeArray(item.bugFixes);

  return `
    <div class="build-card item-card-large">
      <div class="card-title-row">
        <div style="display:flex;align-items:center;gap:12px">
          <img src="${item.icon || ""}" alt="${escapeHtml(item.name)}" style="width:52px;height:52px;border-radius:14px;border:2px solid rgba(255,255,255,.08)" />
          <div>
            <h3>${item.name}</h3>
            <div class="badge-group">
              <span class="badge yellow">总价 ${item.total || "-"}</span>
              <span class="badge blue">售价 ${item.sell || "-"}</span>
              ${safeArray(item.alias).length ? `<span class="badge purple">${safeArray(item.alias).slice(0, 2).join(" / ")}</span>` : ""}
            </div>
          </div>
        </div>
      </div>
      <div class="desc" style="margin-top:12px">${formatDesc(item.description || "暂无描述")}</div>
      ${safeArray(item.types).length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">装备标签</div>
          <div class="badge-group">
            ${safeArray(item.types).slice(0, 8).map((type) => `<span class="badge blue">${type}</span>`).join("")}
          </div>
        </div>
      ` : ""}
      ${usages.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">常见出处</div>
          <div class="detail-list">
            ${usages.map((itemUsage) => `
              <div class="detail-row-card" data-open-hero-build="${escapeHtml(itemUsage.heroName)}" data-build-name="${escapeHtml(itemUsage.buildName)}">
                <img src="${itemUsage.heroAvatar}" alt="${escapeHtml(itemUsage.heroName)}" />
                <div>
                  <div class="build-name">${itemUsage.heroName} · ${itemUsage.buildName}</div>
                  <div class="desc">${itemUsage.desc || "点击查看该英雄详情"}</div>
                </div>
                <div class="badge ${itemUsage.isOfficial ? "blue" : "green"}">${itemUsage.level || "-"}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      ${changes.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">版本改动</div>
          ${changes.slice(0, 3).map((change) => `
            <div class="tip-box">
              <div class="badge-group" style="margin-bottom:8px">
                <span class="badge yellow">${escapeHtml(change.version || "-")}</span>
              </div>
              ${formatDesc(change.changesHtml || "")}
            </div>
          `).join("")}
        </div>
      ` : ""}
      ${bugFixes.length ? `
        <div class="items-block" style="margin-top:14px">
          <div class="label">修复记录</div>
          ${bugFixes.slice(0, 2).map((fix) => `
            <div class="tip-box">
              <div class="badge-group" style="margin-bottom:8px">
                <span class="badge yellow">${escapeHtml(fix.version || "-")}</span>
              </div>
              ${formatDesc(fix.changesHtml || "")}
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;
}


function itemIcon(name) {
  return getItem(name)?.icon || "";
}

function augmentIcon(name) {
  return getAugment(name)?.icon || "";
}

function cloneRelations(relations) {
  return Object.fromEntries(
    Object.entries(relations || {}).map(([heroName, value]) => [
      heroName,
      {
        specialAugments: safeArray(value?.specialAugments).map((item) => ({ ...item })),
        trapAugments: safeArray(value?.trapAugments).map((item) => ({ ...item })),
      },
    ]),
  );
}

function normalizeBuild(entry, heroName, source) {
  return {
    heroName,
    name: entry?.title || entry?.name || `${heroName}构筑`,
    description: entry?.desc || entry?.description || "",
    tips: entry?.tips || "",
    level: normalizeLevel(entry?.level) || "B",
    augments: safeArray(entry?.augments).map((item) =>
      typeof item === "string" ? { name: item, core: false, reason: "" } : { ...item },
    ),
    items: safeArray(entry?.items).map((item) =>
      typeof item === "string" ? { name: item, core: false, reason: "" } : { ...item },
    ),
    forge: safeArray(entry?.forge),
    lastUpdate: entry?.last_update || entry?.updateTime || "",
    source,
    isOfficial: source === "official",
    isUserCreate: source === "user",
    origin: entry?.origin || "",
    nickname: entry?.nickname || "",
    _openid: entry?._openid || "",
  };
}

function sortBuilds(builds) {
  return [...builds].sort((a, b) => {
    const officialA = a.source === "official" || a.isOfficial ? 0 : 1;
    const officialB = b.source === "official" || b.isOfficial ? 0 : 1;
    if (officialA !== officialB) return officialA - officialB;
    const levelDiff = levelWeight(b.level) - levelWeight(a.level);
    if (levelDiff !== 0) return levelDiff;
    const dateDiff = String(b.lastUpdate || "").localeCompare(String(a.lastUpdate || ""));
    if (dateDiff !== 0) return dateDiff;
    return String(a.name || "").localeCompare(String(b.name || ""), "zh-CN");
  });
}

function buildDiscoverCards(raw, heroes) {
  const cards = [];
  Object.entries(raw.heroAugmentRelations).forEach(([heroName, relation]) => {
    const hero = heroes.find((item) => item.name === heroName);
    if (!hero) return;
    safeArray(relation?.specialAugments).slice(0, 2).forEach((augment) => {
      const augData = getAugmentFromRaw(raw, augment.name);
      if (!augData) return;
      cards.push({
        type: "特殊推荐",
        heroName,
        heroAvatar: hero.avatar,
        augmentName: augment.name,
        augmentIcon: augData.icon,
        reason: augment.reason || augData.description || "",
      });
    });
    safeArray(relation?.trapAugments).slice(0, 1).forEach((augment) => {
      const augData = getAugmentFromRaw(raw, augment.name);
      if (!augData) return;
      cards.push({
        type: "避坑提醒",
        heroName,
        heroAvatar: hero.avatar,
        augmentName: augment.name,
        augmentIcon: augData.icon,
        reason: augment.reason || "该海克斯与当前英雄契合度较低",
      });
    });
  });
  return cards.slice(0, 16);
}

function getAugmentFromRaw(raw, name) {
  return raw.augmentsIndex.data?.[name] || null;
}

function normalizeData(raw) {
  const officialBuildsByHero = {};
  safeArray(raw.cloudAdminCombinationDoc?.list).forEach((heroDoc) => {
    const heroName = heroDoc?.title || heroDoc?.name;
    if (!heroName) return;
    officialBuildsByHero[heroName] = safeArray(heroDoc?.combinations).map((build) =>
      normalizeBuild(build, heroName, "official"),
    );
  });

  const approvedBuildsByHero = {};
  const mergedRelations = cloneRelations(raw.heroAugmentRelations);

  safeArray(raw.cloudApprovedUsercreateDoc?.list).forEach((entry) => {
    const heroName = entry?.heroName;
    if (!heroName) return;
    if (!mergedRelations[heroName]) {
      mergedRelations[heroName] = { specialAugments: [], trapAugments: [] };
    }

    if (entry?.type === "hexLink") {
      const mergeRelationList = (key) => {
        const list = mergedRelations[heroName][key] || [];
        safeArray(entry?.[key]).forEach((item) => {
          const name = item?.name || (typeof item === "string" ? item : "");
          // 对齐小程序联动页：投稿联动不在这里按名称去重；同名但来源/理由不同也会参与数量和展示。
          if (!name) return;
          list.push({
            ...(typeof item === "object" ? item : { name }),
            name,
            isUserCreate: true,
            _openid: entry?._openid || "",
            lastUpdate: entry?.last_update || entry?.updateTime || "",
          });
        });
        mergedRelations[heroName][key] = list;
      };
      mergeRelationList("specialAugments");
      mergeRelationList("trapAugments");
      return;
    }

    if (!approvedBuildsByHero[heroName]) approvedBuildsByHero[heroName] = [];
    approvedBuildsByHero[heroName].push(normalizeBuild(entry, heroName, "user"));
  });

  const winRateRanks = Object.entries(raw.heroesIndex.data || {})
    .sort((a, b) => (b[1]?.winRate || 0) - (a[1]?.winRate || 0))
    .reduce((acc, [name], index) => {
      acc[name] = index + 1;
      return acc;
    }, {});

  const heroEntries = Object.entries(raw.heroesIndex.data || {}).map(([name, value], sourceIndex) => {
    const officialBuilds = officialBuildsByHero[name] || [];
    const approvedBuilds = approvedBuildsByHero[name] || [];
    const allBuilds = sortBuilds([...officialBuilds, ...approvedBuilds]);
    const relation = mergedRelations[name] || { specialAugments: [], trapAugments: [] };
    // 首页“玩法排序”对齐小程序 getHeroList：
    // 小程序会把用户投稿构筑放在官方构筑前面一起扫描，然后取最高 level 作为英雄强度；
    // 详情页卡片展示仍然沿用 sortBuilds 的官方优先排序，避免影响英雄详情里的构筑排列。
    const topBuild = [...approvedBuilds, ...officialBuilds].reduce((best, build) => {
      if (!best) return build;
      return levelWeight(build?.level) > levelWeight(best?.level) ? build : best;
    }, null);
    const topLevel = topBuild?.level || null;
    const sortWeight = levelWeight(topLevel);

    return {
      name,
      ...value,
      officialBuilds,
      approvedBuilds,
      latestBuilds: allBuilds,
      comboCount: allBuilds.length,
      specialCount: safeArray(relation.specialAugments).length,
      trapCount: safeArray(relation.trapAugments).length,
      winRateRank: winRateRanks[name] || 0,
      topLevel,
      topLevelClass: topLevel ? `level-${topLevel.toLowerCase()}` : "",
      sortWeight,
      tier: topLevel || "B",
      isNew: allBuilds.some((build) => String(build.lastUpdate || "").startsWith("2026-07")),
      sourceIndex,
    };
  });

  const heroes = heroEntries
    .sort((a, b) => (b.sortWeight - a.sortWeight) || (a.sourceIndex - b.sourceIndex))
    .map((hero, index) => ({
      ...hero,
      rank: index + 1,
    }));

  const augments = Object.entries(raw.augmentsIndex.data || {})
    .map(([name, value], sourceIndex) => ({
      name,
      ...value,
      sourceIndex,
      recommendHeroes: safeArray(raw.augmentRecommendByAugment[name]?.recommendHeroes),
    }))
    .sort((a, b) => (b.winRate || 0) - (a.winRate || 0));

  const items = Object.entries(raw.itemsIndex.data || {})
    .map(([name, value]) => ({
      name,
      ...value,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));

  const stats = {
    buildCount: heroes.reduce((sum, hero) => sum + hero.comboCount, 0),
    comboCount: safeArray(raw.combos.data).length,
    specialCount: Object.values(mergedRelations).reduce((sum, item) => sum + safeArray(item.specialAugments).length, 0),
    trapCount: Object.values(mergedRelations).reduce((sum, item) => sum + safeArray(item.trapAugments).length, 0),
    heroCount: heroes.length,
    cloudUpdatedAt: latestDateValue([
      raw.cloudAdminCombinationDoc?.updateTime,
      raw.cloudApprovedUsercreateDoc?.updateTime,
    ]),
  };

  const versions = [
    ...new Set(
      augments.flatMap((augment) => getAugmentChangeVersions(augment)).filter(Boolean),
    ),
  ].sort(compareVersionDesc);

  const roleChips = [
    "全部",
    ...ROLE_ORDER.filter((role) =>
      heroes.some((hero) => safeArray(hero.position).includes(role)),
    ),
  ];

  return {
    ...raw,
    heroAugmentRelations: mergedRelations,
    heroes,
    augments,
    items,
    stats,
    versions,
    roleChips,
    latestBuildsByHero: Object.fromEntries(heroes.map((hero) => [hero.name, hero.latestBuilds])),
    discoverCards: buildDiscoverCards({ ...raw, heroAugmentRelations: mergedRelations }, heroes),
  };
}

async function loadJSON(path) {
  const url = path.includes("?")
    ? `${path}&_hks_ts=${Date.now()}`
    : `${path}?_hks_ts=${Date.now()}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`加载失败: ${path}`);
  return res.json();
}

async function loadOptionalJSON(path, fallback = null) {
  try {
    return await loadJSON(path);
  } catch (_error) {
    return fallback;
  }
}

async function loadData() {
  const [
    heroesIndex,
    augmentsIndex,
    itemsIndex,
    itemCategories,
    itemTypeLabels,
    combos,
    heroRelations,
    heroRecommendByHero,
    heroSkills,
    augmentRecommendByAugment,
    augmentDetailRecommendByAugment,
    cloudAdminCombinationDoc,
    cloudApprovedUsercreateDoc,
    heroAramBuffs,
    changelogApp,
    articleList,
    achievementTitles,
    reverseReport,
    runtimeRecommendOverrides,
   ] = await Promise.all([
    loadJSON("/hks/data/heroes_index.json"),
    loadJSON("/hks/data/augments_index.json"),
    loadJSON("/hks/data/items_index.json"),
    loadOptionalJSON("/hks/data/item_categories.json", []),
    loadOptionalJSON("/hks/data/item_type_labels.json", {}),
    loadJSON("/hks/data/augment_combinations.json"),
    loadJSON("/hks/data/hero_augment_relations.json"),
    loadJSON("/hks/data/hero_recommend_by_hero.json"),
    loadJSON("/hks/data/hero_skills.json"),
    loadJSON("/hks/data/augment_recommend_by_augment.json"),
    loadOptionalJSON("/hks/data/augment_detail_recommend_by_augment.json", {}),
    loadJSON("/hks/data/cloud_admin_combination_doc.json"),
    loadJSON("/hks/data/cloud_approved_usercreate_doc.json"),
    loadJSON("/hks/data/hero_aram_buffs.json"),
    loadOptionalJSON("/hks/data/changelog_app.json", { data: [] }),
    loadOptionalJSON("/hks/data/article_list.json", []),
    loadOptionalJSON("/hks/data/achievement_titles.json", {}),
    loadOptionalJSON("/hks/data/reverse_report.json", {}),
    loadOptionalJSON("/hks/data/runtime_overrides/index.json", {}),
  ]);

  const raw = {
    heroesIndex,
    augmentsIndex,
    itemsIndex,
    itemCategories,
    itemTypeLabels,
    combos,
    heroAugmentRelations: heroRelations,
    heroRecommendByHero,
    heroSkills,
    augmentRecommendByAugment,
    augmentDetailRecommendByAugment,
    cloudAdminCombinationDoc,
    cloudApprovedUsercreateDoc,
    heroAramBuffs,
    changelogApp,
    articleList,
    achievementTitles,
    reverseReport,
    runtimeRecommendOverrides,
  };

  state.data = normalizeData(raw);
  if (!state.selectedHero) {
    state.selectedHero = state.data.heroes[0]?.name || "";
  }
}

async function refreshCloudData() {
  if (state.syncing || window.__HKS_CLOUD_SYNCING__) return false;
  state.syncing = true;
  window.__HKS_CLOUD_SYNCING__ = true;
  window.__HKS_LAST_MOUNT_CLOUD_REFRESH_AT__ = Date.now();
  state.syncStatus = "正在保存数据...";
  render();

  try {
    const response = await fetch("/api/hks/save-cloud-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true }),
    });
    const payload = await response.json();
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.message || "保存失败");
    }
    await loadData();
    const remoteMessage = String(payload?.data?.message || payload?.message || "").trim();
    state.syncDetail = payload?.data && typeof payload.data === "object" ? {
      savedAt: String(payload.data.saved_at || ""),
      officialCount: Number(payload.data.official_count || 0),
      approvedCount: Number(payload.data.approved_count || 0),
      logs: String(payload.data.logs || ""),
      message: remoteMessage,
      ok: true,
    } : {};
    updateLocalState((snapshot) => { snapshot.syncDetail = state.syncDetail; });
    state.syncStatus = remoteMessage || `数据已保存：${formatDate(state.data?.stats?.cloudUpdatedAt)}`;
    return true;
  } catch (error) {
    state.syncDetail = {
      ...(state.syncDetail || {}),
      ok: false,
      error: String(error?.message || error || ""),
      savedAt: new Date().toLocaleString(),
    };
    updateLocalState((snapshot) => { snapshot.syncDetail = state.syncDetail; });
    state.syncStatus = `保存失败，已保留本地缓存：${error?.message || error}`;
    return false;
  } finally {
    state.syncing = false;
    window.__HKS_CLOUD_SYNCING__ = false;
    render();
  }
}

function navigateHome() {
  state.view = "home";
  state.miniPage = "";
  state.miniPayload = null;
  state.navStack = [];
  markResetScrollOnNextRender();
  render();
}

function navigateBack() {
  const stack = safeArray(state.navStack);
  const previous = stack.pop();
  state.navStack = stack;
  if (previous && applyRouteSnapshot(previous)) {
    render();
    return;
  }
  navigateHome();
}

function openMiniPage(page, payload = {}, options = {}) {
  if (options.pushHistory !== false) {
    if (options.replace) {
      // 替换当前 mini 页内容，例如海克斯详情页内切 tab，不进入返回栈。
    } else {
      pushRouteSnapshot();
    }
  }
  state.view = "mini";
  state.miniPage = page || "my";
  state.miniPayload = payload || {};
  markResetScrollOnNextRender();
  render();
}

function wireWindowControls() {
  // 嵌入到主程序后，不再需要单独窗口控制。
}

function renderEmbeddedHeader() {
  const stats = state.data?.stats || {};
  const isEmbedded = !!window.__HKS_EMBEDDED__;
  const title = state.view === "home"
    ? (state.mainTab === "discover" ? "发现" : "海斗小助手")
    : state.selectedHero;
  const subtitle = state.view === "home"
    ? (state.mainTab === "discover" ? "DISCOVER" : "ARAM COMPANION")
    : "英雄详情";

  return el(`
    <div class="embedded-toolbar">
      <div class="embedded-toolbar-left">
        ${state.view === "home"
          ? '<span class="embedded-back-btn is-placeholder"></span>'
          : '<button class="embedded-back-btn" id="embedded-back-btn">← 返回</button>'}
        <div class="embedded-toolbar-text">
          <div class="embedded-toolbar-title">${escapeHtml(title)}</div>
          <div class="embedded-toolbar-subtitle">${escapeHtml(subtitle)}</div>
        </div>
      </div>
      ${state.view === "home" && isEmbedded ? `
        <div class="embedded-toolbar-right">
          <div class="embedded-home-meta">
            <span class="embedded-home-pill">${stats.buildCount || 0} 构建</span>
            <span class="embedded-home-pill">${stats.comboCount || 0} 搭配</span>
            <span class="embedded-home-pill">${stats.heroCount || 0} 英雄</span>
            <span class="embedded-home-pill">云端 ${formatDate(stats.cloudUpdatedAt)}</span>
            ${state.syncDetail?.savedAt ? `<span class="embedded-home-pill">保存 ${escapeHtml(state.syncDetail.savedAt)}</span>` : ""}
          </div>
          <div class="embedded-home-actions">
            <button class="mini-action-btn" id="header-refresh-cloud-btn" ${state.syncing ? "disabled" : ""}>${state.syncing ? "保存中..." : "保存数据"}</button>
            <button class="mini-action-btn" type="button" data-open-home-modal="favorites">我的收藏</button>
            <button class="mini-action-btn" type="button" data-open-home-modal="guide">使用说明</button>
          </div>
        </div>
      ` : ""}
    </div>
  `);
}

function render() {
  if (!state.data) return;
  const app = document.getElementById("app");
  app.innerHTML = "";

  if (state.view !== "home" && !window.__HKS_EMBEDDED__) {
    app.appendChild(renderEmbeddedHeader());
  }

  if (state.view === "home") {
    app.appendChild(renderHomePage());
  } else if (state.view === "mini") {
    app.appendChild(renderMiniProgramPage());
  } else {
    app.appendChild(renderHeroDetailPage());
  }

  document.getElementById("embedded-back-btn")?.addEventListener("click", navigateBack);
  document.getElementById("header-refresh-cloud-btn")?.addEventListener("click", refreshCloudData);
  app.querySelectorAll("[data-open-home-modal]").forEach((node) => {
    node.addEventListener("click", () => {
      const type = node.getAttribute("data-open-home-modal");
      if (type === "favorites") openFavoritesModal();
      if (type === "guide") openGuideModal();
    });
  });
  renderSkillModal();
  if (state.resetScrollOnRender) {
    state.resetScrollOnRender = false;
    resetHksScrollPosition();
  }
}



function renderHomePage() {
  const stats = state.data?.stats || {};
  const page = el(`
    <div class="page hks-official-index-page official-wx-index">
      <div class="bg-glow glow-1"></div>
      <div class="bg-glow glow-2"></div>
      <section class="search-section">
        <div class="search-box-wrapper official-search-wrap">
          <div class="search-icon">🔍</div>
          <input class="search-input" id="search-input" placeholder="支持拼音搜索，试试 jiangsheng 或 js" value="${escapeHtml(state.search)}" />
          <div class="clear-icon" id="clear-search" style="${state.search ? "" : "display:none"}">×</div>
        </div>
      </section>
      <div class="tab-wrapper official-tab-wrapper">
        <div class="main-tabs tab-container">
          ${[
            ["heroes", "英雄"],
            ["augments", "海克斯"],
            ["combos", "通用搭配"],
            ["items", "装备"],
            ["discover", "随便看看 >>"],
          ].map(([key, label]) => `<div class="main-tab tab-item ${state.mainTab === key ? "active" : ""}" data-tab="${key}">${label}</div>`).join("")}
        </div>
      </div>
      <div class="content-sections" id="home-content"></div>
    </div>
  `);

  page.querySelectorAll(".main-tab").forEach((tab) => {
    tab.onclick = () => {
      if (tab.dataset.tab === "discover") {
        openMiniPage("feed", { tab: "discover" });
        return;
      }
      state.mainTab = tab.dataset.tab;
      markResetScrollOnNextRender();
      render();
    };
  });

  page.querySelector("#search-input").oninput = (event) => {
    state.search = event.target.value.trim();
    const clearIcon = page.querySelector("#clear-search");
    if (clearIcon) clearIcon.style.display = state.search ? "flex" : "none";
    if (state.search) {
      state.heroFilter = "全部";
      state.augmentRarity = "all";
      state.augmentVersion = "全部";
    }
    renderHomeContent(page.querySelector("#home-content"));
  };

  page.querySelector("#clear-search")?.addEventListener("click", () => {
    state.search = "";
    render();
  });
  page.querySelector("#notice-clear-cache")?.addEventListener("click", () => {
    state.search = "";
    state.heroFilter = "全部";
    state.augmentRarity = "all";
    state.augmentVersion = "全部";
    refreshCloudData();
  });
  page.querySelectorAll("[data-open-home-modal]").forEach((node) => {
    node.addEventListener("click", () => {
      const type = node.getAttribute("data-open-home-modal");
      if (type === "favorites") openFavoritesModal();
      if (type === "guide") openGuideModal();
    });
  });

  renderHomeContent(page.querySelector("#home-content"));
  bindInteractiveEntities(page);
  return page;
}

function renderHomeContent(target) {
  target.innerHTML = "";
  if (hasSearchKeyword()) {
    renderGlobalSearchContent(target);
    return;
  }
  if (state.mainTab === "heroes") target.appendChild(renderHeroHome());
  if (state.mainTab === "augments") target.appendChild(renderAugmentHome());
  if (state.mainTab === "combos") target.appendChild(renderComboHome());
  if (state.mainTab === "items") target.appendChild(renderItemHome());
  if (state.mainTab === "discover") target.appendChild(renderDiscoverHome());
  target.appendChild(renderFloatingButtons(false));
  bindInteractiveEntities(target);
}

function renderSearchEmpty() {
  return el(`
    <div class="section search-empty-section">
      <div class="empty">没有找到相关内容，换个名称、别名或首字母试试</div>
    </div>
  `);
}

function renderGlobalSearchContent(target) {
  const order = ["heroes", "augments", "combos", "items", "discover"];
  const active = order.includes(state.mainTab) ? state.mainTab : "heroes";
  const orderedTabs = [active, ...order.filter((tab) => tab !== active)];
  let renderedCount = 0;
  orderedTabs.forEach((tab) => {
    let section = null;
    if (tab === "heroes") section = renderHeroHome();
    if (tab === "augments") section = renderAugmentHome();
    if (tab === "combos") section = renderComboHome();
    if (tab === "items") section = renderItemHome();
    if (tab === "discover") section = renderDiscoverHome();
    if (section) {
      target.appendChild(section);
      renderedCount += 1;
    }
  });
  if (!renderedCount) target.appendChild(renderSearchEmpty());
  target.appendChild(renderFloatingButtons(false));
  bindInteractiveEntities(target);
}

function sortHeroesForHome(heroes, mode = "play") {
  const list = [...safeArray(heroes)];
  if (mode === "winrate") {
    return list.sort((a, b) => {
      const rankDiff = Number(a.winRateRank || 9999) - Number(b.winRateRank || 9999);
      if (rankDiff !== 0) return rankDiff;
      const winDiff = Number(b.winRate || 0) - Number(a.winRate || 0);
      if (winDiff !== 0) return winDiff;
      return a.name.localeCompare(b.name, "zh-CN");
    });
  }
  return list.sort((a, b) => {
    const levelDiff = Number(b.sortWeight || 0) - Number(a.sortWeight || 0);
    if (levelDiff !== 0) return levelDiff;
    const sourceDiff = Number(a.sourceIndex || 0) - Number(b.sourceIndex || 0);
    if (sourceDiff !== 0) return sourceDiff;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

function renderHeroHome() {
  const roles = state.data.roleChips;
  let list = [...state.data.heroes];
  const keyword = getSearchKeyword();
  if (!keyword && state.heroFilter !== "全部") {
    list = list.filter((hero) => safeArray(hero.position).includes(state.heroFilter));
  }
  if (keyword) {
    list = list.filter((hero) => searchMatches([
      hero.name,
      hero.alias,
    ], keyword));
    if (!list.length) return null;
  }

  const heroSortMode = state.heroSortMode === "winrate" ? "winrate" : "play";
  list = sortHeroesForHome(list, heroSortMode);
  const currentSortLabel = heroSortMode === "winrate" ? "胜率" : "玩法";
  const nextSortLabel = heroSortMode === "winrate" ? "玩法" : "胜率";
  const nextSortMode = heroSortMode === "winrate" ? "play" : "winrate";
  const visibleBuildCount = list.reduce((sum, hero) => sum + Number(hero.comboCount || 0), 0);

  const panel = el(`
    <section class="hero-list-section">
      <div class="section-header">
        <h3><span class="indicator"></span>英雄图鉴</h3>
        <span class="cloud-update-section" title="上次云端更新时间">上次云端更新时间：${formatDate(state.data.stats?.cloudUpdatedAt)}</span>
        <span class="hero-count"><span class="core-count-num build-num">${keyword ? visibleBuildCount : state.data.stats.buildCount}</span><span class="core-count-label">BUILDS</span><span class="slash">/</span><span class="core-count-num hero-num">${keyword ? list.length : state.data.stats.heroCount}</span><span class="core-count-label">HEROS</span></span>
      </div>
      <div class="section-sticky-header">
        <div class="sticky-filter-wrapper">
          <div class="filter-bar role-row">
            ${roles.map((role) => `<div class="filter-item filter-chip ${state.heroFilter === role ? "active" : ""}" data-role="${role}">${role}</div>`).join("")}
          </div>
          <button class="hero-sort-toggle" id="hero-sort-toggle" type="button" data-sort-mode="${nextSortMode}" title="切换为${nextSortLabel}排序">
            <span class="hero-sort-icon">⇅</span>
            <span class="hero-sort-label">${currentSortLabel}</span>
            <span class="hero-sort-next">${nextSortLabel}</span>
          </button>
        </div>
      </div>
      <div class="hero-grid">
        ${list.map((hero) => heroCard(hero)).join("")}
      </div>
    </section>
  `);

  panel.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.onclick = () => {
      state.heroFilter = chip.dataset.role;
      render();
    };
  });

  panel.querySelector("#hero-sort-toggle")?.addEventListener("click", (event) => {
    state.heroSortMode = event.currentTarget.dataset.sortMode === "winrate" ? "winrate" : "play";
    render();
  });

  panel.querySelectorAll(".hero-card").forEach((card) => {
    card.onclick = () => {
      openHero(card.dataset.hero || "", "builds");
    };
  });

  return panel;
}

function heroCard(hero) {
  const level = normalizeLevel(hero.tier) || "B";
  const rankChange = Number(hero.winRateRankChange);
  const trendHtml = Number.isFinite(rankChange) && rankChange !== 0
    ? rankChange > 0
      ? `<span class="rank-trend trend-up">↑${Math.abs(rankChange)}</span>`
      : `<span class="rank-trend trend-down">↓${Math.abs(rankChange)}</span>`
    : ``;
  const rank = hero.winRateRank || "-";
  const rankClass = Number(rank) <= 3 ? `rank-${rank}` : "rank-other";
  const rankHtml = `<span class="rank-num">${escapeHtml(rank)}</span>${trendHtml}`;
  return `
    <div class="hero-item-wrapper">
      <div class="rank-badge ${rankClass}">${rankHtml}</div>
      <div class="hero-card official-hero-card" data-hero="${escapeHtml(hero.name)}">
        <div class="card-inner">
          <div class="card-image-wrapper">
            ${isHeroFavorite(hero.name) ? `<span class="hero-favorite-tag">★</span>` : ""}
            <span class="level-tag level-${level.toLowerCase()}">${level}</span>
            <img class="hero-avatar" src="${hero.avatar}" alt="${escapeHtml(hero.name)}" />
          </div>
          <div class="hero-info">
            <span class="hero-name">${escapeHtml(hero.name)}</span>
            <span class="rarity-bar"></span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderAugmentHome() {
  let list = [...state.data.augments];
  const keyword = getSearchKeyword();
  if (!keyword && state.augmentRarity !== "all") {
    list = list.filter((augment) => state.augmentRarity === "tips" ? !!String(augment.tips || "").trim() : augment.rarity === state.augmentRarity);
  }
  if (!keyword && state.augmentVersion !== "全部") {
    list = list.filter((augment) => augmentMatchesVersion(augment, state.augmentVersion));
  }
  if (keyword) {
    list = list.filter((augment) =>
      textMatches(augment.name, keyword) ||
      directSearchMatches([augment.description, augment.rarity, augment.version], keyword)
    );
    if (!list.length) return null;
  }

  const sortMode = state.augmentSortMode === "default" ? "default" : "winRate";
  list = [...list].sort((a, b) => {
    if (sortMode === "winRate") {
      const rateDiff = Number(b.winRate || 0) - Number(a.winRate || 0);
      if (rateDiff !== 0) return rateDiff;
    }
    return Number(a.sourceIndex || 0) - Number(b.sourceIndex || 0);
  });
  const detailVersion = state.augmentVersion !== "全部" ? state.augmentVersion : state.data.versions[0] || "";
  const currentSortLabel = sortMode === "winRate" ? "胜率" : "默认";
  const nextSortMode = sortMode === "winRate" ? "default" : "winRate";
  const nextSortLabel = sortMode === "winRate" ? "默认" : "胜率";

  const panel = el(`
    <div class="section">
      <div class="section-head">
        <div class="section-title"><span class="mark"></span> 海克斯图鉴</div>
        <div class="counter"><b class="counter special">${keyword ? list.length : state.data.augments.length}</b> AUGMENTS</div>
      </div>
      <div class="filter-row augment-filter-row augment-version-row">
        <span class="filter-row-label">版本</span>
        ${["全部", ...state.data.versions.slice(0, 6)].map((version) => `<div class="filter-chip ${state.augmentVersion === version ? "active" : ""}" data-version="${version}">${version}</div>`).join("")}
        <button class="mini-action-btn augment-detail-btn" type="button" data-open-mini="lolChangelog" data-version="${escapeHtml(detailVersion)}">查看详情</button>
      </div>
      <div class="filter-row augment-filter-row augment-type-row">
        <span class="filter-row-label">类型</span>
        ${[
          ["prismatic", "棱彩"],
          ["gold", "黄金"],
          ["silver", "白银"],
          ["tips", "tips"],
        ].map(([key, label]) => `<div class="filter-chip ${state.augmentRarity === key ? "active" : ""}" data-rarity="${key}">${label}</div>`).join("")}
        <button class="hero-sort-toggle augment-sort-toggle" id="augment-sort-toggle" type="button" data-sort-mode="${nextSortMode}" title="切换为${nextSortLabel}排序">
          <span class="hero-sort-icon">⇅</span>
          <span class="hero-sort-label">${currentSortLabel}</span>
          <span class="hero-sort-next">${nextSortLabel}</span>
        </button>
      </div>
      <div class="augment-list">
        ${list.map((augment, index) => augmentListCard(augment, index)).join("")}
      </div>
    </div>
  `);

  panel.querySelectorAll("[data-version]").forEach((chip) => {
    chip.onclick = () => {
      state.augmentVersion = state.augmentVersion === chip.dataset.version ? "全部" : chip.dataset.version;
      render();
    };
  });

  panel.querySelectorAll("[data-rarity]").forEach((chip) => {
    chip.onclick = () => {
      state.augmentRarity = state.augmentRarity === chip.dataset.rarity ? "all" : chip.dataset.rarity;
      render();
    };
  });

  panel.querySelector("#augment-sort-toggle")?.addEventListener("click", (event) => {
    state.augmentSortMode = event.currentTarget.dataset.sortMode === "default" ? "default" : "winRate";
    render();
  });

  bindInteractiveEntities(panel);
  return panel;
}


function getAugmentHomeTags(augment) {
  const tags = [];
  const related = getAugmentRelatedHeroEffects(augment.name);
  const specialCount = related.filter((item) => item.type === "special").length;
  const trapCount = related.filter((item) => item.type === "trap").length;
  if (getAugmentCoreBuilds(augment.name).length) tags.push({ label: "核心", tone: "red" });
  if (specialCount) tags.push({ label: `特殊:${specialCount}`, tone: "blue" });
  if (trapCount) tags.push({ label: `陷阱:${trapCount}`, tone: "red" });
  getAugmentUniversalCombos(augment.name).slice(0, 3).forEach((combo) => {
    tags.push({ label: combo.name || "推荐玩法", tone: "green" });
  });
  return tags.slice(0, 6);
}

function augCardItemTiny(name) {
  const item = getItem(name) || {};
  return `<button class="aug-card-item-tiny" type="button" data-open-item="${escapeHtml(name)}"><img src="${item.icon || itemIcon(name)}" alt="${escapeHtml(name)}"><span>${escapeHtml(name || "")}</span></button>`;
}
function renderAugmentLinkedItems(augment) {
  const itemNames = [
    ...safeArray(augment.items).map((item) => item.name || item),
    ...safeArray(augment.specialItems).map((item) => item.name || item),
  ].filter(Boolean);
  return [...new Set(itemNames)].slice(0, 5).map((name) => augCardItemTiny(name)).join("");
}

function augmentListCard(augment, index) {
  const rarity = augment.rarity || "silver";
  const tags = getAugmentHomeTags(augment);
  const linkedItems = renderAugmentLinkedItems(augment);
  const rankChange = Number(augment.winRateRankChange);
  const rankChangeHtml = Number.isFinite(rankChange) && rankChange !== 0
    ? `<span class="aug-rate-change ${rankChange > 0 ? "up" : "down"}">${rankChange > 0 ? "↑" : "↓"} ${Math.abs(rankChange)}</span>`
    : "";
  return `
    <div class="augment-card augment-list-card card-${rarity} rarity-${rarity}" data-open-augment="${escapeHtml(augment.name)}">
      <div class="aug-rank-badge">${index + 1}</div>
      <div class="aug-main-content">
        <div class="aug-icon-wrapper border-${rarity}">
          <img class="aug-icon" src="${augment.icon}" alt="${escapeHtml(augment.name)}" />
          ${augment.isDeleted ? `<span class="deleted-mark">!</span>` : ""}
        </div>
        <div class="aug-info">
          <div class="aug-name-row">
            <span class="aug-name text-${rarity}">${escapeHtml(augment.name)}</span>
            <span class="aug-tags">
              ${tags.map((tag) => `<span class="aug-tag tag-${escapeHtml(tag.tone)}">${escapeHtml(tag.label)}</span>`).join("")}
              ${isAugmentFavorite(augment.name) ? `<span class="aug-favorite-icon">★</span>` : ""}
            </span>
          </div>
          <div class="desc aug-desc">${formatDesc(augment.description || "")}</div>
        </div>
        <div class="metric-tag aug-rate"><span>${(augment.winRate || 0).toFixed(2)}%</span>${rankChangeHtml}</div>
      </div>
      ${linkedItems ? `
        <div class="aug-card-related">
          <div class="related-items-container">
            ${linkedItems}
          </div>
        </div>
      ` : ""}
      ${augment.tips ? `<div class="aug-tip-box">${formatDesc(augment.tips)}</div>` : ""}
    </div>
  `;
}

function renderComboHome() {
  let list = safeArray(state.data.combos.data);
  const keyword = getSearchKeyword();
  if (keyword) {
    list = list.filter((combo) =>
      searchMatches([
        combo.name,
        safeArray(combo.augments).map((augment) => augment.name || augment),
        safeArray(combo.combinations).map((build) => [
          build.name,
          safeArray(build.items).map((item) => item.name || item),
          safeArray(build.augments).map((augment) => augment.name || augment),
        ]),
      ], keyword) ||
      directSearchMatches([
        combo.description,
        safeArray(combo.combinations).map((build) => build.description),
      ], keyword)
    );
    if (!list.length) return null;
  }

  const panel = el(`
    <div class="section">
      <div class="section-head">
        <div class="section-title green"><span class="mark"></span> 通用搭配</div>
        <div class="counter"><b class="counter combo">${keyword ? list.length : state.data.stats.comboCount}</b> COMBOS</div>
      </div>
      ${list.map(comboCard).join("")}
    </div>
  `);
  bindInteractiveEntities(panel);
  return panel;
}


function comboCard(combo) {
  const firstBuild = safeArray(combo.combinations)[0];
  const coreAugments = safeArray(combo.augments).filter((augment) => augment.core);
  const otherAugments = safeArray(combo.augments).filter((augment) => !augment.core);
  const displayCore = coreAugments.length ? coreAugments : safeArray(combo.augments).slice(0, 1);
  const displayOther = coreAugments.length ? otherAugments : safeArray(combo.augments).slice(1);
  return `
    <div class="augment-combo-card combo-card" data-open-combo="${escapeHtml(combo.name)}">
      ${combo.isNew ? `<div class="combo-new-tag">NEW</div>` : ""}
      <div class="combo-header">
        <div class="combo-name">${escapeHtml(combo.name)}</div>
        <span class="combo-main-desc">${escapeHtml(combo.description || "")}</span>
      </div>
      <div class="combo-label">海克斯组合</div>
      <div class="augments-scroll">
        <div class="augments-row">
          <div class="aug-group core-group">
            <div class="group-label core-text">核心</div>
            ${displayCore.map((augment) => comboAugmentNode(augment)).join("") || `<span class="desc">暂无</span>`}
          </div>
          <div class="aug-group other-group">
            <div class="group-label other-text">备选</div>
            ${displayOther.map((augment) => comboAugmentNode(augment)).join("") || `<span class="desc">暂无</span>`}
          </div>
        </div>
      </div>
      ${firstBuild ? `
        <div class="matched-build">
          <div class="matched-build-header"><span class="matched-build-name">${escapeHtml(firstBuild.name || "推荐流派")}</span></div>
          <div class="combo-main-desc">${escapeHtml(firstBuild.description || "")}</div>
          <div class="combo-items">
            ${safeArray(firstBuild.items).map((item) => `<span class="combo-item-item" data-open-item="${escapeHtml(item.name)}"><img class="combo-item-icon" src="${itemIcon(item.name)}" alt=""><span class="combo-item-name">${escapeHtml(item.name)}</span></span>`).join("")}
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

function comboAugmentNode(augment) {
  const name = augment.name || augment;
  return `
    <div class="combo-aug-item" data-open-augment="${escapeHtml(name)}">
      <div class="combo-aug-icon-wrapper">
        <img class="combo-aug-icon" src="${augmentIcon(name)}" alt="${escapeHtml(name)}" />
        ${augment.trap ? `<span class="trap-badge">!</span>` : ""}
      </div>
      <span class="combo-aug-name">${escapeHtml(name)}</span>
    </div>
  `;
}


function iconWithLabel(name, icon, badge = "", entityType = "augment") {
  const dataAttr = entityType === "item"
    ? `data-open-item="${escapeHtml(name)}"`
    : `data-open-augment="${escapeHtml(name)}"`;
  return `
    <div class="small-icon build-item-node" ${dataAttr}>
      <div class="${entityType === "item" ? "mini-item-wrapper" : "mini-aug-wrapper border-gold"}">
        <img class="mini-asset-img" src="${icon || ""}" alt="${escapeHtml(name)}" />
      </div>
      <span class="build-item-name">${escapeHtml(name)}</span>
      ${badge ? `<span class="badge green">${escapeHtml(badge)}</span>` : ""}
    </div>
  `;
}


function getFilteredItems(keyword = getSearchKeyword()) {
  let list = [...safeArray(state.data?.items)];
  if (!keyword) return list;
  return list.filter((item) =>
    searchMatches([item.name, item.alias], keyword) ||
    directSearchMatches([item.types, item.description], keyword)
  );
}

function getGroupedCategoryItems(category) {
  const typeLabels = getItemTypeLabels();
  const typeOrder = Object.values(typeLabels);
  const groups = new Map();

  safeArray(category?.items).forEach((name) => {
    const item = getItem(name) || safeArray(state.data?.items).find((entry) => entry.name === name) || {};
    const labels = [...new Set(safeArray(item.types).map((type) => typeLabels[type]).filter(Boolean))];
    const finalLabels = labels.length ? labels : ["其他"];

    finalLabels.forEach((label) => {
      if (!groups.has(label)) groups.set(label, { label, items: [] });
      const bucket = groups.get(label);
      if (!bucket.items.some((entry) => entry.name === name)) {
        bucket.items.push({
          name,
          icon: item.icon || itemIcon(name),
        });
      }
    });
  });

  return [...groups.values()].sort((a, b) => {
    const aIndex = typeOrder.indexOf(a.label);
    const bIndex = typeOrder.indexOf(b.label);
    if (aIndex === -1 && bIndex === -1) return a.label.localeCompare(b.label, "zh-CN");
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });
}

function renderOfficialItemNode(name, extraClass = "") {
  const item = getItem(name) || {};
  const className = ["official-item-node", extraClass].filter(Boolean).join(" ");
  return `
    <button class="${className}" type="button" data-open-item="${escapeHtml(name)}">
      <img src="${item.icon || itemIcon(name)}" alt="${escapeHtml(name)}">
      <span>${escapeHtml(name)}</span>
    </button>
  `;
}

function renderItemListCards(list) {
  return `
    <div class="item-list official-item-list">
      ${list.map((item) => `
        <div class="item-card" data-open-item="${escapeHtml(item.name)}">
          <div class="item-icon-wrapper"><img class="item-icon" src="${item.icon}" alt="${escapeHtml(item.name)}" /></div>
          <div class="item-info">
            <div class="item-name">${escapeHtml(item.name)}</div>
            <div class="badge-group">
              <span class="badge yellow">总价 ${item.total || "-"}</span>
              <span class="badge blue">售价 ${item.sell || "-"}</span>
            </div>
            <div class="item-desc clamp">${formatDesc(item.description || "")}</div>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function renderItemCategorySection(category) {
  const groupedItems = getGroupedCategoryItems(category);
  const subCategories = safeArray(category?.categorys);

  return `
    <section class="official-item-category-card">
      <div class="official-item-category-title">${escapeHtml(category?.name || "流派出装")}</div>
      <div class="official-item-category-block-label">通用装备</div>
      <div class="official-item-universal-list">
        ${groupedItems.map((group) => `
          <div class="official-item-type-row">
            <div class="official-item-type-badge">${escapeHtml(group.label)}</div>
            <div class="official-item-strip">
              ${group.items.map((item) => renderOfficialItemNode(item.name)).join("")}
            </div>
          </div>
        `).join("")}
      </div>
      <div class="official-item-category-block-label">推荐流派</div>
      <div class="official-item-build-list">
        ${subCategories.map((row) => `
          <div class="official-item-build-card">
            <div class="official-item-build-title">${escapeHtml(row.name || "推荐流派")}</div>
            <div class="official-item-build-groups">
              <div class="official-item-build-row">
                <div class="official-item-build-tag">成装</div>
                <div class="official-item-strip is-compact">
                  ${safeArray(row.complateItems).map((name) => renderOfficialItemNode(name, "compact")).join("")}
                </div>
              </div>
              ${safeArray(row.otherItems).length ? `
                <div class="official-item-build-row">
                  <div class="official-item-build-tag alt">备选</div>
                  <div class="official-item-strip is-compact alt">
                    ${safeArray(row.otherItems).map((name) => renderOfficialItemNode(name, "compact")).join("")}
                  </div>
                </div>
              ` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderItemHome() {
  const keyword = getSearchKeyword();
  const list = getFilteredItems(keyword);
  if (keyword && !list.length) return null;

  const categories = getItemCategories();
  const showCategories = !keyword && state.itemViewMode === "category" && categories.length > 0;
  const counter = showCategories ? categories.length : list.length;
  const unit = showCategories ? "CATEGORYS" : "ITEMS";
  const switchTarget = showCategories ? "list" : "category";
  const switchLabel = showCategories ? "全部装备" : "流派";
  const content = showCategories
    ? `<div class="official-item-category-list">${categories.map((category) => renderItemCategorySection(category)).join("")}</div>`
    : renderItemListCards(list);

  const panel = el(`
    <div class="section official-item-section">
      <div class="section-head">
        <div class="section-title yellow"><span class="mark"></span> 装备图鉴</div>
        <div class="official-item-head-actions">
          <div class="counter"><b class="counter build">${counter}</b> ${unit}</div>
          ${categories.length && !keyword ? `<button class="official-item-sort-btn" type="button" data-item-view-mode="${switchTarget}">${switchLabel}</button>` : ""}
        </div>
      </div>
      ${content}
    </div>
  `);

  panel.querySelectorAll("[data-item-view-mode]").forEach((node) => {
    node.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.itemViewMode = node.dataset.itemViewMode || "category";
      render();
    };
  });

  bindInteractiveEntities(panel);
  return panel;
}


function renderDiscoverHome() {
  let list = [...state.data.discoverCards];
  const keyword = getSearchKeyword();
  if (keyword) {
    list = list.filter((card) =>
      searchMatches([card.heroName, card.augmentName, card.type], keyword) ||
      directTextMatches(card.reason, keyword)
    );
    if (!list.length) return null;
  }

  const visibleList = (keyword ? list : getShuffledDiscoverCards(list)).slice(0, Math.min(12, list.length || 12));
  const panel = el(`
    <div class="section official-discover-section">
      <div class="section-head">
        <div class="section-title"><span class="mark"></span> 随便看看</div>
      </div>
      <div class="official-discover-list">
        ${visibleList.map((card) => `
          <div class="article-card glass-panel discover-card">
            <div class="discover-hero" data-open-hero="${escapeHtml(card.heroName)}">
              <img class="cover-image-left" src="${card.heroAvatar}" alt="${escapeHtml(card.heroName)}" />
            </div>
            <div class="article-content-right">
              <div class="article-title-row">${escapeHtml(card.heroName)} · ${escapeHtml(card.type)}</div>
              <div class="desc article-summary">${formatDesc(card.reason)}</div>
              <div class="article-meta-row">
                <div class="article-heros"><span class="hero-tag" data-open-augment="${escapeHtml(card.augmentName)}">${escapeHtml(card.augmentName)}</span></div>
                <span class="article-time">DISCOVER</span>
              </div>
            </div>
            <div class="discover-aug" data-open-augment="${escapeHtml(card.augmentName)}">
              <img src="${card.augmentIcon}" alt="${escapeHtml(card.augmentName)}" />
            </div>
          </div>
        `).join("")}
      </div>
      ${visibleList.length ? `
        <div style="display:flex;justify-content:center;margin-top:20px">
          <button class="pill active" id="discover-refresh-btn" style="padding:10px 24px;border-radius:999px;">换一批</button>
        </div>
      ` : '<div class="empty">暂无可展示内容</div>'}
    </div>
  `);
  panel.querySelector("#discover-refresh-btn")?.addEventListener("click", shuffleDiscoverCards);
  bindInteractiveEntities(panel);
  return panel;
}

function getHeroChangeCount(hero) {
  const direct = safeArray(hero?.changes).length;
  const aram = getHeroAramBuff(hero?.name || "");
  const exclusive = safeArray(aram?.["专属改动"]).length;
  return direct || exclusive || 0;
}

function getHeroPrimaryAliases(hero) {
  return safeArray(hero?.alias).slice(0, 2).filter(Boolean);
}


const MINI_PAGE_META = {
  my: { title: "我的", sub: "MY", path: "/pages/my/index" },
  sponsor: { title: "赞助名单", sub: "SPONSOR", path: "/pages/sponsor/index" },
  config: { title: "配置页面", sub: "CONFIG", path: "/pages/config/index" },
  about: { title: "关于", sub: "ABOUT", path: "/pages/about/index" },
  agreement: { title: "用户协议", sub: "AGREEMENT", path: "/pages/about/user-agreement" },
  changelog: { title: "更新日志", sub: "CHANGELOG", path: "/pages/about/changelog" },
  ranking: { title: "排行榜", sub: "RANKING", path: "/pages/ranking/index" },
  articles: { title: "文章列表", sub: "ARTICLES", path: "/pages/article-list/index" },
  feed: { title: "发现", sub: "FEED", path: "/pages/feed/index" },
  guide: { title: "使用指南", sub: "GUIDE", path: "/pages/user-guide/index" },
  lolChangelog: { title: "版本公告", sub: "LOL PATCH", path: "/pages/changelog-lol/index" },
  gameSelection: { title: "选择模拟器", sub: "GAME SELECTION", path: "/pages/game-selection/index" },
  gameGold: { title: "天帝模拟器", sub: "GOLD SIM", path: "/pages/game-gold-simulator/index" },
  game: { title: "海克斯大乱斗模拟器", sub: "GAME", path: "/pages/game/index" },
  combinationList: { title: "我的搭配", sub: "COMBINATION", path: "/pages/combination/list" },
  combinationEdit: { title: "搭配方案", sub: "EDIT", path: "/pages/combination/edit" },
  augmentComboDetail: { title: "通用搭配详情", sub: "COMBO DETAIL", path: "/pages/augment-combination-detail/index" },
  augmentDetail: { title: "海克斯详情", sub: "AUGMENT DETAIL", path: "/pages/augment-detail/index" },
  itemDetail: { title: "装备详情", sub: "ITEM DETAIL", path: "/pages/item-detail/index" },
  itemCategoryDetail: { title: "流派出装推荐", sub: "ITEM CATEGORY", path: "/pages/item-category-detail/index" },
};

const MINI_PAGE_ORDER = [
  "my", "sponsor", "config", "about", "agreement", "changelog", "ranking", "articles", "feed", "guide",
  "lolChangelog", "gameSelection", "gameGold", "game", "combinationList", "combinationEdit",
  "augmentComboDetail", "augmentDetail", "itemDetail", "itemCategoryDetail",
];

function miniRouteLabel(key) {
  const meta = MINI_PAGE_META[key] || MINI_PAGE_META.my;
  return `<span class="wx-route-pill">${escapeHtml(meta.path || "")}</span>`;
}

function miniCard(title, content, extra = "") {
  return `<section class="mini-wx-card ${extra}"><div class="mini-card-title"><span class="mark"></span>${escapeHtml(title)}</div>${content}</section>`;
}

function miniListRow({ icon = "", title = "", sub = "", mini = "", action = "", badge = "", extra = "" }) {
  const attr = mini ? `data-open-mini="${escapeHtml(mini)}"` : action ? `data-mini-action="${escapeHtml(action)}"` : "";
  return `
    <button class="wx-menu-row ${extra}" type="button" ${attr}>
      <span class="wx-menu-icon">${escapeHtml(icon)}</span>
      <span class="wx-menu-main"><b>${escapeHtml(title)}</b>${sub ? `<em>${escapeHtml(sub)}</em>` : ""}</span>
      ${badge ? `<span class="wx-menu-badge">${escapeHtml(badge)}</span>` : ""}
      <span class="wx-menu-arrow">›</span>
    </button>
  `;
}

function miniHeroTiny(hero, attrs = "") {
  if (!hero) return "";
  return `<button class="wx-hero-tiny" type="button" ${attrs || `data-open-hero="${escapeHtml(hero.name)}"`}><img src="${hero.avatar || ""}" alt=""><span>${escapeHtml(hero.name || "")}</span></button>`;
}

function miniAugTiny(name, attrs = "") {
  const aug = getAugment(name) || {};
  const rarity = aug.rarity || "gold";
  return `<button class="wx-aug-tiny rarity-${rarity}" type="button" ${attrs || `data-open-augment="${escapeHtml(name)}"`}><img src="${aug.icon || augmentIcon(name)}" alt=""><span>${escapeHtml(name || "")}</span></button>`;
}

function miniItemTiny(name, attrs = "") {
  const item = getItem(name) || {};
  return `<button class="wx-item-tiny" type="button" ${attrs || `data-open-item="${escapeHtml(name)}"`}><img src="${item.icon || itemIcon(name)}" alt=""><span>${escapeHtml(name || "")}</span></button>`;
}

function renderMiniEntryButtons() {
  const rows = [
    { icon: "🎮", title: "模拟器", sub: "海克斯大乱斗 / 天帝模拟器", mini: "gameSelection", badge: "帝路" },
    { icon: "🧩", title: "我的搭配", sub: "查看、编辑本地搭配方案", mini: "combinationList" },
    { icon: "🛒", title: "流派出装", sub: "装备分类与推荐出装", mini: "itemCategoryDetail" },
    { icon: "🏆", title: "排行榜", sub: "英雄强度与胜率排行", mini: "ranking" },
    { icon: "📣", title: "版本公告", sub: "LOL / ARAM 改动速览", mini: "lolChangelog" },
    { icon: "✨", title: "发现", sub: "随机英雄海克斯搭配", mini: "feed" },
    { icon: "📰", title: "文章", sub: "攻略文章列表", mini: "articles" },
    { icon: "📘", title: "使用指南", sub: "搜索、筛选、构筑说明", mini: "guide" },
    { icon: "💎", title: "赞助名单", sub: "支持者与免广告卡", mini: "sponsor", badge: "免广告" },
    { icon: "⚙️", title: "配置", sub: "缓存、显示、数据刷新", mini: "config" },
    { icon: "ℹ️", title: "关于", sub: "版本、协议、更新日志", mini: "about" },
  ];
  return `<div class="wx-menu-list">${rows.map(miniListRow).join("")}</div>`;
}

function renderMiniHeader(key) {
  if (key === "feed") return "";
  const meta = MINI_PAGE_META[key] || MINI_PAGE_META.my;
  const dynamicTitle = key === "augmentDetail" && state.miniPayload?.name ? state.miniPayload.name : meta.title;
  const dynamicSub = key === "augmentDetail" && state.miniPayload?.name ? "" : meta.sub;
  return `
    <div class="mini-wx-nav">
      <button class="mini-wx-back" type="button" data-mini-back>‹</button>
      <div class="mini-wx-title-wrap"><div class="mini-wx-title">${escapeHtml(dynamicTitle)}</div>${dynamicSub ? `<div class="mini-wx-sub">${escapeHtml(dynamicSub)}</div>` : ""}</div>
      <button class="mini-wx-home" type="button" data-mini-home>首页</button>
    </div>
  `;
}

function renderMiniShell(key, body) {
  const page = el(`
    <div class="page hks-mini-page official-wx-index wx-page-${escapeHtml(key)}">
      <div class="bg-glow glow-1"></div><div class="bg-glow glow-2"></div>
      ${renderMiniHeader(key)}
      <main class="mini-wx-content">
        ${body}
      </main>
    </div>
  `);
  bindInteractiveEntities(page);
  page.querySelectorAll("[data-mini-home]").forEach((node) => node.addEventListener("click", navigateHome));
  page.querySelectorAll("[data-mini-back]").forEach((node) => node.addEventListener("click", () => {
    navigateBack();
  }));
  return page;
}

function renderMiniProgramPage() {
  const key = state.miniPage || "my";
  const renderer = {
    my: renderMiniMyPage,
    sponsor: renderMiniSponsorPage,
    config: renderMiniConfigPage,
    about: renderMiniAboutPage,
    agreement: renderMiniAgreementPage,
    changelog: renderMiniChangelogPage,
    ranking: renderMiniRankingPage,
    articles: renderMiniArticleListPage,
    feed: renderMiniFeedPage,
    guide: renderMiniGuidePage,
    lolChangelog: renderMiniLolChangelogPage,
    gameSelection: renderMiniGameSelectionPage,
    gameGold: renderMiniGoldSimulatorPage,
    game: renderMiniGamePage,
    combinationList: renderMiniCombinationListPage,
    combinationEdit: renderMiniCombinationEditPage,
    augmentDetail: renderMiniAugmentDetailPage,
    itemDetail: renderMiniItemDetailPage,
    augmentComboDetail: renderMiniAugmentComboDetailPage,
    itemCategoryDetail: renderMiniItemCategoryDetailPage,
  }[key] || renderMiniMyPage;
  return renderMiniShell(key, renderer());
}

function renderMiniMyPage() {
  const stats = state.data.stats || {};
  const favs = loadFavorites();
  const heroes = safeArray(state.data.heroes).slice(0, 6);
  return `
    <section class="wx-user-head">
      <div class="wx-user-avatar">我</div>
      <div class="wx-user-info">
        <h2>海斗玩家</h2>
        <p>海斗小助手 / LOLALYSIS</p>
        ${miniRouteLabel("my")}
      </div>
      <button class="mini-primary" type="button" data-open-mini="config">设置</button>
    </section>
    <section class="wx-stat-board">
      <div><b>${stats.heroCount || 0}</b><span>英雄</span></div>
      <div><b>${stats.buildCount || 0}</b><span>构筑</span></div>
      <div><b>${stats.comboCount || 0}</b><span>搭配</span></div>
      <div><b>${favs.heroes.length + favs.augments.length}</b><span>收藏</span></div>
    </section>
    ${miniCard("原小程序页面", renderMiniEntryButtons(), "wx-official-menu-card")}
    ${miniCard("我的收藏", `
      <div class="wx-subtitle-row"><span>收藏英雄</span><b>${favs.heroes.length}</b></div>
      <div class="wx-scroll-row">${favs.heroes.length ? favs.heroes.slice(0, 16).map((n)=>miniHeroTiny(getHero(n), `data-open-hero="${escapeHtml(n)}"`)).join("") : heroes.map((h)=>miniHeroTiny(h)).join("")}</div>
      <div class="wx-subtitle-row"><span>收藏海克斯</span><b>${favs.augments.length}</b></div>
      <div class="wx-scroll-row">${favs.augments.length ? favs.augments.slice(0, 16).map((n)=>miniAugTiny(n)).join("") : "<span class='desc'>暂无收藏海克斯</span>"}</div>
    `)}
  `;
}

function renderMiniSponsorPage() {
  const sponsors = ["海斗小助手用户", "构建投稿作者", "反馈群玩家", "云端数据维护者", "桌面复刻版测试员"];
  return `
    ${miniCard("赞助 / 免广告", `
      ${miniRouteLabel("sponsor")}
      <div class="wx-vip-card"><div><b>免广告卡</b><span>原小程序赞助与免广告入口保留为本地展示</span></div><button class="mini-primary" type="button" data-mini-action="use-adfree">使用</button></div>
      <div class="wx-vip-grid"><div><b>7天</b><span>体验卡</span></div><div><b>30天</b><span>月卡</span></div><div><b>永久</b><span>支持卡</span></div></div>
    `)}
    ${miniCard("赞助名单", sponsors.map((name,i)=>`<div class="mini-rank-row"><b>#${i+1}</b><span class="wx-rank-avatar">${escapeHtml(name[0] || "赞")}</span><span>${escapeHtml(name)}</span><em>${[888,666,328,188,66][i]} 支持值</em></div>`).join(""))}
  `;
}

function renderMiniConfigPage() {
  const syncDetail = state.syncDetail && typeof state.syncDetail === "object" ? state.syncDetail : {};
  const syncRows = [
    ["上次保存时间", syncDetail.savedAt || "暂无"],
    ["保存结果", state.syncStatus || syncDetail.message || (syncDetail.ok === false ? "保存失败" : "暂无保存记录")],
    ["官方构筑数量", syncDetail.officialCount || 0],
    ["投稿构筑数量", syncDetail.approvedCount || 0],
  ];
  return `
    ${miniCard("显示设置", `
      ${miniRouteLabel("config")}
      <div class="mini-setting-row"><span>显示玩家投稿构筑</span><button class="mini-primary ${state.assistantUsePlayerGuides ? "active" : ""}" type="button" data-toggle-assistant-guides>${state.assistantUsePlayerGuides ? "已开启" : "已关闭"}</button></div>
      <div class="mini-setting-row"><span>首页默认标签</span><span class="mini-chip">${escapeHtml(state.mainTab)}</span></div>
      <div class="mini-setting-row"><span>云端更新时间</span><span>${formatDate(state.data.stats?.cloudUpdatedAt)}</span></div>
    `)}
    ${miniCard("云端保存状态", `
      ${syncRows.map(([label, value]) => `<div class="mini-setting-row"><span>${escapeHtml(label)}</span><span>${escapeHtml(String(value))}</span></div>`).join("")}
      ${syncDetail.error ? `<div class="desc">失败原因：${escapeHtml(syncDetail.error)}</div>` : ""}
      ${syncDetail.logs ? `<details class="desc"><summary>查看同步日志</summary><pre style="white-space:pre-wrap;word-break:break-all;margin:8px 0 0;">${escapeHtml(syncDetail.logs)}</pre></details>` : ""}
    `)}
    ${miniCard("数据操作", `
      <div class="wx-menu-list">
        ${miniListRow({ icon:"🔄", title:"保存数据", sub: state.syncStatus || "保存当前云端数据缓存", action:"refresh-cloud" })}
        ${miniListRow({ icon:"🧹", title:"清除本地缓存", sub:"收藏、隐藏构筑、偏好会重置", action:"reset-cache" })}
        ${miniListRow({ icon:"🏠", title:"返回海斗首页", sub:"回到英雄 / 海克斯 / 装备首页", action:"home" })}
      </div>
    `)}
  `;
}

function renderMiniAboutPage() {
  return `
    ${miniCard("海斗小助手", `
      ${miniRouteLabel("about")}
      <div class="mini-about-logo">海斗小助手</div>
      <p class="desc">LOLALYSIS / ARAM COMPANION</p>
      <div class="wx-version-box"><b>桌面复刻版</b><span>已接入原小程序 app.json 的全部页面入口，去除广告展示</span></div>
    `)}
    ${miniCard("相关页面", `<div class="wx-menu-list">
      ${miniListRow({icon:"📜", title:"用户协议", sub:"/pages/about/user-agreement", mini:"agreement"})}
      ${miniListRow({icon:"🧾", title:"更新日志", sub:"/pages/about/changelog", mini:"changelog"})}
      ${miniListRow({icon:"📘", title:"使用指南", sub:"/pages/user-guide/index", mini:"guide"})}
    </div>`)}
  `;
}

function renderMiniAgreementPage() {
  return miniCard("用户协议", `
    ${miniRouteLabel("agreement")}
    <article class="mini-article wx-doc-page">
      <h3>使用说明</h3>
      <p>本页面对应原小程序用户协议页，桌面版用于展示英雄、海克斯、装备、构筑和云端同步后的公开数据。</p>
      <p>收藏、隐藏构筑、模拟器结果、显示偏好均保存在当前客户端本地。</p>
      <p>广告相关按钮已移除或改为本地展示，不接入真实广告播放。</p>
    </article>
  `);
}

function renderMiniChangelogPage() {
  const list = safeArray(state.data.changelogApp?.data);
  return miniCard("更新日志", `
    ${miniRouteLabel("changelog")}
    <div class="mini-timeline">${list.slice(0,30).map((x)=>`<div class="mini-log"><b>${escapeHtml(x.version || "")}</b><span>${escapeHtml(x.date || "")}</span><h4>${escapeHtml(x.title || "更新")}</h4>${safeArray(x.items).map((i)=>`<p>• ${escapeHtml(i)}</p>`).join("")}</div>`).join("") || "<p>暂无更新日志</p>"}</div>
  `);
}

function renderMiniRankingPage() {
  const heroes = [...safeArray(state.data.heroes)].sort((a,b)=>levelWeight(b.tier || b.level)-levelWeight(a.tier || a.level)).slice(0,50);
  return miniCard("英雄强度排行榜", `
    ${miniRouteLabel("ranking")}
    <div class="wx-ranking-list">${heroes.map((h,i)=>`<button class="mini-rank-row" type="button" data-open-hero="${escapeHtml(h.name)}"><b>#${i+1}</b><img src="${h.avatar || ""}"/><span>${escapeHtml(h.name)}</span><em>${escapeHtml(normalizeLevel(h.tier || h.level) || "-")}</em></button>`).join("")}</div>
  `);
}

function renderMiniArticleListPage() {
  const list = safeArray(state.data.articleList);
  return miniCard("文章列表", `
    ${miniRouteLabel("articles")}
    <div class="wx-article-list">${list.map((a)=>`<button class="mini-article-row" type="button" data-open-article="${escapeHtml(a.link || "")}"><img src="${a.coverImage || ""}"/><div><h4>${escapeHtml(a.title || "文章")}</h4><p>${escapeHtml(safeArray(a.heros).join(" / "))}</p><span>${escapeHtml(a.time || "")}</span></div></button>`).join("") || "<p>暂无文章</p>"}</div>
  `);
}

function renderMiniFeedPage() {
  const activeTab = normalizeDiscoverFeedTab(state.miniPayload?.tab || "discover");
  return `
    <section class="wx-discover-shell">
      <div class="page-local-back-row">
        <button class="page-local-back" type="button" data-page-back>‹</button>
      </div>
      ${renderDiscoverFeedHeader(activeTab)}
      ${renderDiscoverFeedList(activeTab)}
    </section>
  `;
}

function renderMiniGuidePage() {
  return `
    ${miniCard("使用指南", `
      ${miniRouteLabel("guide")}
      <div class="wx-guide-grid">
        <div><b>搜索</b><span>支持英雄名、别名、海克斯、装备、构筑说明全局搜索。</span></div>
        <div><b>评级</b><span>英雄卡片右上角显示强度评级，左上角为胜率排行变化。</span></div>
        <div><b>最近变动</b><span>英雄详情内点击最近变动可查看 ARAM 数值与专属改动。</span></div>
        <div><b>模拟器</b><span>从我的页或英雄详情进入模拟器，抽取海克斯搭配。</span></div>
      </div>
    `)}
    ${miniCard("原说明", renderGuideContent())}
  `;
}

function renderMiniLolChangelogPage() {
  const selectedVersion = state.miniPayload?.version || state.data.versions[0] || "";
  const versions = safeArray(state.data.versions).slice(0, 9);
  const rows = getVersionChangeEntries(selectedVersion);
  const appLog = safeArray(state.data.changelogApp?.data).find((item) =>
    safeArray(item.items).some((text) => String(text).includes(`官方${selectedVersion}`) || String(text).includes(selectedVersion)),
  );
  const title = selectedVersion ? `${selectedVersion} 版本更新公告` : "版本更新公告";
  return `
    <section class="version-log-hero">
      <h1>更新日志</h1>
      <p>海克斯大乱斗版本公告</p>
      <div class="version-log-tabs">
        ${versions.map((version) => `<button type="button" class="${version === selectedVersion ? "active" : ""}" data-open-mini="lolChangelog" data-version="${escapeHtml(version)}">${escapeHtml(version)}</button>`).join("")}
      </div>
    </section>
    ${miniCard(title, `
      <div class="version-log-date">🗓 ${escapeHtml(appLog?.date || "2026-06-24 19:40")}</div>
      ${appLog ? `<div class="version-log-summary">${safeArray(appLog.items).slice(0, 3).map((item) => `<p>${escapeHtml(item)}</p>`).join("")}</div>` : ""}
      <div class="version-log-groups">
        ${rows.length ? rows.map((row) => `
          <article class="version-log-entry">
            <div class="version-log-entry-head">
              ${row.icon ? `<img src="${row.icon}" alt="">` : ""}
              <div><b>${escapeHtml(row.name || "更新内容")}</b><span>${escapeHtml(row.type || "公告")} · ${escapeHtml(row.kind || "改动")}</span></div>
              <em>${escapeHtml(row.version || selectedVersion)}</em>
            </div>
            <div class="version-log-text">${formatDesc(row.changesHtml || row.description || "")}</div>
          </article>
        `).join("") : "<p class='empty'>暂无该版本详细改动</p>"}
      </div>
    `)}
  `;
}

function renderMiniCombinationListPage() {
  const combos = safeArray(state.data.combos?.data || state.data.combos).slice(0,40);
  return miniCard("我的搭配 / 通用搭配", `
    ${miniRouteLabel("combinationList")}
    <div class="wx-menu-list">${miniListRow({ icon:"➕", title:"新建搭配方案", sub:"/pages/combination/edit", mini:"combinationEdit" })}</div>
    <div class="wx-combo-list">${combos.map((c)=>`<button class="mini-combo-row" type="button" data-open-mini="augmentComboDetail" data-name="${escapeHtml(c.name || c.title || "")}"><b>${escapeHtml(c.name || c.title || "通用搭配")}</b><p>${escapeHtml(c.description || "点击查看详情")}</p></button>`).join("")}</div>
  `);
}

function renderMiniCombinationEditPage() {
  const augments = state.data.augments.slice(0,8);
  const items = state.data.items.slice(0,8);
  return miniCard("搭配方案", `
    ${miniRouteLabel("combinationEdit")}
    <div class="mini-form"><label>方案名称<input value="我的搭配方案" /></label><label>说明<textarea>填写构筑思路、适合英雄、出装顺序</textarea></label></div>
    <div class="wx-subtitle-row"><span>选择海克斯</span></div><div class="wx-scroll-row">${augments.map((a)=>miniAugTiny(a.name)).join("")}</div>
    <div class="wx-subtitle-row"><span>选择装备</span></div><div class="wx-scroll-row">${items.map((i)=>miniItemTiny(i.name)).join("")}</div>
    <div class="wx-center"><button class="mini-primary" type="button" data-mini-action="save-combo">保存草稿</button></div>
  `);
}

const AUGMENT_DETAIL_TABS = [
  ["info", "基础信息"],
  ["hero", "英雄方案"],
  ["relation", "联动效果"],
  ["changelog", "改动记录"],
];

function normalizeAugmentDetailTab(tab) {
  return AUGMENT_DETAIL_TABS.some(([key]) => key === tab) ? tab : "info";
}

function getAugmentMatchedHeroBuilds(name) {
  // 对齐小程序 augment-detail 的 combinationList：只读 admin 构筑，且当前海克斯必须是 core。
  const rows = [];
  const levelWeightMap = { SSS: 5, SS: 4, S: 3, A: 2, B: 1, unknow: 0, UNKNOW: 0, UNKNOWN: 0, "": 0 };
  const heroIndex = state.data?.heroesIndex?.data || {};
  const augmentEntryName = (entry) => (typeof entry === "string" ? entry : entry?.name);

  safeArray(state.data?.cloudAdminCombinationDoc?.list).forEach((heroDoc) => {
    const heroName = heroDoc?.title || heroDoc?.name;
    const hero = heroIndex[heroName] || getHero(heroName) || {};
    safeArray(heroDoc?.combinations).forEach((build) => {
      const matched = safeArray(build?.augments).find((entry) => augmentEntryName(entry) === name);
      if (!matched || !matched.core) return;
      const level = normalizeLevel(build?.level) || "B";
      rows.push({
        ...normalizeBuild(build, heroName, "official"),
        heroName,
        heroAvatar: hero.avatar || "",
        comboName: build?.name || "",
        name: build?.name || "",
        desc: build?.desc || build?.description || "",
        description: build?.description || build?.desc || "",
        level,
        levelClass: "level-" + level.toLowerCase(),
        matchedCore: true,
        matchedReason: matched.reason || "",
        isCore: true,
        isOfficial: true,
        isUserCreate: false,
      });
    });
  });

  return rows.sort((a, b) => (levelWeightMap[b.level] || 0) - (levelWeightMap[a.level] || 0));
}

function getBestAugmentBuildByHero(name) {
  const bestBuildByHero = new Map();
  getAugmentMatchedHeroBuilds(name).forEach((build) => {
    const heroName = build.heroName || "";
    if (!heroName) return;
    const current = bestBuildByHero.get(heroName);
    const weight = BUILD_LEVEL_WEIGHT[String(build.level || "").toUpperCase()] || 0;
    const currentWeight = current?.weight || 0;
    if (!current || weight > currentWeight || (weight === currentWeight && build.matchedCore && !current.matchedCore)) {
      bestBuildByHero.set(heroName, {
        buildName: build.name || "",
        level: build.level || "A",
        matchedCore: !!build.matchedCore,
        weight,
        isOfficial: !!build.isOfficial,
      });
    }
  });
  return bestBuildByHero;
}

function getHeroRecommendAugmentMatches(name) {
  const rows = [];
  Object.entries(state.data?.heroRecommendByHero || {}).forEach(([heroName, doc]) => {
    const data = doc?.data || doc || {};
    const title = data.title || heroName;
    const matched = safeArray(data.recommendAugments).find((entry) => (entry?.name || entry) === name);
    if (!matched) return;
    rows.push({
      name: title,
      level: normalizeLevel(matched.level) || "A",
      hot: !!matched.hot,
      rarity: matched.rarity || "",
      sourceIndex: rows.length,
      source: "heroRecommend",
    });
  });
  return rows;
}

function getAugmentDirectRecommendRows(name) {
  return safeArray(state.data?.augmentRecommendByAugment?.[name]?.recommendHeroes)
    .map((entry, index) => ({
      name: typeof entry === "string" ? entry : entry?.name,
      level: normalizeLevel(entry?.level) || "A",
      hot: !!entry?.hot,
      sourceIndex: index,
      source: "augmentRecommend",
    }))
    .filter((entry) => entry.name);
}

function getAugmentDetailRecommendRows(name) {
  return safeArray(state.data?.augmentDetailRecommendByAugment?.[name]?.recommendHeroes)
    .map((entry, index) => ({
      name: typeof entry === "string" ? entry : entry?.name,
      level: normalizeLevel(entry?.level) || "A",
      hot: !!entry?.hot,
      sourceIndex: index,
      source: "augmentDetailRecommend",
    }))
    .filter((entry) => entry.name);
}

function getAugmentCombinationHeroRows(name) {
  const rows = [];
  const best = new Map();
  safeArray(state.data?.combos?.data || state.data?.combos).forEach((combo, comboIndex) => {
    const hasAugment = safeArray(combo?.augments).some((entry) => (typeof entry === "string" ? entry : entry?.name) === name);
    if (!hasAugment) return;
    safeArray(combo?.combinations).forEach((row, rowIndex) => {
      const level = normalizeLevel(row?.level || combo?.level) || "A";
      const weight = BUILD_LEVEL_WEIGHT[String(level).toUpperCase()] || 0;
      safeArray(row?.heros).forEach((heroName, heroIndex) => {
        if (!heroName) return;
        const old = best.get(heroName);
        const sourceIndex = comboIndex * 10000 + rowIndex * 100 + heroIndex;
        if (!old || weight > old.weight || (weight === old.weight && sourceIndex < old.sourceIndex)) {
          best.set(heroName, {
            name: heroName,
            level,
            hot: false,
            weight,
            sourceIndex,
            comboName: combo?.name || "",
            source: "augmentCombination",
          });
        }
      });
    });
  });
  best.forEach((value) => rows.push(value));
  return rows.sort((a, b) => (a.sourceIndex || 0) - (b.sourceIndex || 0));
}

function getAugmentRelationHeroRows(name) {
  return getAugmentRelatedHeroEffects(name).map((entry, index) => ({
    name: entry.heroName,
    level: entry.type === "trap" ? "B" : "A",
    hot: false,
    relationType: entry.type,
    sourceIndex: index,
    source: "heroAugmentRelation",
  }));
}

function getOfficialAugmentHeroRows(name) {
  // 严格复刻小程序 pages/augment-detail 的 heroList 生成逻辑。
  // 1) getAllHeroCombinations() 从 admin 构筑里，包含当前海克斯的英雄取最高 level。
  // 2) getAugmentDetail(name).augmentCombinations 里的 heros 只补英雄，level 为空。
  // 3) Object.keys(p) 后按 level 权重稳定排序。不混主页 recommend / 子包 recommendHeroes / 投稿数据。
  const levelWeightMap = { SSS: 5, SS: 4, S: 3, A: 2, B: 1, unknow: 0, UNKNOW: 0, UNKNOWN: 0, "": 0 };
  const heroIndex = state.data?.heroesIndex?.data || {};
  const p = {};
  const normalizeOfficialLevel = (level) => {
    const normalized = normalizeLevel(level);
    return normalized || "";
  };
  const augmentEntryName = (entry) => (typeof entry === "string" ? entry : entry?.name);

  safeArray(state.data?.cloudAdminCombinationDoc?.list).forEach((heroDoc) => {
    const heroName = heroDoc?.title || heroDoc?.name;
    if (!heroName) return;
    safeArray(heroDoc?.combinations).forEach((build) => {
      const matched = safeArray(build?.augments).find((entry) => augmentEntryName(entry) === name);
      if (!matched) return;
      const level = normalizeOfficialLevel(build?.level) || "B";
      const oldLevel = p[heroName];
      if (!oldLevel || (levelWeightMap[level] || 0) > (levelWeightMap[oldLevel] || 0)) {
        p[heroName] = level;
      }
    });
  });

  safeArray(state.data?.combos?.data || state.data?.combos).forEach((combo) => {
    const hasAugment = safeArray(combo?.augments).some((entry) => augmentEntryName(entry) === name);
    if (!hasAugment) return;
    safeArray(combo?.combinations).forEach((row) => {
      safeArray(row?.heros).forEach((heroName) => {
        const oldLevel = p[heroName];
        const level = "";
        if (!oldLevel || (levelWeightMap[level] || 0) > (levelWeightMap[oldLevel] || 0)) {
          p[heroName] = level;
        }
      });
    });
  });

  return Object.keys(p)
    .map((heroName) => {
      const hero = heroIndex[heroName] || getHero(heroName) || null;
      if (!hero) return null;
      const level = p[heroName] || "";
      return {
        ...hero,
        name: heroName,
        avatar: hero.avatar || "",
        level,
        topLevel: level,
        recommendLevel: level,
        topLevelClass: level ? "level-" + level.toLowerCase() : "level-unknow",
        buildName: "",
        matchedCore: false,
        hot: false,
        weight: levelWeightMap[level] || 0,
        source: "officialAugmentDetail",
      };
    })
    .filter((hero) => hero !== null)
    .sort((a, b) => (levelWeightMap[b.topLevel] || 0) - (levelWeightMap[a.topLevel] || 0));
}

function mergeAugmentHeroRows(lists, name) {
  const bestBuildByHero = getBestAugmentBuildByHero(name);
  const map = new Map();
  const addRow = (entry, fallbackIndex = 0) => {
    const heroName = typeof entry === "string" ? entry : entry?.name;
    if (!heroName) return;
    const hero = getHero(heroName) || {};
    const best = bestBuildByHero.get(heroName) || {};
    const entryLevel = normalizeLevel(entry?.level) || "A";
    const entryWeight = BUILD_LEVEL_WEIGHT[String(entryLevel).toUpperCase()] || 0;
    const bestWeight = best.weight || 0;
    const level = bestWeight > entryWeight ? (best.level || entryLevel) : entryLevel;
    const weight = Math.max(bestWeight, entryWeight);
    const next = {
      name: heroName,
      avatar: hero.avatar || "",
      level,
      recommendLevel: entryLevel,
      buildName: best.buildName || "",
      matchedCore: !!best.matchedCore,
      hot: !!entry?.hot,
      weight,
      relationType: entry?.relationType || "",
      source: entry?.source || "",
      sourceIndex: entry?.sourceIndex ?? fallbackIndex,
    };
    const old = map.get(heroName);
    if (!old || next.weight > old.weight || (next.weight === old.weight && next.sourceIndex < old.sourceIndex)) {
      map.set(heroName, next);
    }
  };
  lists.flat().forEach(addRow);
  return [...map.values()].sort((a, b) => {
    if (b.weight !== a.weight) return b.weight - a.weight;
    if (a.hot !== b.hot) return a.hot ? -1 : 1;
    if (!!b.matchedCore !== !!a.matchedCore) return b.matchedCore ? 1 : -1;
    return (a.sourceIndex || 0) - (b.sourceIndex || 0);
  });
}

function getAugmentCompatibleHeroes(name) {
  // info 页“适配英雄”严格等于小程序 heroList；不再混 recommendHeroes / 反查 / 用户投稿。
  return getOfficialAugmentHeroRows(name);
}

function renderAugDetailHeroGrid(name) {
  const heroes = getAugmentCompatibleHeroes(name);
  if (!heroes.length) return `<div class="empty-state">暂无适配英雄数据</div>`;
  return `
    <div class="aug-detail-hero-grid">
      ${heroes.map((hero) => {
        const level = hero.level || hero.topLevel || "";
        return `
        <button class="aug-detail-hero-card" type="button" ${hero.buildName ? `data-open-hero-build="${escapeHtml(hero.name)}" data-build-name="${escapeHtml(hero.buildName)}"` : `data-open-hero="${escapeHtml(hero.name)}"`}>
          ${level ? `<span class="level-tag ${String(level).toLowerCase()}">${escapeHtml(level)}</span>` : ""}
          <img src="${hero.avatar || ""}" alt="${escapeHtml(hero.name)}" />
          <b>${escapeHtml(hero.name)}</b>
        </button>
      `}).join("")}
    </div>
  `;
}

function renderAugDetailItemGroup(title, names, kind = "normal") {
  const unique = [...new Set(safeArray(names).map((item) => item?.name || item).filter(Boolean))];
  if (!unique.length) return "";
  return `
    <div class="aug-detail-related-items ${kind}">
      <div class="aug-detail-mini-title">${title}</div>
      <div class="aug-detail-item-row">
        ${unique.map((itemName) => {
          const item = getItem(itemName) || {};
          return `<button class="aug-detail-item-chip ${kind}" type="button" data-open-item="${escapeHtml(itemName)}"><img src="${item.icon || itemIcon(itemName)}" alt=""><span>${escapeHtml(itemName)}</span></button>`;
        }).join("")}
      </div>
    </div>
  `;
}

function renderAugDetailItemsBlock(augment) {
  return [
    renderAugDetailItemGroup("陷阱装备", augment.trapItems, "trap"),
    renderAugDetailItemGroup("🔗 关联装备", augment.items, "normal"),
    renderAugDetailItemGroup("特殊装备", augment.specialItems, "special"),
  ].filter(Boolean).join("");
}

function renderAugmentDetailHeaderOfficial(augment) {
  const rarity = augment.rarity || "gold";
  return `
    <div class="augment-detail-header-official">
      <div class="aug-detail-icon-wrap border-${rarity} ${augment.isDeleted ? "is-deleted" : ""}">
        <img class="aug-detail-icon" src="${augment.icon || augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
      </div>
      <div class="aug-detail-head-info">
        <div class="aug-detail-name-row">
          <h1 class="text-${rarity} ${augment.isDeleted ? "text-deleted" : ""}">${escapeHtml(augment.name)}</h1>
          <button class="aug-detail-fav ${isAugmentFavorite(augment.name) ? "is-active" : ""}" type="button" data-toggle-favorite-augment="${escapeHtml(augment.name)}">${isAugmentFavorite(augment.name) ? "★" : "☆"}</button>
        </div>
        <div class="aug-detail-tags">
          <span class="aug-detail-tag tag-${rarity}">${rarityZh(rarity)}</span>
          ${augment.isDeleted ? `<span class="aug-detail-tag tag-deleted">🚫疑似删除</span>` : ""}
        </div>
      </div>
    </div>
  `;
}

function renderAugmentDetailTabsOfficial(active, version) {
  return `
    <div class="aug-detail-tabs glass-panel">
      ${AUGMENT_DETAIL_TABS.map(([key, label]) => `
        <button class="aug-detail-tab ${active === key ? "active" : ""}" type="button" data-open-augment-detail-tab="${key}" data-augment-name="${escapeHtml(state.miniPayload?.name || "")}">
          <span>${label}</span>
          ${key === "changelog" && version ? `<em>${escapeHtml(version)}</em>` : ""}
          <i></i>
        </button>
      `).join("")}
    </div>
  `;
}

function renderAugmentInfoPane(augment) {
  const heroes = getAugmentCompatibleHeroes(augment.name);
  return `
    <div class="aug-detail-pane animate-in">
      <section class="glass-panel aug-effect-panel">
        <div class="aug-detail-section-title"><span>◆</span> 效果说明</div>
        <div class="aug-detail-desc">${formatDesc(augment.description || "暂无描述")}</div>
        ${renderAugDetailItemsBlock(augment)}
        ${augment.tips ? `<div class="aug-detail-tips"><b>💡</b><span>${formatDesc(augment.tips)}</span></div>` : ""}
      </section>
      <section class="glass-panel aug-heroes-panel">
        <div class="aug-detail-section-title"><span>◆</span> 适配英雄 (${heroes.length})</div>
        ${renderAugDetailHeroGrid(augment.name)}
      </section>
    </div>
  `;
}

function renderBuildAugmentsForDetail(build, currentName) {
  const parts = splitBuildAugments(build);
  const renderGroup = (list, label, strong) => `
    <div class="aug-plan-aug-group ${strong ? "core" : "backup"}">
      <label>${label}</label>
      <div>${safeArray(list).map((item) => {
        const itemName = item.name || item;
        const aug = getAugment(itemName) || {};
        return `<button class="aug-plan-mini-aug ${itemName === currentName ? "current" : ""}" type="button" data-open-augment="${escapeHtml(itemName)}"><img src="${aug.icon || augmentIcon(itemName)}" alt=""><span>${escapeHtml(itemName)}</span></button>`;
      }).join("") || `<span class="desc">暂无</span>`}</div>
    </div>
  `;
  return `${renderGroup(parts.core, "核心", true)}${parts.backup.length ? renderGroup(parts.backup, "备选", false) : ""}`;
}

function renderBuildItemsForDetail(build) {
  const items = safeArray(build.items).map((item) => typeof item === "string" ? { name: item } : item).filter((item) => item?.name);
  if (!items.length) return "";
  return `
    <div class="aug-plan-item-group">
      <label>核心</label>
      <div>
        ${items.slice(0, 8).map((item) => `<button class="aug-plan-item" type="button" data-open-item="${escapeHtml(item.name)}"><img src="${itemIcon(item.name)}" alt=""><span>${escapeHtml(item.name)}</span></button>`).join("")}
      </div>
    </div>
  `;
}

function renderComboAugmentsForDetail(combo, currentName) {
  const augments = safeArray(combo?.augments).filter((item) => item?.name || typeof item === "string")
    .map((item) => typeof item === "string" ? { name: item, core: false } : item);
  const core = augments.filter((item) => item.core || item.name === currentName);
  const backup = augments.filter((item) => !(item.core || item.name === currentName));
  const render = (list, label, strong) => `
    <div class="aug-plan-aug-group ${strong ? "core" : "backup"}">
      <label>${label}</label>
      <div>${safeArray(list).map((item) => {
        const itemName = item.name || item;
        const aug = getAugment(itemName) || {};
        return `<button class="aug-plan-mini-aug ${itemName === currentName ? "current" : ""}" type="button" data-open-augment="${escapeHtml(itemName)}"><img src="${aug.icon || augmentIcon(itemName)}" alt=""><span>${escapeHtml(itemName)}</span></button>`;
      }).join("") || `<span class="desc">暂无</span>`}</div>
    </div>
  `;
  return `${render(core.length ? core : augments.slice(0, 1), "核心", true)}${backup.length ? render(backup, "备选", false) : ""}`;
}

function renderComboItemsForDetail(row) {
  const items = safeArray(row?.items).map((item) => typeof item === "string" ? { name: item } : item).filter((item) => item?.name);
  if (!items.length) return "";
  return `
    <div class="aug-plan-item-group">
      <label>核心装备</label>
      <div>
        ${items.slice(0, 10).map((item) => `<button class="aug-plan-item" type="button" data-open-item="${escapeHtml(item.name)}"><img src="${itemIcon(item.name)}" alt=""><span>${escapeHtml(item.name)}</span></button>`).join("")}
      </div>
    </div>
  `;
}

function renderAugmentUniversalComboPlans(name) {
  const combos = getAugmentUniversalCombos(name);
  if (!combos.length) return "";
  return `
    <div class="aug-detail-section-headline combo-headline"><span>◆</span> 通用搭配方案</div>
    ${combos.map((combo) => {
      const rows = safeArray(combo.combinations);
      return `
        <section class="glass-panel aug-plan-card aug-combo-plan-card" data-open-combo="${escapeHtml(combo.name)}">
          <div class="aug-plan-corner">通用搭配</div>
          <div class="aug-combo-plan-title-row">
            <h3>${escapeHtml(combo.name || "通用搭配方案")}</h3>
          </div>
          ${combo.description ? `<div class="aug-plan-desc">${formatDesc(combo.description)}</div>` : ""}
          <div class="aug-plan-blocks">
            ${renderComboAugmentsForDetail(combo, name)}
          </div>
          ${rows.length ? `
            <div class="aug-combo-row-list">
              ${rows.map((row) => `
                <div class="aug-combo-build-row">
                  <div class="aug-combo-build-name">${escapeHtml(row.name || combo.name || "出装方案")}</div>
                  ${row.description ? `<div class="aug-plan-desc small">${formatDesc(row.description)}</div>` : ""}
                  <div class="aug-plan-blocks">
                    ${safeArray(row.augments).length ? renderComboAugmentsForDetail({ augments: row.augments }, name) : ""}
                    ${renderComboItemsForDetail(row)}
                  </div>
                </div>
              `).join("")}
            </div>
          ` : ""}
          <button class="aug-plan-open" type="button" data-open-combo="${escapeHtml(combo.name)}">查看通用搭配</button>
        </section>
      `;
    }).join("")}
  `;
}

function renderAugmentHeroPane(augment) {
  const builds = getAugmentMatchedHeroBuilds(augment.name);
  return `
    <div class="aug-detail-pane animate-in">
      <div class="aug-detail-section-headline"><span>◆</span> 核心方案推荐 (${builds.length})</div>
      ${builds.length ? builds.map((build) => `
        <section class="glass-panel aug-plan-card ${build.matchedCore ? "is-core" : ""}">
          <div class="aug-plan-corner">${build.matchedCore ? "核心方案" : "适配方案"}</div>
          <div class="aug-plan-title-row">
            <img src="${build.heroAvatar || getHero(build.heroName)?.avatar || ""}" alt="${escapeHtml(build.heroName)}" />
            <span class="level-tag ${String(build.level || "A").toLowerCase()}">${escapeHtml(build.level || "A")}</span>
            <h3>${escapeHtml(build.name || `${build.heroName}方案`)}</h3>
          </div>
          ${(build.description || build.desc || build.tips) ? `<div class="aug-plan-desc">${formatDesc(build.description || build.desc || build.tips || "")}</div>` : ""}
          <div class="aug-plan-blocks">
            ${renderBuildAugmentsForDetail(build, augment.name)}
            ${renderBuildItemsForDetail(build)}
          </div>
          <button class="aug-plan-open" type="button" data-open-hero-build="${escapeHtml(build.heroName)}" data-build-name="${escapeHtml(build.name || "")}">查看英雄方案</button>
        </section>
      `).join("") : `<section class="glass-panel"><div class="empty-state">暂无英雄方案数据</div></section>`}
      ${renderAugmentUniversalComboPlans(augment.name)}
    </div>
  `;
}

function renderAugmentRelationPane(augment) {
  const rows = getAugmentRelatedHeroEffects(augment.name);
  return `
    <div class="aug-detail-pane animate-in">
      <section class="glass-panel">
        <div class="aug-detail-section-title"><span>◆</span> 英雄联动效果 (${rows.length})</div>
        <div class="aug-relation-list">
          ${rows.length ? rows.map((item) => `
            <button class="aug-relation-row ${item.type}" type="button" data-open-hero="${escapeHtml(item.heroName)}">
              <img src="${item.heroAvatar || getHero(item.heroName)?.avatar || ""}" alt="${escapeHtml(item.heroName)}" />
              <div><b>${escapeHtml(item.heroName)}</b><p>${formatDesc(item.reason || (item.type === "trap" ? "该英雄使用时需要避坑" : "该英雄可触发特殊收益"))}</p></div>
              <span>${item.type === "trap" ? "避坑" : "作者：cgUIQtM"}</span>
            </button>
          `).join("") : `<div class="empty-state">暂无联动效果</div>`}
        </div>
      </section>
    </div>
  `;
}

function renderAugmentChangelogPane(augment) {
  const changes = [
    ...safeArray(augment.changes).map((item) => ({ ...item, type: "改动" })),
    ...safeArray(augment.bugFixes).map((item) => ({ ...item, type: "修复" })),
  ];
  return `
    <div class="aug-detail-pane animate-in">
      <section class="glass-panel aug-change-panel">
        <div class="aug-detail-section-title"><span>◆</span> 改动与修复</div>
        <div class="aug-change-list">
          ${changes.length ? changes.map((item) => `
            <div class="aug-change-item">
              <div class="aug-change-meta">
                <span class="aug-change-type ${item.type === "修复" ? "fix" : "change"}">${escapeHtml(item.type)}</span>
                <b>${escapeHtml(item.version || "-")}</b>
                <em>相关: ${escapeHtml(augment.name)}</em>
              </div>
              <div class="aug-change-desc">${formatDesc(item.changesHtml || item.description || item.desc || "暂无说明")}</div>
            </div>
          `).join("") : `<div class="empty-state">暂无改动记录</div>`}
        </div>
      </section>
    </div>
  `;
}

function renderMiniAugmentDetailPage() {
  const name = state.miniPayload?.name || "";
  const augment = getAugment(name);
  if (!augment) return `${miniRouteLabel("augmentDetail")}<div class="empty">未找到海克斯数据：${escapeHtml(name)}</div>`;
  const active = normalizeAugmentDetailTab(state.miniPayload?.tab || "info");
  const changeVersion = safeArray(augment.bugFixes)[0]?.version || safeArray(augment.changes)[0]?.version || safeArray(augment.version)[0] || "";
  const pane = active === "hero"
    ? renderAugmentHeroPane(augment)
    : active === "relation"
      ? renderAugmentRelationPane(augment)
      : active === "changelog"
        ? renderAugmentChangelogPane(augment)
        : renderAugmentInfoPane(augment);
  return `
    ${miniRouteLabel("augmentDetail")}
    <div class="wx-augment-detail-official">
      ${renderAugmentDetailHeaderOfficial(augment)}
      <div class="aug-detail-content-area">
        ${renderAugmentDetailTabsOfficial(active, changeVersion)}
        ${pane}
      </div>
    </div>
  `;
}

function renderMiniItemDetailPage() {
  const name = state.miniPayload?.name || "";
  return `${miniRouteLabel("itemDetail")}${renderItemDetailContent(name)}`;
}

function renderMiniAugmentComboDetailPage() {
  const name = state.miniPayload?.name || "通用搭配方案";
  const combo = safeArray(state.data.combos?.data || state.data.combos).find((x)=>x.name===name || x.title===name) || safeArray(state.data.combos?.data || state.data.combos)[0] || {};
  const detail = renderComboDetailContent(combo.name || combo.title || name, state.miniPayload || {});
  return `${miniRouteLabel("augmentComboDetail")}${detail?.outerHTML || miniCard("通用搭配方案详情", `<h3>${escapeHtml(name)}</h3><p>${escapeHtml(combo.description || "暂无详情")}</p>`)}`;
}

function renderMiniItemCategoryDetailPage() {
  const name = state.miniPayload?.name || "";
  const categories = getItemCategories();
  const list = name ? categories.filter((entry) => entry.name === name) : categories;
  if (list.length) {
    return miniCard(name || "流派出装推荐", `
      ${miniRouteLabel("itemCategoryDetail")}
      <div class="official-item-category-list mini-item-category-list">${list.map((category) => renderItemCategorySection(category)).join("")}</div>
    `);
  }
  const items = state.data.items.slice(0, 48);
  return miniCard("流派出装推荐", `
    ${miniRouteLabel("itemCategoryDetail")}
    <div class="mini-item-grid">${items.map((item)=>`<div data-open-item="${escapeHtml(item.name)}"><img src="${item.icon || ""}"/><span>${escapeHtml(item.name)}</span></div>`).join("")}</div>
  `);
}

function renderMiniGameSelectionPage() {
  const heroName = state.miniPayload?.hero || state.miniPayload?.name || state.selectedHero || "";
  const hero = getHero(heroName) || state.data.heroes[0];
  return `
    ${miniCard("选择模拟器", `
      ${miniRouteLabel("gameSelection")}
      <div class="wx-game-hero">${miniHeroTiny(hero)}<div><b>${escapeHtml(hero?.name || "随机英雄")}</b><span>选择要进入的模拟玩法</span></div></div>
      <div class="mini-game-grid"><button type="button" data-open-mini="game" data-name="${escapeHtml(hero?.name || "")}">海克斯大乱斗模拟器</button><button type="button" data-open-mini="gameGold">天帝模拟器</button></div>
    `)}
    ${miniCard("称号", `<div class="mini-chip-row">${Object.entries(state.data.achievementTitles || {}).flatMap(([k,v])=>safeArray(v).slice(0,3).map((x)=>`<span class="mini-chip">${escapeHtml(x.title || k)}</span>`)).slice(0,24).join("")}</div>`)}`;
}

function renderMiniGoldSimulatorPage() {
  const seed = Number(state.discoverShuffleSeed || 0);
  const score = 128 + (seed * 37) % 871;
  const titles = Object.entries(state.data.achievementTitles || {}).flatMap(([k,v])=>safeArray(v).map((x)=>x.title || k));
  const title = titles[seed % Math.max(1, titles.length)] || "天选之人";
  return miniCard("天帝模拟器", `
    ${miniRouteLabel("gameGold")}
    <div class="gold-sim"><div class="gold-orb">金币</div><p>抽取金币、积累积分、解锁称号</p><div class="mini-stat-grid"><div><b>${score}</b><span>金币</span></div><div><b>${escapeHtml(title)}</b><span>称号</span></div></div><button class="mini-primary" type="button" data-mini-action="gold-draw">模拟一次</button></div>
  `);
}

function renderMiniGamePage() {
  const seed = Number(state.discoverShuffleSeed || 0);
  const hero = getHero(state.miniPayload?.name || state.miniPayload?.hero || state.selectedHero) || state.data.heroes[seed % Math.max(1, state.data.heroes.length)];
  const augments = state.data.augments.slice(seed, seed + 12).concat(state.data.augments.slice(0, Math.max(0, seed + 12 - state.data.augments.length))).slice(0,12);
  const picked = augments.slice(0,3);
  return miniCard("海克斯大乱斗模拟器", `
    ${miniRouteLabel("game")}
    <div class="mini-sim-board">
      <div class="wx-game-hero">${miniHeroTiny(hero)}<div><b>${escapeHtml(hero?.name || "随机英雄")}</b><span>当前模拟英雄</span></div></div>
      <div class="mini-slots"><span>${escapeHtml(hero?.name || "英雄")}</span>${picked.map((a)=>`<span>${escapeHtml(a.name)}</span>`).join("")}</div>
      <div class="mini-item-grid">${augments.map((a)=>`<div data-open-augment="${escapeHtml(a.name)}"><img src="${a.icon || ""}"/><span>${escapeHtml(a.name)}</span></div>`).join("")}</div>
      <div class="wx-center"><button class="mini-primary" type="button" data-mini-action="start-game">开始模拟</button></div>
    </div>
  `);
}

function renderOfficialHeroHeader(hero) {
  const aliases = getHeroPrimaryAliases(hero);
  const positions = safeArray(hero.position).slice(0, 2).filter(Boolean);
  const changeCount = getHeroChangeCount(hero);
  return `
    <div class="official-hero-top">
      <div class="official-avatar-wrap">
        <img class="official-hero-avatar" src="${hero.avatar}" alt="${escapeHtml(hero.name)}" />
        <button class="official-skill-btn" id="open-skills-btn" type="button">查看技能</button>
      </div>
      <div class="official-hero-info">
        <div class="official-name-row">
          <h2>${escapeHtml(hero.name)}</h2>
          <div class="official-alias-row">
            ${aliases.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
          </div>
        </div>
        <div class="official-mini-tags hero-log-row">
          <button class="official-change-btn" type="button" data-open-hero-aram data-hero-name="${escapeHtml(hero.name)}">🎞 改动日志 (${changeCount})</button>
        </div>
      </div>
    </div>
  `;
}

function renderOfficialHeroTabs() {
  return `
    <div class="official-tabs">
      ${[
        ["builds", "构建方案"],
        ["recommend", "推荐海克斯"],
        ["normal", "常规玩法"],
        ["helper", "对局助手"],
      ].map(([key, label]) => `<button class="official-tab ${state.heroTab === key ? "active" : ""}" type="button" data-htab="${key}">${label}</button>`).join("")}
    </div>
  `;
}

function splitBuildAugments(build) {
  const augments = safeArray(build?.augments).filter((item) => item?.name || typeof item === "string")
    .map((item) => typeof item === "string" ? { name: item, core: false } : item);
  let core = augments.filter((item) => item.core);
  let backup = augments.filter((item) => !item.core);
  if (!core.length && augments.length) {
    core = augments.slice(0, 1);
    backup = augments.slice(1);
  }
  return { core, backup };
}

function renderOfficialAugmentBox(list, label, strong = false) {
  return `
    <div class="official-aug-box ${strong ? "core" : "backup"}">
      <div class="official-box-label">${label}</div>
      <div class="official-aug-list">
        ${safeArray(list).map((augment) => `
          <div class="official-aug-chip" data-open-augment="${escapeHtml(augment.name)}">
            <img src="${augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
            <span>${escapeHtml(augment.name)}</span>
          </div>
        `).join("") || '<span class="desc">暂无</span>'}
      </div>
    </div>
  `;
}

function renderOfficialItemStrip(build) {
  const items = safeArray(build?.items).filter((item) => item?.name || typeof item === "string")
    .map((item) => typeof item === "string" ? { name: item } : item);
  return `
    <div class="official-item-strip">
      ${items.map((item, index) => `
        <div class="official-item-chip" data-open-item="${escapeHtml(item.name)}">
          <img src="${itemIcon(item.name)}" alt="${escapeHtml(item.name)}" />
          <span class="official-item-index">${index + 1}</span>
          <span class="official-item-name">${escapeHtml(item.name)}</span>
        </div>
      `).join("") || '<span class="desc">未填写装备</span>'}
    </div>
  `;
}

function renderOfficialBuildFullAugments(augments) {
  const rows = [...safeArray(augments.core), ...safeArray(augments.backup)];
  if (!rows.length) return "";
  return `
    <div class="official-full-section">
      <div class="official-full-label">关键海克斯</div>
      <div class="official-full-entity-grid augments">
        ${rows.map((augment) => `
          <button class="official-full-entity augment ${augment.core ? "is-core" : ""}" type="button" data-open-augment="${escapeHtml(augment.name)}">
            <img src="${augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
            <span>
              <b>${escapeHtml(augment.name)}</b>
              ${augment.reason ? `<em>${escapeHtml(augment.reason)}</em>` : ""}
            </span>
            ${augment.core ? `<i>核心</i>` : ""}
          </button>
        `).join("")}
      </div>
    </div>
  `;
}

function renderOfficialBuildFullItems(build) {
  const items = safeArray(build?.items)
    .filter((item) => item?.name || typeof item === "string")
    .map((item) => typeof item === "string" ? { name: item, reason: "", core: false } : item);
  if (!items.length) return "";
  return `
    <div class="official-full-section">
      <div class="official-full-label">核心装备</div>
      <div class="official-full-entity-grid items">
        ${items.map((item, index) => `
          <button class="official-full-entity item ${item.core ? "is-core" : ""}" type="button" data-open-item="${escapeHtml(item.name)}">
            <img src="${itemIcon(item.name)}" alt="${escapeHtml(item.name)}" />
            <span>
              <b>${escapeHtml(item.name)}</b>
              ${item.reason ? `<em>${escapeHtml(item.reason)}</em>` : ""}
            </span>
            <i>${index + 1}</i>
          </button>
        `).join("")}
      </div>
    </div>
  `;
}

function renderOfficialBuildCard(build, hero) {
  const isUniversal = !!build.isUniversal;
  const level = normalizeLevel(build.level) || "A";
  const augments = splitBuildAugments(build);
  const forge = safeArray(build.forge).filter(Boolean);
  const title = build.name || (isUniversal ? "通用搭配方案" : "未命名构筑");
  const detailButton = isUniversal
    ? `<button class="official-detail-btn" type="button" data-open-combo="${escapeHtml(title)}" data-hero-name="${escapeHtml(hero.name)}">查看详情 &gt;</button>`
    : `<button class="official-detail-btn" type="button" data-open-build-detail data-hero-name="${escapeHtml(build.heroName || hero.name)}" data-build-name="${escapeHtml(title)}">查看详情 &gt;</button>`;
  const buildKey = getBuildHiddenKey({ ...build, heroName: build.heroName || hero.name, name: title });
  const hidden = isBuildHidden({ ...build, heroName: build.heroName || hero.name, name: title });
  const cardClass = `official-build-card ${state.buildCompactMode ? "is-compact" : "is-full"} ${isUniversal ? "is-universal" : ""} ${hidden ? "is-hidden-by-config" : ""} ${state.highlightBuildName && state.highlightBuildName === title ? "build-card-highlight" : ""}`;

  if (state.buildCompactMode) {
    return `
      <div class="${cardClass}" data-build-key="${escapeHtml(buildKey)}">
        <div class="official-build-head">
          <div class="official-build-title-left">
            ${isUniversal ? `<span class="level-tag universal">通用</span>` : `<span class="level-tag ${level.toLowerCase()}">${level}</span>`}
            <div class="official-build-title">${escapeHtml(title)}</div>
          </div>
          ${detailButton}
        </div>
        ${forge.length ? `<div class="official-forge-line">锻体：${forge.map((item) => `<span>${escapeHtml(item)}</span>`).join('<em>&gt;</em>')}</div>` : ""}
        ${build.desc || build.description ? `<div class="official-build-desc">${formatDesc(build.desc || build.description || "")}</div>` : ""}
        <div class="official-aug-row">
          ${renderOfficialAugmentBox(augments.core, "核心", true)}
          ${renderOfficialAugmentBox(augments.backup, "备选", false)}
        </div>
        ${renderOfficialItemStrip(build)}
      </div>
    `;
  }

  return `
    <div class="${cardClass}" data-build-key="${escapeHtml(buildKey)}">
      <div class="official-build-head">
        <div class="official-build-title-left">
          ${isUniversal ? `<span class="level-tag universal">通用</span>` : `<span class="level-tag ${level.toLowerCase()}">${level}</span>`}
          <div class="official-build-title">${escapeHtml(title)}</div>
        </div>
        ${detailButton}
      </div>
      ${build.desc || build.description ? `<div class="official-full-desc">${formatDesc(build.desc || build.description || "")}</div>` : ""}
      ${build.tips ? `<div class="official-full-tip"><b>💡</b><span>${formatDesc(build.tips)}</span></div>` : ""}
      ${forge.length ? `<div class="official-forge-line official-full-forge">锻体：${forge.map((item) => `<span>${escapeHtml(item)}</span>`).join('<em>&gt;</em>')}</div>` : ""}
      ${renderOfficialBuildFullAugments(augments)}
      ${renderOfficialBuildFullItems(build)}
    </div>
  `;
}

function findHeroBuild(heroName, buildName) {
  const list = state.data?.latestBuildsByHero?.[heroName] || [];
  return list.find((build) => build.name === buildName) || null;
}

function renderBuildDetailAugmentList(title, list, emptyText = "暂无") {
  const rows = safeArray(list);
  return `
    <div class="official-build-detail-section">
      <div class="official-build-detail-label">${escapeHtml(title)}</div>
      <div class="official-build-detail-grid augment-grid">
        ${rows.map((augment) => `
          <button class="official-build-detail-entity augment" type="button" data-open-augment="${escapeHtml(augment.name)}">
            <img src="${augmentIcon(augment.name)}" alt="${escapeHtml(augment.name)}" />
            <b>${escapeHtml(augment.name)}</b>
          </button>
        `).join("") || `<div class="empty-state">${escapeHtml(emptyText)}</div>`}
      </div>
    </div>
  `;
}

function renderBuildDetailItemList(build) {
  const rows = safeArray(build?.items)
    .filter((item) => item?.name || typeof item === "string")
    .map((item) => typeof item === "string" ? { name: item, reason: "", core: false } : item);
  return `
    <div class="official-build-detail-section">
      <div class="official-build-detail-label">推荐装备</div>
      <div class="official-build-detail-grid item-grid">
        ${rows.map((item) => `
          <button class="official-build-detail-entity item" type="button" data-open-item="${escapeHtml(item.name)}">
            <img src="${itemIcon(item.name)}" alt="${escapeHtml(item.name)}" />
            <span><b>${escapeHtml(item.name)}</b>${item.reason ? `<em>${escapeHtml(item.reason)}</em>` : ""}</span>
          </button>
        `).join("") || '<div class="empty-state">暂无推荐装备</div>'}
      </div>
    </div>
  `;
}

function renderBuildDetailContent(heroName, buildName) {
  const hero = getHero(heroName) || getHero(state.selectedHero);
  const build = findHeroBuild(hero?.name || heroName, buildName);
  if (!build || !hero) return '<div class="empty">未找到构筑详情</div>';
  const augments = splitBuildAugments(build);
  const level = normalizeLevel(build.level) || "A";
  return `
    <div class="official-build-detail-content">
      <div class="official-build-detail-head">
        <span class="level-tag ${level.toLowerCase()}">${level}</span>
        <h3>${escapeHtml(build.name || "未命名构筑")}</h3>
      </div>
      ${build.description || build.desc ? `<div class="official-build-detail-desc">${formatDesc(build.description || build.desc || "")}</div>` : ""}
      ${build.tips ? `<div class="official-build-detail-tip"><b>💡</b><span>${formatDesc(build.tips)}</span></div>` : ""}
      ${renderBuildDetailAugmentList("核心海克斯", augments.core)}
      ${renderBuildDetailAugmentList("备选海克斯", augments.backup)}
      ${renderBuildDetailItemList(build)}
      ${build.origin ? `<button class="official-build-detail-origin" type="button" data-open-article="${escapeHtml(build.origin)}">查看玩法来源 &gt;</button>` : ""}
    </div>
  `;
}

function renderBuildConfigContent(heroName) {
  const hero = getHero(heroName) || getHero(state.selectedHero);
  if (!hero) return '<div class="empty">未找到英雄数据</div>';
  const rec = getHeroRec(hero.name);
  const exclusiveBuilds = sortBuilds(state.data.latestBuildsByHero[hero.name] || []);
  const universalBuilds = getHeroUniversalCombinations(hero.name, rec);
  const allBuilds = [...exclusiveBuilds, ...universalBuilds];
  const hiddenCount = allBuilds.filter((build) => isBuildHidden(build)).length;
  const renderRow = (build, type = "exclusive") => {
    const hidden = isBuildHidden(build);
    const title = build.name || "未命名构筑";
    const tag = build.isUserCreate ? "用户投稿" : type === "universal" ? "通用" : "";
    return `
      <label class="build-config-row ${hidden ? "is-hidden" : ""}">
        <input type="checkbox" ${hidden ? "" : "checked"} data-toggle-build-hidden data-hero-name="${escapeHtml(hero.name)}" data-build-name="${escapeHtml(title)}" data-build-openid="${escapeHtml(build._openid || "")}" />
        <span>${escapeHtml(title)}</span>
        ${tag ? `<em>${escapeHtml(tag)}</em>` : ""}
      </label>
    `;
  };
  return `
    <div class="build-config-content official-build-config-content">
      <div class="build-config-switch-line">
        <div>
          <b>卡片紧凑模式</b>
          <span data-build-compact-text>${state.buildCompactMode ? "已开启" : "已关闭"}</span>
        </div>
        <button class="build-config-switch ${state.buildCompactMode ? "on" : ""}" type="button" data-toggle-build-compact aria-pressed="${state.buildCompactMode ? "true" : "false"}" aria-label="卡片紧凑模式"><i></i></button>
      </div>

      <div class="build-config-group-title">专属构建方案展示/隐藏</div>
      <div class="build-config-list">
        ${exclusiveBuilds.map((build) => renderRow(build, "exclusive")).join("") || '<div class="empty-state">暂无专属构建方案</div>'}
      </div>

      <div class="build-config-group-title">通用搭配方案展示/隐藏</div>
      <div class="build-config-list">
        ${universalBuilds.map((build) => renderRow(build, "universal")).join("") || '<div class="empty-state">暂无通用搭配方案</div>'}
      </div>

      <div class="build-config-bottom-line">
        <span>当前构筑 ${allBuilds.length} 套，已隐藏 ${hiddenCount} 套</span>
        ${hiddenCount ? `<button class="mini-action-btn" type="button" data-clear-hidden-builds="${escapeHtml(hero.name)}">恢复隐藏</button>` : ""}
      </div>
    </div>
  `;
}

function renderAramLogContent(heroName) {
  const hero = getHero(heroName) || getHero(state.selectedHero);
  if (!hero) return '<div class="empty">未找到英雄数据</div>';
  const entries = formatAramBuffEntries(hero.name);
  const exclusiveChanges = getHeroExclusiveChanges(hero.name);
  const recentChanges = safeArray(hero.changes);
  if (!entries.length && !exclusiveChanges.length && !recentChanges.length) return '<div class="empty">暂无改动数据</div>';
  return `
    <div class="aram-log-modal-content">
      ${entries.length ? `<div class="aram-buff-grid">${entries.map((entry) => `<div class="aram-buff-chip ${entry.positive ? "positive" : "negative"}"><span>${escapeHtml(entry.label)}</span><b>${escapeHtml(entry.value)}</b></div>`).join("")}</div>` : ""}
      ${exclusiveChanges.length ? `<div class="items-block"><div class="label">专属改动</div><div class="bullet-list">${exclusiveChanges.map((text) => `<div class="bullet-item">${escapeHtml(text)}</div>`).join("")}</div></div>` : ""}
      ${recentChanges.length ? `<div class="items-block"><div class="label">最近版本</div><div>${recentChanges.map((change) => `<div class="tip-box"><div class="badge-group"><span class="badge yellow">${escapeHtml(change.version || "-")}</span></div>${formatDesc(change.changesHtml || change.description || "")}</div>`).join("")}</div></div>` : ""}
    </div>
  `;
}

function renderHeroDetailPage() {
  const hero = getHero(state.selectedHero);
  if (!hero) {
    return el(`<div class="page"><div class="empty">未找到英雄数据</div></div>`);
  }

  const rec = getHeroRec(state.selectedHero);

  const page = el(`
    <div class="page official-hero-page">
      <button class="page-local-back hero-detail-back" type="button" data-page-back>‹</button>
      ${renderOfficialHeroHeader(hero)}
      ${renderOfficialHeroTabs()}
      <div class="hero-content" id="hero-content"></div>
    </div>
  `);

  page.querySelectorAll(".official-tab").forEach((tab) => {
    tab.onclick = () => {
      state.heroTab = tab.dataset.htab;
      markResetScrollOnNextRender();
      render();
    };
  });

  page.querySelector("#open-skills-btn")?.addEventListener("click", () => {
    openModal("skills", { heroName: hero.name });
  });

  const container = page.querySelector("#hero-content");
  if (state.heroTab === "builds") container.appendChild(renderHeroBuilds(hero));
  if (state.heroTab === "recommend") container.appendChild(renderHeroRecommendAugments(hero, rec));
  if (state.heroTab === "normal") container.appendChild(renderHeroNormalPlay(hero, rec));
  if (state.heroTab === "helper") container.appendChild(renderHeroHelper(hero, rec));
  bindInteractiveEntities(page);
  return page;
}

function renderHeroBuilds(hero) {
  const rec = getHeroRec(hero.name);
  const exclusiveAll = state.data.latestBuildsByHero[hero.name] || [];
  const universalAll = getHeroUniversalCombinations(hero.name, rec);
  const exclusiveBuilds = sortBuilds(exclusiveAll);
  const universalBuilds = universalAll;
  const wrapper = el(`<div class="official-builds-wrap ${state.buildCompactMode ? "is-compact" : ""}"></div>`);

  wrapper.appendChild(el(`
    <div class="official-section-title">
      <div><span class="official-diamond">◆</span> 核心构建方案(${hero.officialBuilds.length}+${hero.approvedBuilds.length})</div>
      <button class="official-config-btn" type="button" data-open-build-config data-hero-name="${escapeHtml(hero.name)}">配置 ⚙</button>
    </div>
  `));

  if (!exclusiveBuilds.length) {
    wrapper.appendChild(el(`<div class="official-build-card"><div class="empty">这个英雄暂时没有云端构筑</div></div>`));
  } else {
    exclusiveBuilds.forEach((build) => {
      wrapper.appendChild(el(renderOfficialBuildCard(build, hero)));
    });
  }

  if (universalBuilds.length) {
    wrapper.appendChild(el(`
      <div class="official-section-title official-universal-title">
        <div><span class="official-diamond">◆</span> 推荐通用搭配方案(${universalBuilds.length})</div>
      </div>
    `));
    universalBuilds.forEach((build) => {
      wrapper.appendChild(el(renderOfficialBuildCard(build, hero)));
    });
  }

  bindInteractiveEntities(wrapper);
  return wrapper;
}

function normalizeAugmentRarity(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (["prismatic", "gold", "silver"].includes(raw)) return raw;
  if (raw === "3" || raw.includes("棱彩") || raw.includes("彩")) return "prismatic";
  if (raw === "2" || raw.includes("金")) return "gold";
  if (raw === "1" || raw.includes("银")) return "silver";
  return "";
}

function getAugmentRarity(name) {
  return normalizeAugmentRarity(getAugment(name)?.rarity) || "gold";
}

function getHeroBuildAugmentMeta(heroName) {
  const meta = {
    coreLevel: new Map(),
    coreOrder: new Map(),
    anyBuildLevel: new Map(),
    buildSet: new Set(),
  };
  let order = 0;
  // 对齐小程序 loadData：推荐海克斯合并 core 时遍历 heroDetail.combinations 全部构筑。
  // 不只官方构筑；用户投稿里被标 core 的海克斯也会覆盖推荐页等级/核心标记。
  sortBuilds(safeArray(state.data?.latestBuildsByHero?.[heroName])).forEach((build) => {
    const buildLevel = normalizeLevel(build?.level) || "";
    const augments = safeArray(build?.augments);
    const hasExplicitCore = augments.some((raw) => typeof raw === "object" && !!raw?.core);
    // 旧用户投稿很多 augments 全是 core:false；小程序线上显示会把这类旧投稿的海克斯当作构筑核心参与推荐页标记。
    // 否则会漏掉截图里的「尤里卡 / 科学狂人 / 歌利亚巨人 / 秘术冲拳」这类核心标识。
    const legacyUserAllCore = !hasExplicitCore && (build?.source === "user" || build?.isUserCreate);
    augments.forEach((raw) => {
      const item = typeof raw === "string" ? { name: raw, core: false } : raw;
      const name = item?.name || "";
      if (!name) return;
      meta.buildSet.add(name);
      if (!meta.coreOrder.has(name)) meta.coreOrder.set(name, order++);
      const oldAny = meta.anyBuildLevel.get(name) || "";
      if (levelWeight(buildLevel) > levelWeight(oldAny)) meta.anyBuildLevel.set(name, buildLevel);
      if ((typeof raw === "object" && item.core) || legacyUserAllCore) {
        const old = meta.coreLevel.get(name) || "";
        if (levelWeight(buildLevel) > levelWeight(old)) meta.coreLevel.set(name, buildLevel);
      }
    });
  });
  return meta;
}

function normalizeRelationName(item) {
  return item?.name || (typeof item === "string" ? item : "");
}


function getLatestAugmentVersionTag(augment = {}) {
  const latest = safeArray(state.data?.versions)[0] || "";
  const versions = getAugmentChangeVersions(augment);
  if (latest && versions.includes(latest)) return latest;
  // 小程序只给当前最新版本的改动挂角标，历史 26.8/26.6 不显示在推荐卡片上。
  return "";
}

function getReverseHeroRecommendHit(augmentName, heroName) {
  const rows = safeArray(state.data?.augmentRecommendByAugment?.[augmentName]?.recommendHeroes);
  return rows.find((item) => item?.name === heroName) || null;
}

function getReverseHeroRecommendLevel(augmentName, heroName) {
  const hit = getReverseHeroRecommendHit(augmentName, heroName);
  return normalizeLevel(hit?.level) || "";
}

function getHeroReverseRecommendAugments(heroName) {
  return Object.entries(state.data?.augmentRecommendByAugment || {})
    .map(([name, value], index) => {
      const hit = safeArray(value?.recommendHeroes).find((item) => item?.name === heroName);
      if (!hit) return null;
      const level = normalizeLevel(hit.level) || "";
      // 反向表里空等级很多，空等级不全量塞进推荐页，避免所有英雄被撑爆；有等级/热门才作为推荐补池。
      if (!level && !hit.hot) return null;
      return { name, level, hot: !!hit.hot, sourceIndex: 7600 + index };
    })
    .filter(Boolean);
}

function getLinkedHigherRarityAugments(baseName) {
  const base = getAugment(baseName);
  if (!baseName || !base) return [];
  const baseRarity = normalizeAugmentRarity(base.rarity);
  return safeArray(state.data?.augments)
    .filter((augment) => {
      const name = augment?.name || "";
      if (!name || name === baseName) return false;
      if (normalizeAugmentRarity(augment.rarity) !== "prismatic") return false;
      if (baseRarity === "prismatic") return false;
      // 通用高阶关系：例如 循环往复 -> 无限循环往复。控制长度，避免普通包含词误补太多。
      return name.includes(baseName) && name.length <= baseName.length + 4;
    });
}

function getHeroRecommendRows(hero, rec) {
  const relation = getHeroRelations(hero.name);
  const specialSet = new Set(safeArray(relation.specialAugments).map(normalizeRelationName).filter(Boolean));
  const trapSet = new Set(safeArray(relation.trapAugments).map(normalizeRelationName).filter(Boolean));
  const buildMeta = getHeroBuildAugmentMeta(hero.name);
  const pool = new Map();

  // 严格对齐小程序源码 pages/hero-detail/app-service.js loadData 3442-3508。
  // 推荐海克斯 tab 只吃 recommendData.data.recommendAugments + 英雄构筑 core + special/trap 标记。
  // heroAugmentCombinations/rawAugmentPool 是“对局助手”池子，不参与推荐海克斯 tab。
  safeArray(rec?.recommendAugments).forEach((entry) => {
    const name = typeof entry === "string" ? entry : (entry?.name || "");
    if (!name) return;
    pool.set(name, {
      ...(typeof entry === "object" ? entry : {}),
      name,
      rarity: normalizeAugmentRarity(typeof entry === "object" ? entry?.rarity : "") || getAugmentRarity(name),
    });
  });

  buildMeta.coreLevel.forEach((level, name) => {
    const rarity = getAugmentRarity(name);
    if (!rarity) return;
    if (pool.has(name)) {
      const item = pool.get(name);
      item.level = level;
      item.isBuildCore = true;
      item.rarity = normalizeAugmentRarity(item.rarity) || rarity;
      pool.set(name, item);
    } else {
      pool.set(name, {
        name,
        rarity,
        level,
        isBuildCore: true,
      });
    }
  });

  safeArray(relation.specialAugments).forEach((item) => {
    const name = normalizeRelationName(item);
    if (!name || pool.has(name)) return;
    const rarity = getAugmentRarity(name);
    if (!rarity) return;
    pool.set(name, {
      name,
      rarity,
      level: "",
    });
  });

  const rows = Array.from(pool.values()).map((raw) => {
    const name = raw.name;
    const augment = getAugment(name) || {};
    const isSpecial = specialSet.has(name);
    const isTrap = trapSet.has(name);
    let level = normalizeLevel(raw.level) || "";
    if (isTrap && level) level = "";
    else if (isSpecial && (!level || String(raw.level || "").toLowerCase() === "unknow")) level = "A";
    const rarity = normalizeAugmentRarity(raw.rarity) || getAugmentRarity(name);
    return {
      ...raw,
      name,
      rarity,
      level,
      rarityClass: `rarity-${rarity}`,
      levelClass: level ? `aug-level-${level.toLowerCase()}` : "",
      isBuildCore: !!raw.isBuildCore,
      isCore: !!raw.isBuildCore,
      isSpecial,
      isTrap,
      isSkillEnhancement: !!augment.isSkillEnhancement,
      bugFixes: safeArray(augment.bugFixes),
      latestVersionStr: getLatestAugmentVersionTag(augment),
      isDeleted: !!augment.isDeleted,
      isHot: !!raw.hot,
      icon: augment.icon || augmentIcon(name),
    };
  });

  return sortHeroRecommendRows(rows);
}

function sortHeroRecommendRows(rows) {
  return [...rows].sort((a, b) => levelWeight(b.level) - levelWeight(a.level));
}

function renderHeroRecommendGrid(rows) {
  return rows.length ? rows.map((item) => {
    const rarity = item.rarity || "gold";
    const level = normalizeLevel(item.level) || "";
    const badges = [];
    if (item.latestVersionStr) badges.push(`<div class="corner-badge badge-bug" style="background:linear-gradient(135deg, #4b5563, #1f2937);">${escapeHtml(item.latestVersionStr)}</div>`);
    if (item.isDeleted) badges.push(`<div class="corner-badge badge-deleted">🚫疑似删除</div>`);
    if (item.isBuildCore) badges.push(`<div class="corner-badge badge-core">核心</div>`);
    if (item.isSpecial) badges.push(`<div class="corner-badge badge-special">特殊</div>`);
    if (item.isTrap) badges.push(`<div class="corner-badge badge-trap">陷阱</div>`);
    return `
      <button class="aug-rec-card-large hide-dot ${item.isHot ? "hot-style" : ""} ${item.isDeleted ? "is-deleted" : ""}" type="button" data-open-augment="${escapeHtml(item.name)}">
        ${badges.length ? `<div class="corner-badges-container">${badges.join("")}</div>` : ""}
        <span class="aug-visual-wrapper rarity-${escapeHtml(rarity)}">
          <img class="aug-rec-img" src="${item.icon || ""}" alt="${escapeHtml(item.name)}" />
          ${level ? `<span class="aug-level-badge aug-level-${escapeHtml(level.toLowerCase())}">${escapeHtml(level)}</span>` : ""}
        </span>
        <span class="aug-rec-name ${item.isDeleted ? "text-deleted" : ""}">${escapeHtml(item.name)}</span>
        ${item.isSkillEnhancement ? `<span class="skill-enhancement-tag">技能强化</span>` : ""}
      </button>
    `;
  }).join("") : `<div class="empty-state-mini wx-rec-empty">暂无官方海克斯推荐数据</div>`;
}


function renderHeroRecommendRelationSections(relation) {
  const renderSection = (title, icon, items, type) => {
    const list = safeArray(items).filter((item) => normalizeRelationName(item));
    if (!list.length) return "";
    return `
      <section class="hero-rec-relation-section ${type}">
        <div class="hero-rec-relation-title"><span>${icon}</span>${title}</div>
        <div class="hero-rec-relation-list">
          ${list.map((item) => {
            const name = normalizeRelationName(item);
            const augment = getAugment(name) || {};
            const reason = item?.reason || (type === "trap" ? "该海克斯与当前英雄契合度较低，需要谨慎选择" : "该海克斯与当前英雄有特殊机制联动");
            return `
              <button class="hero-rec-relation-card ${type}" type="button" data-open-augment="${escapeHtml(name)}">
                <span class="hero-rec-relation-icon rarity-${escapeHtml(getAugmentRarity(name))}">
                  <img src="${augment.icon || augmentIcon(name)}" alt="${escapeHtml(name)}" />
                </span>
                <span class="hero-rec-relation-body">
                  <b>${escapeHtml(name)}</b>
                  <em>${formatDesc(reason)}</em>
                </span>
              </button>
            `;
          }).join("")}
        </div>
      </section>
    `;
  };
  return [
    renderSection("高危避坑警告", "🚫", relation?.trapAugments, "trap"),
    renderSection("特殊机制提示", "✨", relation?.specialAugments, "special"),
  ].filter(Boolean).join("");
}


function renderHeroRecommendAugments(hero, rec) {
  const allRows = getHeroRecommendRows(hero, rec);
  const relation = getHeroRelations(hero.name);
  const relationCount =
    safeArray(relation?.specialAugments).filter((item) => normalizeRelationName(item)).length +
    safeArray(relation?.trapAugments).filter((item) => normalizeRelationName(item)).length;
  const normalizeHeroRecRarity = (value) => {
    if (value === "link") return "relation";
    return ["prismatic", "gold", "silver", "relation"].includes(value) ? value : "prismatic";
  };
  state.heroRecommendRarity = normalizeHeroRecRarity(state.heroRecommendRarity);
  const rarityTabs = [
    ["prismatic", "棱彩"],
    ["gold", "黄金"],
    ["silver", "白银"],
    ...(relationCount > 0 ? [["relation", "联动"]] : []),
  ];
  const getRows = () => {
    const rarity = normalizeHeroRecRarity(state.heroRecommendRarity);
    const key = normalizeSearchKeyword(state.heroRecommendSearch || "");
    return allRows.filter((item) => {
      if (key) {
        const augment = getAugment(item.name) || {};
        return searchMatches([item.name, augment.description, augment.rarity, item.level], key);
      }
      if (rarity === "relation") return false;
      return item.rarity === rarity;
    });
  };
  const renderRecommendContent = () => {
    const rarity = normalizeHeroRecRarity(state.heroRecommendRarity);
    if (rarity === "relation") {
      return renderHeroRecommendRelationSections(relation) || `<div class="empty-state-mini wx-rec-empty">暂无联动提示数据</div>`;
    }
    return `<div class="augment-recommend-grid-full animate-in" id="hero-rec-grid">${renderHeroRecommendGrid(getRows())}</div>`;
  };
  const panel = el(`
    <div class="wx-rec-panel">
      <section class="modal-search-section" style="padding:0 0 12px 0;">
        <div class="search-box-wrapper">
          <span class="search-icon">🔍</span>
          <input id="hero-rec-search-input" class="search-input" placeholder="搜索海克斯名称 / 拼音" value="${escapeHtml(state.heroRecommendSearch || "")}" />
          <button class="clear-icon ${state.heroRecommendSearch ? "show" : ""}" type="button" id="hero-rec-clear">×</button>
        </div>
      </section>
      <div class="rarity-tabs-recommend" style="padding:${state.heroRecommendRarity === "relation" ? "0" : "0 0 12px"};">
        ${rarityTabs.map(([key, label]) => `<button type="button" class="tab-item rarity-${key} ${state.heroRecommendRarity === key ? "active" : ""}" data-hero-rec-rarity="${key}">${label}${key === "relation" ? `<span class="relation-badge">${relationCount}</span>` : ""}</button>`).join("")}
      </div>
      <div id="hero-rec-content">
        ${renderRecommendContent()}
      </div>
    </div>
  `);

  const rerenderGrid = () => {
    state.heroRecommendRarity = normalizeHeroRecRarity(state.heroRecommendRarity);
    const content = panel.querySelector("#hero-rec-content");
    if (content) content.innerHTML = renderRecommendContent();
    panel.querySelectorAll("[data-hero-rec-rarity]").forEach((node) => node.classList.toggle("active", node.dataset.heroRecRarity === state.heroRecommendRarity));
    panel.querySelector("#hero-rec-clear")?.classList.toggle("show", !!state.heroRecommendSearch);
    bindInteractiveEntities(content || panel);
  };

  panel.querySelector("#hero-rec-search-input")?.addEventListener("input", (event) => {
    state.heroRecommendSearch = event.target.value.trim();
    rerenderGrid();
  });
  panel.querySelector("#hero-rec-clear")?.addEventListener("click", () => {
    state.heroRecommendSearch = "";
    const input = panel.querySelector("#hero-rec-search-input");
    if (input) input.value = "";
    rerenderGrid();
  });
  panel.querySelectorAll("[data-hero-rec-rarity]").forEach((node) => {
    node.addEventListener("click", () => {
      state.heroRecommendRarity = node.dataset.heroRecRarity || "prismatic";
      rerenderGrid();
    });
  });
  bindInteractiveEntities(panel);
  return panel;
}
function renderHeroNormalPlay(hero, rec) {
  if (!rec?.highRate) {
    return el(`<div class="build-card"><div class="empty">${hero.name} 暂无常规玩法数据</div></div>`);
  }

  const high = rec.highRate;
  const comboRows = safeArray(rec.augmentsCombinations).slice(0, 6);

  const panel = el(`
    <div>
      <div class="common-block">
        <div class="section-title yellow"><span class="mark"></span> 高胜率出装</div>
        <div class="high-rate-board">
          <div class="desc">出门装</div>
          <div class="icon-strip" style="margin-top:10px">
            ${safeArray(safeArray(high.startItems)[0]).map((name, index) => orderedIcon(name, itemIcon(name), index + 1, "item")).join("")}
          </div>
          <div class="desc" style="margin-top:16px">核心组合</div>
          <div class="combo-inner">
            ${safeArray(high.coreItems).slice(0, 4).map((row) => `
              <div class="panel" style="padding:10px">
                <div class="icon-strip">${safeArray(row).map((name, index) => orderedIcon(name, itemIcon(name), index + 1, "item")).join("")}</div>
              </div>
            `).join("")}
          </div>
          <div class="desc" style="margin-top:16px">装备顺序</div>
          <div class="ranked-strip" style="margin-top:10px">
            ${safeArray(high.itemsList).slice(0, 18).map((name, index) => orderedIcon(name, itemIcon(name), index + 1, "item")).join("")}
          </div>
          <div class="desc" style="margin-top:16px">鞋子顺序</div>
          <div class="icon-strip" style="margin-top:10px">
            ${safeArray(high.shoes).map((name, index) => orderedIcon(name, itemIcon(name), index + 1, "item")).join("")}
          </div>
        </div>
      </div>
      <div class="common-block" style="margin-top:16px">
        <div class="section-title"><span class="mark"></span> 推荐海克斯组合</div>
        <div class="grid-two" style="margin-top:14px">
          ${comboRows.map((row) => `
            <div class="panel" style="padding:16px">
              <div class="icon-strip">
                ${safeArray(row).map((name) => iconWithLabel(name, augmentIcon(name))).join("")}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `);
  bindInteractiveEntities(panel);
  return panel;
}

function rarityShortLabel(rarity) {
  const value = String(rarity || "").toLowerCase();
  if (["3", "prismatic", "棱彩"].includes(value) || rarity === "棱彩") return "棱彩";
  if (["2", "gold", "黄金"].includes(value) || rarity === "黄金") return "黄金";
  if (["1", "silver", "白银"].includes(value) || rarity === "白银") return "白银";
  return "";
}

function renderAssistantSlot(name, index) {
  if (!name) {
    return `<button class="assistant-wx-slot empty" type="button" aria-label="槽位 ${index + 1}"><span>+</span></button>`;
  }
  const augment = getAugment(name) || {};
  return `
    <button class="assistant-wx-slot filled rarity-${escapeHtml(getAugmentRarity(name))}" type="button" data-assistant-remove="${escapeHtml(name)}" title="点击移除 ${escapeHtml(name)}">
      <img src="${augment.icon || augmentIcon(name)}" alt="${escapeHtml(name)}" />
      <em>${escapeHtml(name)}</em>
      <b>×</b>
    </button>
  `;
}

function renderAssistantPoolCard(entry) {
  const augment = getAugment(entry.name) || {};
  const rarity = normalizeAugmentRarity(entry.rarity) || getAugmentRarity(entry.name) || "gold";
  const level = normalizeLevel(entry.level) || "";
  const winRate = Number(entry.winRate || augment.winRate || 0);
  const tag = entry.isTrap ? "陷阱" : entry.isSpecial ? "特殊" : entry._isCore ? "核心" : (entry._comboName ? "推荐" : "");
  const sub = entry._buildName || entry._comboName || (entry.isSpecial ? "特殊机制" : "常规候选");
  return `
    <button class="assistant-wx-aug ${entry.isDeleted ? "is-deleted" : ""}" type="button" data-assistant-select="${escapeHtml(entry.name)}" title="${escapeHtml(entry.name)}">
      <span class="assistant-wx-icon micro-border-${escapeHtml(rarity)}">
        <img src="${augment.icon || augmentIcon(entry.name)}" alt="${escapeHtml(entry.name)}" />
        ${level ? `<i class="tier-badge tier-${escapeHtml(level)}">${escapeHtml(level)}</i>` : ""}
        ${winRate ? `<i class="wr-badge">${winRate.toFixed(2)}</i>` : ""}
        ${entry.isDeleted ? `<i class="deleted-dot">删</i>` : ""}
      </span>
      <span class="assistant-wx-name micro-text-${escapeHtml(rarity)}">${escapeHtml(entry.name)}</span>
      <span class="assistant-wx-tags">
        ${tag ? `<i class="${entry.isTrap ? "trap" : entry.isSpecial ? "special" : entry._isCore ? "core" : "recommend"}">${escapeHtml(tag)}</i>` : ""}
        ${entry.isSkillEnhancement ? `<i class="skill">技能强化</i>` : ""}
      </span>
      <span class="assistant-wx-sub">${escapeHtml(sub)}</span>
    </button>
  `;
}

function getAssistantBuildTabs(rec) {
  const tabs = [];
  if (rec?.highRate) {
    tabs.push({ key: "high", title: "高胜率", isHighRate: true, data: rec.highRate });
  }
  safeArray(rec?.builds).forEach((build, index) => {
    tabs.push({ key: `build-${index}`, title: build.title || build.name || `方案${index + 1}`, isHighRate: false, data: build });
  });
  return tabs;
}

function renderAssistantRankIcon(name, icon, index, entityType = "item") {
  const dataAttr = entityType === "augment"
    ? `data-open-augment="${escapeHtml(name)}"`
    : `data-open-item="${escapeHtml(name)}"`;
  return `
    <button class="assistant-rank-icon" type="button" ${dataAttr} title="${escapeHtml(name)}">
      <b>${index + 1}</b>
      <img src="${icon || ""}" alt="${escapeHtml(name)}" />
    </button>
  `;
}

function renderAssistantBuildRecommendation(rec) {
  const tabs = getAssistantBuildTabs(rec);
  if (!tabs.length) return "";
  if (state.assistantBuildIndex >= tabs.length) state.assistantBuildIndex = 0;
  const activeIndex = Math.max(0, Number(state.assistantBuildIndex || 0));
  const active = tabs[activeIndex] || tabs[0];
  const data = active.data || {};
  const startRows = safeArray(data.startItems);
  const coreRows = safeArray(data.coreItems);
  const completeItems = active.isHighRate ? safeArray(data.itemsList) : safeArray(data.complateItems);
  const shoes = safeArray(data.shoes);
  const otherItems = safeArray(data.otherItems);
  return `
    <section class="assistant-reco-section">
      <div class="assistant-reco-tabs">
        ${tabs.map((tab, index) => `<button type="button" class="assistant-reco-tab ${index === activeIndex ? "active" : ""}" data-assistant-build-index="${index}">${escapeHtml(tab.title)}</button>`).join("")}
      </div>
      <div class="assistant-reco-card">
        <div class="assistant-reco-title">🔥 ${escapeHtml(active.title)}装备推荐</div>
        ${startRows.length ? `
          <div class="assistant-reco-block">
            <div class="assistant-reco-label">出门装</div>
            <div class="assistant-start-grid">
              ${startRows.slice(0, 4).map((row, rowIndex) => `
                <div class="assistant-mini-strip">
                  ${safeArray(row).map((name, i) => renderAssistantRankIcon(name, itemIcon(name), i + rowIndex * 4, "item")).join("")}
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}
        ${coreRows.length ? `
          <div class="assistant-reco-block">
            <div class="assistant-reco-label">装备组合</div>
            <div class="assistant-core-grid">
              ${coreRows.slice(0, 6).map((row, rowIndex) => `
                <div class="assistant-mini-strip combo">
                  <span class="assistant-strip-index">${rowIndex + 1}</span>
                  ${safeArray(row).map((name, i) => renderAssistantRankIcon(name, itemIcon(name), i, "item")).join("")}
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}
        ${completeItems.length ? `
          <div class="assistant-reco-block">
            <div class="assistant-reco-label">装备排名</div>
            <div class="assistant-rank-strip">
              ${completeItems.slice(0, 24).map((name, index) => renderAssistantRankIcon(name, itemIcon(name), index, "item")).join("")}
            </div>
          </div>
        ` : ""}
        ${otherItems.length ? `
          <div class="assistant-reco-block">
            <div class="assistant-reco-label">备选装备</div>
            <div class="assistant-rank-strip muted">
              ${otherItems.slice(0, 18).map((name, index) => renderAssistantRankIcon(name, itemIcon(name), index, "item")).join("")}
            </div>
          </div>
        ` : ""}
        ${shoes.length ? `
          <div class="assistant-reco-block">
            <div class="assistant-reco-label">鞋子排名</div>
            <div class="assistant-rank-strip shoes">
              ${shoes.map((name, index) => renderAssistantRankIcon(name, itemIcon(name), index, "item")).join("")}
            </div>
          </div>
        ` : ""}
      </div>
    </section>
  `;
}

function renderAssistantMatches(matches, hero) {
  if (!safeArray(state.assistantSlots).filter(Boolean).length) return "";
  if (!matches.length) return `<div class="assistant-match-empty">当前槽位暂未命中构筑</div>`;
  return `
    <section class="assistant-match-section">
      <div class="assistant-match-title">命中构筑 <b>${matches.length}</b></div>
      <div class="assistant-match-list">
        ${matches.slice(0, 6).map((build) => `
          <div class="assistant-match-mini">
            <div class="assistant-match-head">
              <span class="level-tag ${String(build.level || "A").toLowerCase()}">${escapeHtml(build.level || "A")}</span>
              <b>${escapeHtml(build.name)}</b>
              <em>${build.isUniversal ? "通用" : build.isOfficial ? "官方" : "投稿"}</em>
              <i>${build.matchCount}/${build.totalNeeded}</i>
            </div>
            <div class="assistant-match-icons">
              ${build.coreAugmentsList.concat(build.otherAugmentsList).slice(0, 8).map((item) => `
                <span class="assistant-match-aug ${item.selected ? "selected" : ""}" data-open-augment="${escapeHtml(item.name)}">
                  <img src="${augmentIcon(item.name)}" alt="${escapeHtml(item.name)}" />
                </span>
              `).join("")}
            </div>
            ${build.items?.length ? `<div class="assistant-match-items">${build.items.slice(0, 6).map((item) => `<img data-open-item="${escapeHtml(item.name)}" src="${itemIcon(item.name)}" alt="${escapeHtml(item.name)}" />`).join("")}</div>` : ""}
            <button class="assistant-match-open" type="button" ${build.isUniversal ? `data-open-combo="${escapeHtml(build.name)}" data-hero-name="${escapeHtml(hero.name)}"` : `data-open-hero-build="${escapeHtml(build.heroName || hero.name)}" data-build-name="${escapeHtml(build.name)}"`}>查看详情</button>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderHeroHelper(hero, rec) {
  const pool = getFilteredAssistantAugmentPool(hero, rec);
  const matches = getAssistantMatchedBuilds(hero, rec);
  const selected = safeArray(state.assistantSlots);
  const selectedCount = selected.filter(Boolean).length;
  const tabs = [
    ["all", "全部"],
    ["prismatic", "棱彩"],
    ["gold", "黄金"],
    ["silver", "白银"],
    ["core", "核心"],
  ];

  const panel = el(`
    <div class="assistant-wx-page">
      <section class="assistant-wx-panel">
        <div class="assistant-wx-head">
          <div class="assistant-wx-title"><span>◆</span> 配置当前海克斯</div>
          <div class="assistant-wx-actions">
            <button class="assistant-user-switch ${state.assistantUsePlayerGuides ? "on" : ""}" type="button" data-toggle-assistant-guides><span>用户投稿</span><i></i></button>
            <button class="assistant-clear-btn" type="button" data-clear-assistant>清空</button>
          </div>
        </div>
        <div class="assistant-wx-slots">
          ${[0, 1, 2, 3].map((index) => renderAssistantSlot(selected[index] || "", index)).join("")}
        </div>
        <div class="assistant-wx-filterline">
          <div class="assistant-wx-tabs">
            ${tabs.map(([key, label]) => `<button type="button" class="assistant-wx-tab ${state.assistantTab === key ? "active" : ""}" data-assistant-tab="${key}">${escapeHtml(label)}</button>`).join("")}
          </div>
          <div class="assistant-wx-search">
            <span>🔍</span>
            <input id="assistant-search-input" placeholder="搜索" value="${escapeHtml(state.assistantSearch)}" />
          </div>
        </div>
        <div class="assistant-wx-pool" data-selected-count="${selectedCount}">
          ${pool.map(renderAssistantPoolCard).join("") || `<div class="assistant-empty">没有可选海克斯</div>`}
        </div>
      </section>
      ${renderAssistantMatches(matches, hero)}
      ${renderAssistantBuildRecommendation(rec)}
    </div>
  `);
  panel.querySelector("#assistant-search-input")?.addEventListener("input", (event) => {
    state.assistantSearch = event.target.value.trim();
    render();
  });
  bindInteractiveEntities(panel);
  return panel;
}
function orderedIcon(name, icon, index, entityType = "item") {
  const dataAttr = entityType === "augment"
    ? `data-open-augment="${escapeHtml(name)}"`
    : `data-open-item="${escapeHtml(name)}"`;
  return `
    <div class="ordered-icon" ${dataAttr}>
      <b>${index}</b>
      <img src="${icon || ""}" alt="${escapeHtml(name)}" />
      <span>${name}</span>
    </div>
  `;
}

function renderFloatingButtons(inHero = false) {
  return el(`
    <div class="floating-stack official-floating-stack">
      <button class="floating-btn" type="button" title="分享" data-copy-text="海斗小助手"><b>↗</b><span>分享</span></button>
      <button class="floating-btn" type="button" title="模拟器" data-open-mini="gameSelection"><b>▣</b><span>模拟器</span></button>
      <button class="floating-btn" type="button" title="免广告" data-open-mini="sponsor"><b>AD</b><span>免广告</span></button>
      <button class="floating-btn" type="button" title="${inHero ? "构筑" : "我的"}" data-open-mini="${inHero ? "combinationList" : "my"}"><b>我</b><span>${inHero ? "构筑" : "我的"}</span></button>
    </div>
  `);
}

function renderSkillModal() {
  const modal = document.getElementById("skill-modal");
  if (!state.modalSkills) {
    modal.classList.add("hidden");
    return;
  }

  const title = modal.querySelector(".modal-title");
  const content = document.getElementById("skill-content");
  if (state.modalType === "skills") {
    const skills = getHeroSkills(state.modalPayload?.heroName || state.selectedHero);
    const entries = Object.entries(skills || {});
    title.textContent = `${state.modalPayload?.heroName || state.selectedHero || "英雄"} 技能详情`;
    content.innerHTML = `
      <div class="skills-grid">
        ${entries.map(([_, skill]) => `
          <div class="skill-card">
            <div class="skill-head">
              <img src="${skill.abilityIconPath || ""}" alt="${escapeHtml(skill.name || "")}" />
              <div>
                <div class="skill-name">${skill.name || "-"}</div>
                <div class="skill-cd">CD: ${skill.cooldownupgrade || "-"}</div>
              </div>
            </div>
            <div class="skill-desc">${escapeHtml(skill.description || "")}</div>
          </div>
        `).join("") || '<div class="empty">暂无技能数据</div>'}
      </div>
    `;
  } else if (state.modalType === "augment") {
    title.textContent = "海克斯详情";
    content.innerHTML = renderAugmentDetailContent(state.modalPayload?.name || "", state.modalPayload || {});
    bindInteractiveEntities(content);
  } else if (state.modalType === "item") {
    title.textContent = "装备详情";
    content.innerHTML = renderItemDetailContent(state.modalPayload?.name || "");
    bindInteractiveEntities(content);
  } else if (state.modalType === "combo") {
    title.textContent = "通用搭配详情";
    content.innerHTML = renderComboDetailContent(state.modalPayload?.name || "", state.modalPayload || {});
    bindInteractiveEntities(content);
  } else if (state.modalType === "build") {
    title.textContent = "";
    content.innerHTML = renderBuildDetailContent(state.modalPayload?.heroName || state.selectedHero || "", state.modalPayload?.buildName || "");
    bindInteractiveEntities(content);
  } else if (state.modalType === "aram") {
    title.textContent = `${state.modalPayload?.heroName || state.selectedHero || "英雄"} 改动日志`;
    content.innerHTML = renderAramLogContent(state.modalPayload?.heroName || state.selectedHero || "");
    bindInteractiveEntities(content);
  } else if (state.modalType === "build-config") {
    title.textContent = "⚙ 配置构建方案展示方式";
    content.innerHTML = renderBuildConfigContent(state.modalPayload?.heroName || state.selectedHero || "");
    bindInteractiveEntities(content);
  } else if (state.modalType === "guide") {
    title.textContent = "使用说明";
    content.innerHTML = renderGuideContent();
    bindInteractiveEntities(content);
  } else if (state.modalType === "favorites") {
    title.textContent = "我的收藏";
    content.innerHTML = renderFavoritesContent();
    bindInteractiveEntities(content);
  } else {
    title.textContent = "详情";
    content.innerHTML = '<div class="empty">暂无内容</div>';
  }

  modal.classList.remove("hidden");
  ensureModalInViewport();
  const openKey = `${state.modalType}:${JSON.stringify(state.modalPayload || {})}`;
  if (modal.dataset.openKey !== openKey) {
    modal.dataset.openKey = openKey;
    content.scrollTop = 0;
  }
}

function bindModal() {
  document.getElementById("skill-close").onclick = closeModal;
  document.querySelector(".modal-mask").onclick = closeModal;
}

function scheduleAutoCloudRefreshOnFirstOpen() {
  if (!window.__HKS_EMBEDDED__) return;
  if (window.__HKS_AUTO_CLOUD_REFRESH_DONE__) return;
  if (window.__HKS_AUTO_CLOUD_REFRESHING__) return;
  if (window.__HKS_CLOUD_SYNCING__) return;
  window.__HKS_AUTO_CLOUD_REFRESHING__ = true;
  window.__HKS_LAST_MOUNT_CLOUD_REFRESH_AT__ = Date.now();
  setTimeout(() => {
    Promise.resolve(refreshCloudData())
      .then((ok) => {
        if (ok) window.__HKS_AUTO_CLOUD_REFRESH_DONE__ = true;
      })
      .finally(() => {
        window.__HKS_AUTO_CLOUD_REFRESHING__ = false;
      });
  }, 350);
}

let hksChampSelectTimer = null;
let hksChampSelectBusy = false;
let hksChampSelectLastKey = "";
let hksChampSelectLastToastAt = 0;

function resetHksChampSelectAutoOpen() {
  hksChampSelectLastKey = "";
}

async function pollHksChampSelect() {
  if (!window.__HKS_EMBEDDED__) return;
  if (!state.data) return;
  if (hksChampSelectBusy) return;
  hksChampSelectBusy = true;
  try {
    const res = await fetch("/api/hks/champ-select", { cache: "no-store" });
    const payload = await res.json().catch(() => null);
    const data = payload?.data || {};

    // 后端已经限定 queueId=450 / ARAM。这里再做一次前端保险：
    // 只要不是“已进入支持的海克斯大乱斗选人阶段”，就绝不跳转。
    if (!payload?.ok || !data.inChampSelect || data.supportedMode !== true) {
      resetHksChampSelectAutoOpen();
      return;
    }

    const heroName = String(data.heroName || "").trim();
    if (!heroName || !getHero(heroName)) return;

    const championId = Number(data.championId || 0) || 0;
    const key = `${championId}:${heroName}`;
    if (key === hksChampSelectLastKey) return;
    hksChampSelectLastKey = key;

    openHero(heroName, "builds", { pushHistory: false });
    const now = Date.now();
    if (now - hksChampSelectLastToastAt > 1500) {
      hksChampSelectLastToastAt = now;
      showToast(`已识别海克斯大乱斗英雄：${heroName}`, "success", 1400);
    }
  } catch (_) {
    // LCU 未连接、客户端未开、接口临时不可用都静默处理，不影响海斗正常使用。
  } finally {
    hksChampSelectBusy = false;
  }
}

function startHksChampSelectWatcher() {
  if (!window.__HKS_EMBEDDED__) return;
  if (hksChampSelectTimer) return;
  pollHksChampSelect();
  hksChampSelectTimer = setInterval(pollHksChampSelect, 2500);
}

window.__HKS_REFRESH_CLOUD_DATA__ = refreshCloudData;

async function init() {
  bindModal();
  wireWindowControls();
  const localState = readLocalState();
  state.assistantUsePlayerGuides = !!localState.assistantUsePlayerGuides;
  state.buildCompactMode = localState.buildCompactMode !== false;
  state.hiddenBuildsMap = localState.hiddenBuildsMap && typeof localState.hiddenBuildsMap === "object"
    ? localState.hiddenBuildsMap
    : {};
  state.syncDetail = localState.syncDetail && typeof localState.syncDetail === "object" ? localState.syncDetail : {};
  await loadData();
  render();
  scheduleAutoCloudRefreshOnFirstOpen();
  startHksChampSelectWatcher();
}

init().catch((error) => {
  document.getElementById("app").innerHTML = `<div class="empty">加载失败：${escapeHtml(error?.stack || error?.message || String(error))}</div>`;
});










