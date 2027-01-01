/* 血角考勤 · SHEEP OVERTIME
 * 邪典 Cult 风 × 迈阿密热线俯视角打击感 × 土豆兄弟叠道具肉鸽
 */
(function () {
  "use strict";

  const Audio = window.CultAudio;

  // ====== 世界与常量（随模式动态扩图） ======
  let WORLD_W = 2100;
  let WORLD_H = 1540;
  const WALL_PAD = 42;
  let BOSS_WAVE = 6;
  const STORAGE_KEY = "cult_sheep_overtime_best_v1";
  const META_KEY = "cult_sheep_overtime_meta_v1";

  const MODES = {
    campaign: {
      id: "campaign",
      name: "闯关 · 30关",
      w: 2600,
      h: 1900,
      bossWave: 30,
      endless: false,
      coinMult: 1.3,
      diffMult: 1.0,
      desc: "大广场 30 关三章节 · 每 5 关一只黑山羊总监 · 第 30 关终极双总监",
    },
    endless: {
      id: "endless",
      name: "无尽血夜",
      w: 2240,
      h: 1640,
      bossWave: 9999,
      endless: true,
      coinMult: 1.5,
      diffMult: 1.15,
      desc: "独立无尽模式 · 7 种随机异变 · 每 3 波 Boss · 羊角币 ×1.5",
    },
  };
  let selectedMode = "campaign";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  // 分块持久地面血浆/焦痕/纸屑画布（512×512 懒创建，避免每次受击刷新整张 20MB 纹理导致拖帧！）
  const DECAL_CHUNK = 512;
  let decalCols = Math.ceil(WORLD_W / DECAL_CHUNK);
  let decalRows = Math.ceil(WORLD_H / DECAL_CHUNK);
  let decalChunks = [];
  let bloodStampsThisFrame = 0;

  function resetDecalChunks() {
    decalCols = Math.ceil(WORLD_W / DECAL_CHUNK);
    decalRows = Math.ceil(WORLD_H / DECAL_CHUNK);
    decalChunks = new Array(decalCols * decalRows).fill(null);
  }

  function ensureDecalChunk(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= decalCols || cy >= decalRows) return null;
    const idx = cy * decalCols + cx;
    let ch = decalChunks[idx];
    if (!ch) {
      const c = document.createElement("canvas");
      c.width = DECAL_CHUNK;
      c.height = DECAL_CHUNK;
      ch = { canvas: c, ctx: c.getContext("2d"), x: cx * DECAL_CHUNK, y: cy * DECAL_CHUNK };
      decalChunks[idx] = ch;
    }
    return ch;
  }

  function forDecalArea(x, y, pad, fn) {
    const x0 = Math.max(0, Math.floor((x - pad) / DECAL_CHUNK));
    const y0 = Math.max(0, Math.floor((y - pad) / DECAL_CHUNK));
    const x1 = Math.min(decalCols - 1, Math.floor((x + pad) / DECAL_CHUNK));
    const y1 = Math.min(decalRows - 1, Math.floor((y + pad) / DECAL_CHUNK));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const ch = ensureDecalChunk(cx, cy);
        if (ch) fn(ch.ctx, ch.x, ch.y);
      }
    }
  }
  resetDecalChunks();

  // 预生成静态地面底纹，避免每帧重绘导致卡顿
  const groundCanvas = document.createElement("canvas");
  groundCanvas.width = WORLD_W;
  groundCanvas.height = WORLD_H;
  const groundCtx = groundCanvas.getContext("2d");

  // 预生成径向光晕精灵，消除战斗帧内反复 createRadialGradient 分配
  function createGlowSprite(size, inner, outer) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, r * 0.04, r, r, r);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const lampGlowSprite = createGlowSprite(256, "rgba(255, 208, 110, 0.14)", "rgba(255, 208, 110, 0)");
  const muzzleGlowSprite = createGlowSprite(192, "rgba(255, 232, 148, 0.56)", "rgba(255, 160, 48, 0)");
  const meteorGlowSprite = createGlowSprite(160, "rgba(255, 140, 46, 0.42)", "rgba(255, 42, 24, 0)");

  // DOM 引用
  const ui = {
    titleScreen: document.getElementById("title-screen"),
    loadoutScreen: document.getElementById("loadout-screen"),
    archiveScreen: document.getElementById("archive-screen"),
    hud: document.getElementById("hud"),
    upgradeScreen: document.getElementById("upgrade-screen"),
    pauseScreen: document.getElementById("pause-screen"),
    endScreen: document.getElementById("end-screen"),
    bossStrobe: document.getElementById("boss-strobe"),
    lowHpVignette: document.getElementById("low-hp-vignette"),
    btnStart: document.getElementById("btn-start"),
    btnInstall: document.getElementById("btn-install"),
    btnFullscreen: document.getElementById("btn-fullscreen"),
    iosInstallHint: document.getElementById("ios-install-hint"),
    btnCloseIosHint: document.getElementById("btn-close-ios-hint"),
    btnPause: document.getElementById("btn-pause"),
    btnMute: document.getElementById("btn-mute"),
    muteIcon: document.getElementById("mute-icon"),
    btnAutoFire: document.getElementById("btn-autofire"),
    autoFireState: document.getElementById("autofire-state"),
    btnReroll: document.getElementById("btn-reroll"),
    rerollCount: document.getElementById("reroll-count"),
    upgradeTitle: document.getElementById("upgrade-title"),
    upgradeSubtitle: document.getElementById("upgrade-subtitle"),
    upgradeCards: document.getElementById("upgrade-cards"),
    btnResume: document.getElementById("btn-resume"),
    btnShakeToggle: document.getElementById("btn-shake-toggle"),
    shakeState: document.getElementById("shake-state"),
    btnBgmToggle: document.getElementById("btn-bgm-toggle"),
    bgmState: document.getElementById("bgm-state"),
    btnDmgNumToggle: document.getElementById("btn-dmgnum-toggle"),
    dmgNumState: document.getElementById("dmgnum-state"),
    btnZoomToggle: document.getElementById("btn-zoom-toggle"),
    zoomState: document.getElementById("zoom-state"),
    btnPauseRestart: document.getElementById("btn-pause-restart"),
    btnPauseMenu: document.getElementById("btn-pause-menu"),
    btnRestart: document.getElementById("btn-restart"),
    btnShareScore: document.getElementById("btn-share-score"),
    btnEndMenu: document.getElementById("btn-end-menu"),
    endGrade: document.getElementById("end-grade"),
    btnEndless: document.getElementById("btn-endless"),
    modeChips: Array.from(document.querySelectorAll(".mode-chip")),
    roleSelector: document.getElementById("role-selector"),
    roleDetail: document.getElementById("role-detail"),
    activeTicket: document.getElementById("active-ticket"),
    ticketPortrait: document.getElementById("ticket-portrait"),
    ticketRoleName: document.getElementById("ticket-role-name"),
    ticketModeBadge: document.getElementById("ticket-mode-badge"),
    ticketRoleTag: document.getElementById("ticket-role-tag"),
    btnOpenLoadout: document.getElementById("btn-open-loadout"),
    btnCloseLoadout: document.getElementById("btn-close-loadout"),
    btnLoadoutAction: document.getElementById("btn-loadout-action"),
    menuLoadoutMeta: document.getElementById("menu-loadout-meta"),
    btnOpenArchive: document.getElementById("btn-open-archive"),
    btnCloseArchive: document.getElementById("btn-close-archive"),
    menuArchiveMeta: document.getElementById("menu-archive-meta"),
    shopScreen: document.getElementById("shop-screen"),
    btnOpenShop: document.getElementById("btn-open-shop"),
    btnCloseShop: document.getElementById("btn-close-shop"),
    btnResetTalents: document.getElementById("btn-reset-talents"),
    shopCoins: document.getElementById("shop-coins"),
    shopGrid: document.getElementById("shop-grid"),
    shopDot: document.getElementById("shop-dot"),
    menuShopMeta: document.getElementById("menu-shop-meta"),
    detailPortrait: document.getElementById("detail-portrait"),
    detailRoleName: document.getElementById("detail-role-name"),
    detailRoleStatus: document.getElementById("detail-role-status"),
    detailStatBars: document.getElementById("detail-stat-bars"),
    archiveStats: document.getElementById("archive-stats"),
    achievementList: document.getElementById("achievement-list"),
    metaCoins: document.getElementById("meta-coins"),
    metaUnlocked: document.getElementById("meta-unlocked"),
    endUnlocks: document.getElementById("end-unlocks"),
    frenzyChip: document.getElementById("frenzy-chip"),
    elementBar: document.getElementById("element-bar"),
    minimap: document.getElementById("minimap"),
    bestRecord: document.getElementById("best-record"),
    bestWave: document.getElementById("best-wave"),
    bestKills: document.getElementById("best-kills"),
    tapeTimecode: document.getElementById("tape-timecode"),
    hpPips: document.getElementById("hp-pips"),
    hpText: document.getElementById("hp-text"),
    xpFill: document.getElementById("xp-fill"),
    levelLabel: document.getElementById("level-label"),
    statGuns: document.getElementById("stat-guns"),
    statRof: document.getElementById("stat-rof"),
    statPellets: document.getElementById("stat-pellets"),
    statKb: document.getElementById("stat-kb"),
    waveLabel: document.getElementById("wave-label"),
    waveSub: document.getElementById("wave-sub"),
    waveTimer: document.getElementById("wave-timer"),
    comboBadge: document.getElementById("combo-badge"),
    comboNum: document.getElementById("combo-num"),
    killCount: document.getElementById("kill-count"),
    buildBar: document.getElementById("build-bar"),
    bossHud: document.getElementById("boss-hud"),
    bossName: document.getElementById("boss-name"),
    bossPhase: document.getElementById("boss-phase"),
    bossBarFill: document.getElementById("boss-bar-fill"),
    dashCd: document.getElementById("dash-cd"),
    meleeCd: document.getElementById("melee-cd"),
    touchControls: document.getElementById("touch-controls"),
    touchDash: document.getElementById("touch-dash"),
    touchMelee: document.getElementById("touch-melee"),
    touchDashCd: document.getElementById("touch-dash-cd"),
    touchMeleeCd: document.getElementById("touch-melee-cd"),
    bannerToast: document.getElementById("banner-toast"),
    bannerMain: document.getElementById("banner-main"),
    bannerSub: document.getElementById("banner-sub"),
    endTag: document.getElementById("end-tag"),
    endTitle: document.getElementById("end-title"),
    endDesc: document.getElementById("end-desc"),
    endWave: document.getElementById("end-wave"),
    endKills: document.getElementById("end-kills"),
    endCombo: document.getElementById("end-combo"),
    endCoins: document.getElementById("end-coins"),
  };
  const minimapCtx = ui.minimap ? ui.minimap.getContext("2d") : null;

  // ====== 工具函数 ======
  const rand = (min, max) => min + Math.random() * (max - min);
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function drawRoundRect(c, x, y, w, h, r) {
    if (typeof c.roundRect === "function") {
      c.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r, w / 2, h / 2);
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
  }

  function circleRectResolve(cx, cy, r, rect) {
    const nearX = clamp(cx, rect.x, rect.x + rect.w);
    const nearY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nearX;
    const dy = cy - nearY;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2);
    if (d > 0.0001) {
      const push = r - d;
      return { x: (dx / d) * push, y: (dy / d) * push, nx: dx / d, ny: dy / d };
    }
    const left = cx - rect.x;
    const right = rect.x + rect.w - cx;
    const top = cy - rect.y;
    const bot = rect.y + rect.h - cy;
    const m = Math.min(left, right, top, bot);
    if (m === left) return { x: -(left + r), y: 0, nx: -1, ny: 0 };
    if (m === right) return { x: right + r, y: 0, nx: 1, ny: 0 };
    if (m === top) return { x: 0, y: -(top + r), nx: 0, ny: -1 };
    return { x: 0, y: bot + r, nx: 0, ny: 1 };
  }

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  // ====== 五行邪典可叠加技能系统（金 / 木 / 水 / 火 / 土） ======
  const ELEMENTS = {
    metal: { name: "金", color: "#f2c14e" },
    wood: { name: "木", color: "#77d94a" },
    water: { name: "水", color: "#4ec5ff" },
    fire: { name: "火", color: "#ff5a2e" },
    earth: { name: "土", color: "#c99c62" },
  };

  const UPGRADES = [
    // —— 金系：双持、穿甲、暴击、跳弹 ——
    {
      id: "dual", el: "metal", name: "双持副枪", icon: "🔫", rarity: "cult", weight: 8, max: 5,
      desc: "身边多挂一把协同开火的副枪，齐射火力直接翻倍。",
      stat: "+1 枪管（最多 6 把）",
      apply: (p) => { p.guns = Math.min(6, p.guns + 1); },
    },
    {
      id: "pierce", el: "metal", name: "加粗订书弹", icon: "📎", rarity: "rare", weight: 12,
      desc: "工业钢钉直接贯穿前排，一串打爆后面整排羔羊。",
      stat: "穿透 +2",
      apply: (p) => { p.pierce += 2; },
    },
    {
      id: "crit", el: "metal", name: "邪眼准星", icon: "👁", rarity: "common", weight: 14,
      desc: "盯准羊角缝隙开枪，触发金色暴击与重顿帧裂响。",
      stat: "暴击率 +16% · 暴伤 +0.5x",
      apply: (p) => { p.critChance = Math.min(0.95, p.critChance + 0.16); p.critMult += 0.5; },
    },
    {
      id: "ricochet", el: "metal", name: "跳弹诅咒", icon: "🔁", rarity: "rare", weight: 11,
      desc: "子弹撞到护栏或水泥柱会带着火星疯狂弹射。",
      stat: "弹射 +2",
      apply: (p) => { p.bounces += 2; },
    },
    {
      id: "ap", el: "metal", name: "碎骨破甲", icon: "⚔️", rarity: "common", weight: 13,
      desc: "钨钢尖头弹，打重甲公羊和总监格外痛。",
      stat: "伤害 +30% · 子弹尺寸 +18%",
      apply: (p) => { p.damage *= 1.3; p.bulletRadius *= 1.18; },
    },

    // —— 木系：剧毒 DOT、吸血续航、敏捷与成长 ——
    {
      id: "poison", el: "wood", name: "腐骨毒弹", icon: "☠️", rarity: "rare", weight: 13,
      desc: "子弹淬满茶水间过期毒液，让羊群持续中毒掉血。",
      stat: "中毒持续伤害 +100%",
      apply: (p) => { p.poisonLevel += 1; },
    },
    {
      id: "lifesteal", el: "wood", name: "嗜血 KPI", icon: "🦷", rarity: "rare", weight: 11,
      desc: "每完成一轮屠杀指标，就能硬生生续回一口气。",
      stat: "吸血效率大幅提升",
      apply: (p) => { p.lifestealLevel += 1; p.lifestealNeed = Math.max(8, 22 - p.lifestealLevel * 4); },
    },
    {
      id: "speed", el: "wood", name: "藤蔓跑鞋", icon: "👟", rarity: "common", weight: 13,
      desc: "踩满地血浆也不会打滑，翻滚更快更溜。",
      stat: "移速 +16% · 翻滚冷却 -14%",
      apply: (p) => { p.moveSpeed *= 1.16; p.dashCdMax = Math.max(0.32, p.dashCdMax * 0.86); },
    },
    {
      id: "magnet", el: "wood", name: "生机磁牌", icon: "🧲", rarity: "common", weight: 12,
      desc: "远远就把满地魂齿吸回来，升级快人一步。",
      stat: "吸附范围 +65% · 经验 +25%",
      apply: (p) => { p.pickupRadius *= 1.65; p.xpMult *= 1.25; },
    },
    {
      id: "hp", el: "wood", name: "加班血袋", icon: "🩸", rarity: "common", weight: 14,
      desc: "行政部紧急发放的过期葡萄糖，先顶住再说。",
      stat: "最大生命 +1 · 回复 2 生命",
      apply: (p) => { p.maxHp += 1; p.hp = Math.min(p.maxHp, p.hp + 2); },
    },

    // —— 水系：液氮减速冰冻、高频水流射速、散射扇面 ——
    {
      id: "frost", el: "water", name: "液氮急冻", icon: "❄️", rarity: "rare", weight: 13,
      desc: "命中冻结变异羊筋骨，大幅减速克制冲锋公羊。",
      stat: "命中减速 +42%（持续更久）",
      apply: (p) => { p.frostLevel += 1; },
    },
    {
      id: "rof", el: "water", name: "浓缩冰咖啡", icon: "☕", rarity: "common", weight: 16,
      desc: "冰美式连灌三杯，扣扳机的手像水流般停不下来。",
      stat: "射速 +26%",
      apply: (p) => { p.fireRate *= 1.26; },
    },
    {
      id: "spread", el: "water", name: "潮涌散射", icon: "🌊", rarity: "rare", weight: 12,
      desc: "枪口扇面喷涌而出，一口气泼出更多弹丸。",
      stat: "每次 +2 弹丸",
      apply: (p) => { p.pellets += 2; p.spread = Math.min(0.72, p.spread + 0.085); },
    },
    {
      id: "smg", el: "water", name: "血祭连发机", icon: "⚡", rarity: "rare", weight: 11,
      desc: "弹壳如暴雨倾泻，射速暴增适合清场扫射。",
      stat: "射速 +40% · 弹速 +16%",
      apply: (p) => { p.fireRate *= 1.4; p.bulletSpeed *= 1.16; },
    },

    // —— 火系：血爆连锁、灼烧 DOT、重型霰弹、火弧顺劈 ——
    {
      id: "gibboom", el: "fire", name: "血爆协议", icon: "💣", rarity: "cult", weight: 8,
      desc: "被你打死的羊会原地炸开，连锁炸飞周围同伴。",
      stat: "击杀爆炸范围强化",
      apply: (p) => { p.gibBoomLevel += 1; },
    },
    {
      id: "burn", el: "fire", name: "焚魂烈弹", icon: "🔥", rarity: "rare", weight: 13,
      desc: "弹头点燃羊肉羊毛，造成持续猛烈灼烧伤害。",
      stat: "灼烧持续伤害 +100%",
      apply: (p) => { p.burnLevel += 1; },
    },
    {
      id: "shotgun", el: "fire", name: "泵动霰弹芯", icon: "💥", rarity: "cult", weight: 7,
      desc: "改成重型破门霰弹，一枪把整群羊轰飞贴墙。",
      stat: "弹丸 +3 · 击退 +55% · 伤害 +18%",
      apply: (p) => { p.pellets += 3; p.spread = Math.min(0.76, p.spread + 0.14); p.knockback *= 1.55; p.damage *= 1.18; },
    },
    {
      id: "melee", el: "fire", name: "裁纸刀烈斩", icon: "🔪", rarity: "rare", weight: 10,
      desc: "空格/右键顺劈斩出巨大烈弧，斩飞羊群并反弹弹幕。",
      stat: "顺劈范围 +35% · 伤害 +65%",
      apply: (p) => { p.meleeRadius *= 1.35; p.meleeDamage *= 1.65; p.meleeCdMax = Math.max(0.34, p.meleeCdMax * 0.88); },
    },

    // —— 土系：巨力击退、石印护甲格挡、震地翻滚、巨石重弹 ——
    {
      id: "damage", el: "earth", name: "重岩空尖弹", icon: "🧨", rarity: "common", weight: 15,
      desc: "换装开花重弹，打中就是血雾爆浆和猛烈击退。",
      stat: "击退 +45% · 伤害 +24%",
      apply: (p) => { p.damage *= 1.24; p.knockback *= 1.45; },
    },
    {
      id: "armor", el: "earth", name: "镇魂石印", icon: "🪨", rarity: "rare", weight: 12,
      desc: "随身携带沉重镇纸石印，受击有概率直接格挡免伤。",
      stat: "格挡概率 +20%（上限 70%）",
      apply: (p) => { p.armorChance = Math.min(0.7, p.armorChance + 0.2); },
    },
    {
      id: "quake", el: "earth", name: "震地翻滚", icon: "🌋", rarity: "rare", weight: 12,
      desc: "翻滚结束时震裂水泥地，砸飞并伤害四周羊群。",
      stat: "翻滚震地冲击波强化",
      apply: (p) => { p.quakeDashLevel += 1; },
    },
    {
      id: "heavy", el: "earth", name: "巨石重弹", icon: "🧱", rarity: "common", weight: 13,
      desc: "弹头更粗更大更容易命中，把公羊打得直踉跄。",
      stat: "子弹尺寸 +30% · 伤害 +22% · 击退 +28%",
      apply: (p) => { p.bulletRadius *= 1.3; p.damage *= 1.22; p.knockback *= 1.28; },
    },

    // —— 五行炫酷独立武器 / 新攻击方式（随机刷新，可叠加升级！） ——
    {
      id: "wep_blades", el: "metal", kind: "weapon", wepKey: "blades", name: "万剑考勤阵", icon: "🗡️", rarity: "cult", weight: 11, max: 5,
      desc: "召出金色飞剑环身飞旋，自动绞杀贴脸羊群并迸发火星。",
      stat: "新攻击：+1 环身飞剑（最多 6 把）· 伤害与转速提升",
      apply: (p) => { p.weapons.blades += 1; },
    },
    {
      id: "wep_vines", el: "wood", kind: "weapon", wepKey: "vines", name: "鬼藤鞭笞", icon: "🌿", rarity: "cult", weight: 11, max: 5,
      desc: "定时甩出带刺毒藤横扫最近羊群，强力中毒并短暂束缚。",
      stat: "新攻击：毒藤数量 +1 · 范围与毒伤提升",
      apply: (p) => { p.weapons.vines += 1; },
    },
    {
      id: "wep_chain", el: "water", kind: "weapon", wepKey: "chain", name: "液氮雷链", icon: "🌩️", rarity: "cult", weight: 11, max: 5,
      desc: "自动释放冰青雷弧在羊群间疯狂弹跳，群体感电并急冻减速。",
      stat: "新攻击：雷链弹跳 +2 · 伤害与冷却优化",
      apply: (p) => { p.weapons.chain += 1; },
    },
    {
      id: "wep_meteor", el: "fire", kind: "weapon", wepKey: "meteor", name: "红印天火", icon: "☄️", rarity: "cult", weight: 11, max: 5,
      desc: "锁定羊群召唤邪典赤红天火坠落，轰碎地面并点燃四周。",
      stat: "新攻击：天火 +1 颗 · 爆破范围与灼烧强化",
      apply: (p) => { p.weapons.meteor += 1; },
    },
    {
      id: "wep_spikes", el: "earth", kind: "weapon", wepKey: "spikes", name: "石碑裂地", icon: "🪨", rarity: "cult", weight: 11, max: 5,
      desc: "定期撕裂水泥地爆出成排玄武岩碑刺，震晕并掀翻公羊。",
      stat: "新攻击：碑刺 +2 道 · 眩晕与碎物伤害强化",
      apply: (p) => { p.weapons.spikes += 1; },
    },
  ];

  // ====== 7 个开局/可解锁角色 ======
  const ROLES = {
    clerk: {
      id: "clerk",
      name: "行政专员",
      tag: "手枪均衡",
      perk: "稳定精准，标准配枪，5 血均衡开局。",
      hp: 5,
      damage: 34,
      fireRate: 5.4,
      pellets: 1,
      spread: 0.04,
      bulletSpeed: 1060,
      knockback: 390,
      moveSpeed: 342,
      shirt: "#efe6d2",
      tie: "#c91820",
      hair: "#221a15",
      badge: true,
      cost: 0,
      unlockText: "默认解锁",
    },
    guard: {
      id: "guard",
      name: "安保大叔",
      tag: "霰弹破门",
      perk: "破门霰弹 4 弹丸高击退，6 血超肉前排。",
      hp: 6,
      damage: 21,
      fireRate: 2.15,
      pellets: 4,
      spread: 0.24,
      bulletSpeed: 960,
      knockback: 520,
      moveSpeed: 325,
      shirt: "#2d4568",
      tie: "#d6a43e",
      hair: "#3c3834",
      cap: true,
      cost: 0,
      unlockText: "默认解锁",
    },
    coder: {
      id: "coder",
      name: "熬夜码农",
      tag: "高频连射",
      perk: "超快射速压制 + 移速 372，4 血高机动。",
      hp: 4,
      damage: 20,
      fireRate: 9.6,
      pellets: 1,
      spread: 0.085,
      bulletSpeed: 1120,
      knockback: 300,
      moveSpeed: 372,
      shirt: "#3e5948",
      tie: "#f2be49",
      hair: "#1b1615",
      headphones: true,
      cost: 0,
      unlockText: "默认解锁",
    },
    auntie: {
      id: "auntie",
      name: "茶水间大妈",
      tag: "血爆 + 咖啡×2",
      perk: "开局自带「血爆协议」连锁炸体，喝咖啡额外回血。",
      hp: 5,
      damage: 32,
      fireRate: 5.0,
      pellets: 1,
      spread: 0.05,
      bulletSpeed: 1040,
      knockback: 420,
      moveSpeed: 336,
      shirt: "#d97d93",
      tie: "#f2ead8",
      hair: "#3b2c25",
      apron: true,
      gibBoomStart: 1,
      coffeeHealBonus: 1,
      cost: 300,
      unlockText: "单局击杀 60 或 300 羊角币",
    },
    rider: {
      id: "rider",
      name: "外卖骑手",
      tag: "极速 + 跳弹",
      perk: "超高移速 415 + 翻滚冷却 0.6s + 开局跳弹 +2。",
      hp: 4,
      damage: 29,
      fireRate: 6.2,
      pellets: 1,
      spread: 0.06,
      bulletSpeed: 1160,
      knockback: 360,
      moveSpeed: 415,
      shirt: "#e6b82e",
      tie: "#1c1815",
      hair: "#241d17",
      helmet: true,
      dashCdMax: 0.6,
      bouncesStart: 2,
      cost: 450,
      unlockText: "抵达第 4 波 或 450 羊角币",
    },
    cfo: {
      id: "cfo",
      name: "财务主管",
      tag: "双持 + 高暴击",
      perk: "开局双持副枪（2 枪管）+ 30% 暴击 + 经验 ×1.35。",
      hp: 5,
      damage: 26,
      fireRate: 5.2,
      pellets: 1,
      spread: 0.05,
      bulletSpeed: 1080,
      knockback: 390,
      moveSpeed: 346,
      shirt: "#6b1f29",
      tie: "#f2be49",
      hair: "#201916",
      glasses: true,
      gunsStart: 2,
      critStart: 0.3,
      xpMultStart: 1.35,
      cost: 700,
      unlockText: "单局最高连杀 25 或 700 羊角币",
    },
    cultist: {
      id: "cultist",
      name: "狂信实习生",
      tag: "邪典全满",
      perk: "开局双持 + 散射 + 血爆协议，极致清场狂欢！",
      hp: 4,
      damage: 25,
      fireRate: 5.6,
      pellets: 3,
      spread: 0.16,
      bulletSpeed: 1080,
      knockback: 450,
      moveSpeed: 362,
      shirt: "#8c151b",
      tie: "#f2be49",
      hair: "#1a1110",
      horns: true,
      gunsStart: 2,
      gibBoomStart: 1,
      cost: 1000,
      unlockText: "击败黑山羊总监 或 1000 羊角币",
    },
  };

  let selectedRole = "clerk";
  let shakeEnabled = true;
  let showDamageNums = true;
  let runRewarded = false;
  let runBossKills = 0;

  // ====== 黑市考勤处：6 大永久天赋（每项 5 级，支持随时全额重置） ======
  const TALENTS = [
    { id: "hp", name: "防弹工牌", icon: "🪪", desc: "每级开局最大生命 +1", costs: [80, 160, 280, 460, 720] },
    { id: "dmg", name: "走私重弹", icon: "🔫", desc: "每级基础伤害 +10%", costs: [90, 180, 320, 520, 800] },
    { id: "spd", name: "红牛鞋垫", icon: "👟", desc: "每级移速 +6%", costs: [70, 140, 240, 400, 620] },
    { id: "crit", name: "黑眼直觉", icon: "👁️", desc: "每级暴击率 +4%", costs: [80, 160, 280, 460, 720] },
    { id: "xp", name: "加薪磁贴", icon: "🧲", desc: "每级经验获取 +12%", costs: [75, 150, 260, 430, 680] },
    { id: "reroll", name: "公关经费", icon: "💼", desc: "每级开局免费刷新 +1", costs: [100, 200, 360, 560, 880] },
  ];

  let meta = loadMeta();

  const ACHIEVEMENTS = [
    { id: "kills60", title: "清理门禁", desc: "单局击杀 60 只变异羊（解锁茶水间大妈）", check: (m) => m.bestKillsRun >= 60 || m.unlocked.includes("auntie") },
    { id: "wave4", title: "绝命跑单", desc: "抵达第 4 波（解锁外卖骑手）", check: (m) => best.wave >= 4 || m.unlocked.includes("rider") },
    { id: "combo25", title: "账房杀神", desc: "单局最高连杀 25（解锁财务主管）", check: (m) => m.bestCombo >= 25 || m.unlocked.includes("cfo") },
    { id: "bosskill", title: "处决总监", desc: "击败黑山羊部门总监（解锁狂信实习生）", check: (m) => m.bossClears > 0 || m.unlocked.includes("cultist") },
    { id: "lifetime300", title: "血肉收藏家", desc: "累计击杀 300 只羊（奖励 +200 羊角币）", check: (m) => m.lifetimeKills >= 300, bonus: 200 },
  ];

  function loadMeta() {
    const def = { coins: 0, unlocked: ["clerk", "guard", "coder"], bossClears: 0, totalRuns: 0, lifetimeKills: 0, bestCombo: 0, bestKillsRun: 0, achBonusClaimed: [], talents: {} };
    try {
      const raw = localStorage.getItem(META_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return {
        coins: Math.max(0, Number(parsed.coins) || 0),
        unlocked: Array.from(new Set([...def.unlocked, ...(Array.isArray(parsed.unlocked) ? parsed.unlocked : [])])),
        bossClears: Number(parsed.bossClears) || 0,
        totalRuns: Number(parsed.totalRuns) || 0,
        lifetimeKills: Number(parsed.lifetimeKills) || 0,
        bestCombo: Number(parsed.bestCombo) || 0,
        bestKillsRun: Number(parsed.bestKillsRun) || 0,
        achBonusClaimed: Array.isArray(parsed.achBonusClaimed) ? parsed.achBonusClaimed : [],
        talents: parsed.talents && typeof parsed.talents === "object" ? parsed.talents : {},
      };
    } catch (_) {
      return def;
    }
  }

  function totalTalentLevels() {
    return TALENTS.reduce((s, t) => s + Math.min(t.costs.length, Number(meta.talents[t.id]) || 0), 0);
  }

  function canAffordAnyTalent() {
    return TALENTS.some((t) => {
      const lv = Number(meta.talents[t.id]) || 0;
      return lv < t.costs.length && meta.coins >= t.costs[lv];
    });
  }

  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (_) {}
    if (ui.metaCoins) ui.metaCoins.textContent = String(meta.coins);
    if (ui.shopCoins) ui.shopCoins.textContent = String(meta.coins);
    if (ui.metaUnlocked) ui.metaUnlocked.textContent = `${meta.unlocked.length} / ${Object.keys(ROLES).length}`;
    if (ui.menuLoadoutMeta) ui.menuLoadoutMeta.textContent = `${meta.unlocked.length} / ${Object.keys(ROLES).length}`;
    if (ui.menuArchiveMeta) {
      const doneCount = ACHIEVEMENTS.filter((a) => a.check(meta)).length;
      ui.menuArchiveMeta.textContent = `${doneCount} / ${ACHIEVEMENTS.length}`;
    }
    if (ui.menuShopMeta) {
      ui.menuShopMeta.textContent = `${totalTalentLevels()} / ${TALENTS.length * 5}`;
    }
    if (ui.shopDot) ui.shopDot.hidden = !canAffordAnyTalent();
  }

  function renderShop() {
    if (!ui.shopGrid) return;
    if (ui.shopCoins) ui.shopCoins.textContent = String(meta.coins);
    ui.shopGrid.innerHTML = "";
    TALENTS.forEach((t) => {
      const lv = Math.min(t.costs.length, Number(meta.talents[t.id]) || 0);
      const maxed = lv >= t.costs.length;
      const cost = maxed ? 0 : t.costs[lv];
      const card = document.createElement("div");
      card.className = `talent-card${maxed ? " maxed" : ""}`;
      const pips = Array.from({ length: t.costs.length }, (_, i) => `<span class="talent-pip${i < lv ? " on" : ""}"></span>`).join("");
      card.innerHTML = `
        <div class="talent-head">
          <span class="talent-icon">${t.icon}</span>
          <span class="talent-lv">${maxed ? "已满级" : `Lv.${lv} / ${t.costs.length}`}</span>
        </div>
        <div class="talent-name">${t.name}</div>
        <div class="talent-desc">${t.desc}</div>
        <div class="talent-pips">${pips}</div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "talent-buy";
      btn.disabled = maxed || meta.coins < cost;
      btn.textContent = maxed ? "已拉满" : `🪙 ${cost} 升级`;
      btn.addEventListener("click", () => {
        if (maxed || meta.coins < cost) return;
        meta.coins -= cost;
        meta.talents[t.id] = lv + 1;
        saveMeta();
        Audio.init();
        Audio.playLevelUp();
        renderShop();
      });
      card.appendChild(btn);
      ui.shopGrid.appendChild(card);
    });
  }

  function resetAllTalents() {
    let refund = 0;
    TALENTS.forEach((t) => {
      const lv = Math.min(t.costs.length, Number(meta.talents[t.id]) || 0);
      for (let i = 0; i < lv; i++) refund += t.costs[i];
    });
    if (refund <= 0) return;
    meta.coins += refund;
    meta.talents = {};
    saveMeta();
    Audio.init();
    Audio.playCardPick();
    renderShop();
  }

  function isRoleUnlocked(id) {
    return meta.unlocked.includes(id);
  }

  function settleRunRewards(won) {
    if (runRewarded) return { earned: 0, unlockedNames: [] };
    runRewarded = true;
    const mode = MODES[selectedMode] || MODES.campaign;
    const baseCoins = totalKills * 2 + Math.max(0, wave - 1) * 26 + runBossKills * 120 + Math.floor(maxCombo * 1.6) + (won ? 100 : 0);
    const earned = Math.max(0, Math.round(baseCoins * mode.coinMult));
    meta.coins += earned;
    meta.totalRuns += 1;
    meta.lifetimeKills += totalKills;
    if (maxCombo > meta.bestCombo) meta.bestCombo = maxCombo;
    if (totalKills > meta.bestKillsRun) meta.bestKillsRun = totalKills;
    if (won) meta.bossClears += 1;

    const newly = [];
    const tryUnlock = (id) => {
      if (!meta.unlocked.includes(id)) {
        meta.unlocked.push(id);
        newly.push(ROLES[id].name);
      }
    };
    if (totalKills >= 60) tryUnlock("auntie");
    if (wave >= 4) tryUnlock("rider");
    if (maxCombo >= 25) tryUnlock("cfo");
    if (runBossKills > 0 || won) tryUnlock("cultist");

    let bonusCoins = 0;
    ACHIEVEMENTS.forEach((a) => {
      if (a.bonus && a.check(meta) && !meta.achBonusClaimed.includes(a.id)) {
        meta.achBonusClaimed.push(a.id);
        meta.coins += a.bonus;
        bonusCoins += a.bonus;
      }
    });

    saveMeta();
    return { earned: earned + bonusCoins, unlockedNames: newly };
  }

  function drawRolePortrait(targetCanvas, roleId) {
    if (!targetCanvas) return;
    const role = ROLES[roleId] || ROLES.clerk;
    const c = targetCanvas.getContext("2d");
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    c.clearRect(0, 0, w, h);
    c.save();
    c.translate(w * 0.5, h * 0.52);
    const s = Math.min(w, h) / 56;
    c.scale(s, s);
    c.rotate(-0.22);

    // 衬衫/制服肩部
    c.fillStyle = role.shirt;
    c.strokeStyle = "#120d0a";
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(-11, -17);
    c.quadraticCurveTo(5, -21, 13, -12);
    c.lineTo(14, 0);
    c.lineTo(13, 12);
    c.quadraticCurveTo(5, 21, -11, 17);
    c.quadraticCurveTo(-16, 0, -11, -17);
    c.closePath();
    c.fill();
    c.stroke();

    // 领带
    c.fillStyle = role.tie;
    c.beginPath();
    c.moveTo(2, -4); c.lineTo(15, 0); c.lineTo(2, 4); c.closePath();
    c.fill();

    // 枪口微露
    c.fillStyle = "#3a3634";
    c.strokeStyle = "#0e0a08";
    c.lineWidth = 1.8;
    c.fillRect(10, -13, 16, 7);
    c.strokeRect(10, -13, 16, 7);
    if (role.gunsStart >= 2) {
      c.fillRect(10, 6, 16, 7);
      c.strokeRect(10, 6, 16, 7);
    }

    // 头部与特征
    c.fillStyle = "#e6be9c";
    c.strokeStyle = "#140f0c";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 10.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = "#18100c";
    c.fillRect(5, -4.5, 2.5, 2.4);
    c.fillRect(5, 2.1, 2.5, 2.4);
    if (role.glasses) {
      c.strokeStyle = "#f2be49";
      c.lineWidth = 1.5;
      c.strokeRect(4, -5.8, 4.5, 4.8);
      c.strokeRect(4, 1, 4.5, 4.8);
    }

    if (role.cap) {
      c.fillStyle = "#1d2f4a";
      c.beginPath(); c.arc(-1, 0, 10.8, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(7, 0, 7, 8.5, 0, -Math.PI / 2, Math.PI / 2); c.fill();
      c.fillStyle = "#f2be49";
      c.beginPath(); c.arc(3, 0, 2.4, 0, Math.PI * 2); c.fill();
    } else if (role.helmet) {
      c.fillStyle = "#f2c12e";
      c.beginPath(); c.arc(-1, 0, 11.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#222"; c.fillRect(4, -7.5, 5, 15);
      c.fillStyle = "#fff"; c.fillRect(-7, -3, 7, 6);
    } else {
      c.fillStyle = role.hair;
      c.beginPath();
      c.arc(-2.5, 0, 10, Math.PI * 0.45, Math.PI * 1.55);
      c.quadraticCurveTo(5, -6, 3, -9);
      c.quadraticCurveTo(2, 0, 3, 9);
      c.quadraticCurveTo(5, 6, -2.5, 9.8);
      c.closePath();
      c.fill();
      if (role.apron) {
        c.fillStyle = "#f5a6c2";
        c.beginPath();
        c.arc(-6, -5, 3, 0, Math.PI * 2);
        c.arc(-8, 1, 3, 0, Math.PI * 2);
        c.arc(-5, 6, 3, 0, Math.PI * 2);
        c.fill();
      } else if (role.horns) {
        c.strokeStyle = "#efe6d2";
        c.lineWidth = 3.2;
        c.beginPath();
        c.moveTo(0, -7); c.quadraticCurveTo(-8, -16, -13, -10);
        c.moveTo(0, 7); c.quadraticCurveTo(-8, 16, -13, 10);
        c.stroke();
      } else if (role.headphones) {
        c.fillStyle = "#f2be49";
        c.fillRect(-5, -13, 6, 5);
        c.fillRect(-5, 8, 6, 5);
      }
    }
    c.restore();
  }

  function renderRoleMenu() {
    // 1) 主菜单出战考勤卡预览
    const activeRole = ROLES[selectedRole] || ROLES.clerk;
    const playRole = isRoleUnlocked(activeRole.id) ? activeRole : ROLES.clerk;
    if (ui.ticketRoleName) ui.ticketRoleName.textContent = playRole.name;
    if (ui.ticketModeBadge) ui.ticketModeBadge.textContent = (MODES[selectedMode] || MODES.campaign).name;
    if (ui.ticketRoleTag) ui.ticketRoleTag.textContent = `${playRole.tag} · ${playRole.hp} 血`;
    drawRolePortrait(ui.ticketPortrait, playRole.id);

    // 2) 土豆兄弟风格角色头像方格
    if (ui.roleSelector) {
      ui.roleSelector.innerHTML = "";
      Object.values(ROLES).forEach((r) => {
        const unlocked = isRoleUnlocked(r.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `roster-card${unlocked ? "" : " locked"}${selectedRole === r.id ? " active" : ""}`;
        const pc = document.createElement("canvas");
        pc.width = 72; pc.height = 72;
        pc.className = "roster-canvas";
        drawRolePortrait(pc, r.id);
        const nameEl = document.createElement("span");
        nameEl.className = "roster-card-name";
        nameEl.textContent = `${unlocked ? "" : "🔒 "}${r.name}`;
        const metaEl = document.createElement("span");
        metaEl.className = "roster-card-meta";
        metaEl.textContent = unlocked ? r.tag : `${r.cost} 币`;
        btn.appendChild(pc);
        btn.appendChild(nameEl);
        btn.appendChild(metaEl);
        btn.addEventListener("click", () => {
          selectedRole = r.id;
          Audio.init();
          Audio.playCardPick();
          renderRoleMenu();
        });
        ui.roleSelector.appendChild(btn);
      });
    }

    // 3) 角色详情卡与属性条
    const cur = activeRole;
    const unlocked = isRoleUnlocked(cur.id);
    if (ui.detailRoleName) ui.detailRoleName.textContent = cur.name;
    if (ui.detailRoleStatus) {
      ui.detailRoleStatus.textContent = unlocked ? "已解锁 · 可出战" : `未解锁 · ${cur.unlockText}`;
      ui.detailRoleStatus.classList.toggle("locked", !unlocked);
    }
    if (ui.roleDetail) ui.roleDetail.textContent = cur.perk;
    drawRolePortrait(ui.detailPortrait, cur.id);

    if (ui.detailStatBars) {
      const bars = [
        ["生命", clamp((cur.hp / 8) * 100, 15, 100), `${cur.hp} HP`],
        ["单发火力", clamp(((cur.damage * cur.pellets) / 90) * 100, 18, 100), cur.pellets > 1 ? `${cur.damage}×${cur.pellets}` : String(cur.damage)],
        ["射速", clamp((cur.fireRate / 10) * 100, 18, 100), `${cur.fireRate.toFixed(1)}/s`],
        ["移速", clamp(((cur.moveSpeed - 260) / 170) * 100, 18, 100), String(cur.moveSpeed)],
      ];
      ui.detailStatBars.innerHTML = bars.map(([lbl, pct, val]) => `
        <div class="stat-bar-row">
          <div style="display:flex;justify-content:space-between"><span>${lbl}</span><strong style="color:#f2be49">${val}</strong></div>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `).join("");
    }

    if (ui.btnLoadoutAction) {
      const lbl = ui.btnLoadoutAction.querySelector(".btn-label");
      if (lbl) {
        if (unlocked) lbl.textContent = `出战 · ${cur.name}`;
        else if (meta.coins >= cur.cost) lbl.textContent = `花 ${cur.cost} 羊角币解锁`;
        else lbl.textContent = `还差 ${cur.cost - meta.coins} 羊角币`;
      }
    }

    saveMeta();
  }

  function renderArchive() {
    if (ui.archiveStats) {
      const items = [
        ["总游玩场次", meta.totalRuns],
        ["累计击杀", meta.lifetimeKills],
        ["最高波次", best.wave],
        ["单局最高击杀", Math.max(best.kills, meta.bestKillsRun)],
        ["最高连杀", meta.bestCombo],
        ["处决总监次数", meta.bossClears],
      ];
      ui.archiveStats.innerHTML = items.map(([k, v]) => `
        <div class="archive-stat-box"><span>${k}</span><strong>${v}</strong></div>
      `).join("");
    }
    if (ui.achievementList) {
      ui.achievementList.innerHTML = ACHIEVEMENTS.map((a) => {
        const done = a.check(meta);
        return `
          <div class="ach-row${done ? " done" : ""}">
            <div>
              <div class="ach-title">${done ? "✓ " : ""}${a.title}</div>
              <div class="ach-desc">${a.desc}</div>
            </div>
            <div class="ach-status">${done ? "已达成" : "进行中"}</div>
          </div>
        `;
      }).join("");
    }
  }

  // ====== 场景障碍物与可破坏道具（按地图尺寸动态生成） ======
  let PILLARS = [];
  let LAMP_POSTS = [];

  function applyModeArena(modeId) {
    const mode = MODES[modeId] || MODES.campaign;
    WORLD_W = mode.w;
    WORLD_H = mode.h;
    BOSS_WAVE = mode.bossWave;
    resetDecalChunks();
    groundCanvas.width = WORLD_W;
    groundCanvas.height = WORLD_H;

    const px = Math.round(WORLD_W * 0.24);
    const py = Math.round(WORLD_H * 0.26);
    PILLARS = [
      { x: px, y: py, w: 118, h: 68, kind: "planter" },
      { x: WORLD_W - px - 118, y: py, w: 118, h: 68, kind: "planter" },
      { x: px, y: WORLD_H - py - 68, w: 118, h: 68, kind: "barrier" },
      { x: WORLD_W - px - 118, y: WORLD_H - py - 68, w: 118, h: 68, kind: "barrier" },
    ];
    if (mode.id === "campaign") {
      // 30关大广场多两座中央侧边掩体
      PILLARS.push(
        { x: Math.round(WORLD_W * 0.5 - 64), y: Math.round(WORLD_H * 0.21), w: 128, h: 62, kind: "barrier" },
        { x: Math.round(WORLD_W * 0.5 - 64), y: Math.round(WORLD_H * 0.79 - 62), w: 128, h: 62, kind: "barrier" }
      );
    }

    LAMP_POSTS = [
      { x: Math.round(WORLD_W * 0.18), y: Math.round(WORLD_H * 0.19) },
      { x: Math.round(WORLD_W * 0.82), y: Math.round(WORLD_H * 0.19) },
      { x: Math.round(WORLD_W * 0.18), y: Math.round(WORLD_H * 0.81) },
      { x: Math.round(WORLD_W * 0.82), y: Math.round(WORLD_H * 0.81) },
      { x: Math.round(WORLD_W * 0.5), y: Math.round(WORLD_H * 0.5) },
    ];

    buildArenaGround();
  }

  // ====== 游戏全局状态 ======
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const ZOOM_KEY = "cult_sheep_overtime_zoom_v1";
  let zoomPref = "auto"; // auto | near | close | wide
  try {
    const zSaved = localStorage.getItem(ZOOM_KEY);
    if (["auto", "near", "close", "wide"].includes(zSaved)) zoomPref = zSaved;
  } catch (_) {}
  let camZoom = 1.0;

  function computeCamZoom() {
    if (zoomPref === "wide") return 1.0;
    if (zoomPref === "near") return 1.35;
    if (zoomPref === "close") return 1.6;
    // auto：桌面保持 1.0；手机横屏/矮屏自动放大到接近电脑版的物体占比，告别“远处小人”！
    if (touchMode) return clamp(580 / Math.max(300, vh), 1.32, 1.52);
    if (vh <= 520) return clamp(560 / Math.max(300, vh), 1.22, 1.44);
    return 1.0;
  }

  function syncZoomUI() {
    camZoom = computeCamZoom();
    const labelMap = { auto: "自动", near: "放大", close: "超近", wide: "远景" };
    if (ui.zoomState) ui.zoomState.textContent = labelMap[zoomPref] || "自动";
  }

  const keys = new Set();
  const mouse = { x: vw / 2, y: vh / 2, down: false, rightDown: false };
  let autoFire = false;
  let touchMode = window.matchMedia && window.matchMedia("(pointer: coarse)").matches && "ontouchstart" in window;
  let autoPausedForPortrait = false;
  let lockedTarget = null;
  const moveStick = { active: false, id: null, sx: 0, sy: 0, x: 0, y: 0, dx: 0, dy: 0, maxR: 54 };
  const aimStick = { active: false, id: null, sx: 0, sy: 0, x: 0, y: 0, dx: 0, dy: 0, maxR: 50 };

  function enableTouchMode() {
    if (touchMode) return;
    touchMode = true;
    document.body.classList.add("touch-mode");
    camZoom = computeCamZoom();
    if (!autoFire) {
      autoFire = true;
      ui.autoFireState.textContent = "开";
      ui.btnAutoFire.classList.add("on");
    }
    syncTouchChrome();
  }

  function syncTouchChrome() {
    document.body.classList.toggle("touch-mode", touchMode);
    if (ui.touchControls) ui.touchControls.hidden = !(touchMode && gameState === "playing");
    if (ui.btnPause) ui.btnPause.hidden = gameState !== "playing";
    syncOrientationLock();
  }

  function syncOrientationLock() {
    const isPortrait = vh > vw;
    const shouldBlock = touchMode && isPortrait;
    document.body.classList.toggle("portrait-locked", shouldBlock);
    if (shouldBlock && gameState === "playing") {
      autoPausedForPortrait = true;
      setScreen("pause");
    } else if (!shouldBlock && autoPausedForPortrait && gameState === "pause") {
      autoPausedForPortrait = false;
      setScreen("playing");
    }
  }

  function tryLockLandscape() {
    if (!touchMode) return;
    try {
      if (screen.orientation && typeof screen.orientation.lock === "function") {
        screen.orientation.lock("landscape").catch(() => {});
      }
    } catch (_) {}
  }

  function findNearestEnemy(fromX, fromY) {
    let bestE = null;
    let bestD = Infinity;
    for (const e of enemies) {
      const d = dist(fromX, fromY, e.x, e.y);
      if (d < bestD) { bestD = d; bestE = e; }
    }
    return bestE;
  }
  let gameState = "title"; // title | playing | upgrade | pause | gameover | victory
  let rafId = null;
  let lastTs = 0;
  let elapsed = 0;
  let hitstop = 0;
  let slowmo = 0;
  let shakeTrauma = 0;
  let shakeDirX = 0;
  let shakeDirY = 0;
  let lastBoomFeedbackAt = -1;
  let bannerTimer = 0;
  let muzzleFlash = 0;
  let muzzleX = 0;
  let muzzleY = 0;
  let bossDefeatedOnce = false;
  let endlessMode = false;

  const cam = { x: WORLD_W / 2, y: WORLD_H / 2 };

  // 玩家
  let player = null;
  // 实体数组
  let enemies = [];
  let bullets = [];
  let enemyBullets = [];
  let gems = [];
  let particles = [];
  let gibs = [];
  let casings = [];
  let floatTexts = [];
  let hazards = []; // 酸液滩
  let shockwaves = [];
  let props = []; // 可破坏办公杂物
  let supplies = []; // 场中刷新的咖啡/急救补给
  let chests = []; // Boss 掉落的黑市黄金秘匣（回血+羊角币+额外三选一！）
  let pendingSpawns = []; // 地面召唤预警圈，避免凭空刷脸
  let pendingExplosions = []; // 延迟爆炸队列，彻底杜绝连锁递归与数组越界卡屏
  let ambientMotes = []; // 广场漂浮灰烬与浮尘
  let unlockedSynergies = new Set();
  // 五行独立武器视觉特效池
  let vineEffects = [];
  let lightningEffects = [];
  let meteorWarnings = [];
  let spikeEffects = [];
  let bladeAngle = 0;
  let bladeTrailAlpha = 0;
  let minimapTimer = 0;
  const hudCache = {};
  let supplyTimer = 10;
  let footprintTimer = 0;
  let bloodFootTimer = 0;
  let meleeArc = null;
  let currentEvent = null; // 无尽/高压波次随机邪典事件词条
  let midWaveRushDone = false;

  const ENDLESS_EVENTS = [
    { id: "bloodrush", name: "🩸 血雾狂潮", desc: "羊群移速 +25% · 羊角币 ×1.5", speedMult: 1.25, coinBonus: 1.5 },
    { id: "bombernight", name: "💣 自爆之夜", desc: "自爆毛球羊激增 · 连环爆翻全场", bomberBoost: true },
    { id: "cultmeet", name: "🔔 祭司集会", desc: "红袍祭司翻倍 · 优先点杀断召唤", acolyteBoost: true },
    { id: "overtime", name: "⚡ 加班狂热", desc: "本波射速 +35% · 咖啡补给翻倍", rofMult: 1.35, supplyFast: true },
    { id: "acidrain", name: "☠ 酸雨茶水间", desc: "吐酸毒羊成群 · 小心脚下毒滩", spitterBoost: true },
    { id: "stampede", name: "🐏 角撞踩踏", desc: "角撞公羊扎堆 · 满场红线预警", ramBoost: true },
    { id: "goldshift", name: "💰 黄金考勤", desc: "本波经验 ×1.8 · 连升叠神装", xpMult: 1.8 },
  ];

  // 波次与计数
  let wave = 1;
  let waveTimeLeft = 24;
  let waveSpawnTimer = 0;
  let waveKills = 0;
  let totalKills = 0;
  let combo = 0;
  let comboTimer = 0;
  let maxCombo = 0;
  let rerolls = 1;
  let pendingDrafts = 0;
  let activeChoices = [];
  let best = loadBest();

  // 动态封面专用状态
  const titleScene = {
    eyes: [],
    motes: [],
    papers: [],
    ties: [],
    time: 0,
  };

  function loadBest() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { wave: 1, kills: 0 };
    } catch (_) {
      return { wave: 1, kills: 0 };
    }
  }

  function saveBest() {
    if (wave > best.wave || (wave === best.wave && totalKills > best.kills)) {
      best = { wave: Math.max(best.wave, wave), kills: Math.max(best.kills, totalKills) };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(best)); } catch (_) {}
    }
    if (best.kills > 0) {
      ui.bestRecord.hidden = false;
      ui.bestWave.textContent = String(best.wave);
      ui.bestKills.textContent = String(best.kills);
    }
  }

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    // DPR 上限 1.5：高分屏下依然锐利，同时大幅减少约 44% 像素填充压力
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = vw + "px";
    canvas.style.height = vh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camZoom = computeCamZoom();
    if (typeof syncOrientationLock === "function") syncOrientationLock();
  }

  // ====== 绘制静态开阔办公广场底图 ======
  function buildArenaGround() {
    const g = groundCtx;
    g.fillStyle = "#2b251f";
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // 柔和沥青斑驳阴影 + 细密颗粒（避免明显圆形色块边界）
    for (let i = 0; i < 65; i++) {
      const x = rand(0, WORLD_W);
      const y = rand(0, WORLD_H);
      const r = rand(90, 240);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const isLight = Math.random() > 0.52;
      grad.addColorStop(0, isLight ? "rgba(255,235,195,0.035)" : "rgba(0,0,0,0.14)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 2400; i++) {
      const x = rand(WALL_PAD, WORLD_W - WALL_PAD);
      const y = rand(WALL_PAD, WORLD_H - WALL_PAD);
      g.fillStyle = Math.random() > 0.5 ? "rgba(235,220,185,0.055)" : "rgba(0,0,0,0.18)";
      g.fillRect(x, y, rand(1.5, 3), rand(1.5, 3));
    }

    // 广场方格伸缩缝
    g.strokeStyle = "rgba(18, 14, 10, 0.36)";
    g.lineWidth = 2;
    for (let x = WALL_PAD; x < WORLD_W - WALL_PAD; x += 120) {
      g.beginPath();
      g.moveTo(x, WALL_PAD);
      g.lineTo(x, WORLD_H - WALL_PAD);
      g.stroke();
    }
    for (let y = WALL_PAD; y < WORLD_H - WALL_PAD; y += 120) {
      g.beginPath();
      g.moveTo(WALL_PAD, y);
      g.lineTo(WORLD_W - WALL_PAD, y);
      g.stroke();
    }

    // 褪色黄色停车位线（上班处停车场广场感）
    g.strokeStyle = "rgba(176, 138, 56, 0.34)";
    g.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      const px = 190 + i * 220;
      g.beginPath();
      g.moveTo(px, WALL_PAD + 10);
      g.lineTo(px, WALL_PAD + 135);
      g.stroke();

      g.beginPath();
      g.moveTo(px, WORLD_H - WALL_PAD - 10);
      g.lineTo(px, WORLD_H - WALL_PAD - 135);
      g.stroke();
    }

    // 中央褪色斑马线
    g.fillStyle = "rgba(225, 212, 180, 0.14)";
    for (let i = 0; i < 6; i++) {
      g.fillRect(WORLD_W / 2 - 190 + i * 68, WALL_PAD + 150, 42, 16);
      g.fillRect(WORLD_W / 2 - 190 + i * 68, WORLD_H - WALL_PAD - 166, 42, 16);
    }

    // 中央邪典化公司徽标 + 粉笔五芒星祭坛纹
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = "rgba(179, 19, 27, 0.35)";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 155, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, 178, 0, Math.PI * 2);
    g.stroke();

    // 倒五芒星
    g.strokeStyle = "rgba(201, 24, 32, 0.28)";
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
      const px = Math.cos(a) * 150;
      const py = Math.sin(a) * 150;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();

    g.fillStyle = "rgba(242, 190, 73, 0.12)";
    g.font = "900 42px Impact, 'Microsoft YaHei', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("打卡处", 0, 0);
    g.restore();

    // 围栏边缘警示条纹
    g.fillStyle = "#171310";
    g.fillRect(0, 0, WORLD_W, WALL_PAD);
    g.fillRect(0, WORLD_H - WALL_PAD, WORLD_W, WALL_PAD);
    g.fillRect(0, 0, WALL_PAD, WORLD_H);
    g.fillRect(WORLD_W - WALL_PAD, 0, WALL_PAD, WORLD_H);

    // 斑马警示内边
    g.save();
    g.strokeStyle = "#b58b2d";
    g.lineWidth = 8;
    g.setLineDash([28, 22]);
    g.strokeRect(WALL_PAD - 4, WALL_PAD - 4, WORLD_W - (WALL_PAD - 4) * 2, WORLD_H - (WALL_PAD - 4) * 2);
    g.restore();

    g.strokeStyle = "#5c4c3c";
    g.lineWidth = 3;
    g.strokeRect(WALL_PAD, WALL_PAD, WORLD_W - WALL_PAD * 2, WORLD_H - WALL_PAD * 2);

    // 顶部“公司正门 / 打卡区”牌匾
    g.fillStyle = "#261b18";
    g.fillRect(WORLD_W / 2 - 140, 6, 280, 30);
    g.strokeStyle = "#f2be49";
    g.lineWidth = 2;
    g.strokeRect(WORLD_W / 2 - 140, 6, 280, 30);
    g.fillStyle = "#ff4a4f";
    g.font = "900 16px 'Microsoft YaHei', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("▲  血角集团 · 夜间加班入口  ▲", WORLD_W / 2, 22);

    // 地面引导箭头与旧标语（增强上班处叙事）
    g.save();
    g.fillStyle = "rgba(235, 224, 198, 0.14)";
    g.font = "900 22px 'Microsoft YaHei', sans-serif";
    g.textAlign = "center";
    g.fillText("← 会议室", Math.round(WORLD_W * 0.2), Math.round(WORLD_H * 0.5));
    g.fillText("茶水间 →", Math.round(WORLD_W * 0.8), Math.round(WORLD_H * 0.5));
    g.fillText("↑ 紧急通道", Math.round(WORLD_W * 0.5), Math.round(WORLD_H * 0.16));
    g.fillText("EXIT ↓", Math.round(WORLD_W * 0.5), Math.round(WORLD_H * 0.86));
    g.restore();

    // 左上路边废弃公司白色面包车（仅作背景地标，不挡走位）
    g.save();
    g.translate(150, 96);
    g.rotate(-0.08);
    g.fillStyle = "rgba(0,0,0,0.42)";
    g.fillRect(-62, -26, 134, 62);
    g.fillStyle = "#cfc8ba";
    g.strokeStyle = "#1c1612";
    g.lineWidth = 3;
    g.beginPath();
    drawRoundRect(g, -66, -32, 132, 58, 8);
    g.fill();
    g.stroke();
    // 裂纹前挡风玻璃
    g.fillStyle = "#3a4954";
    g.fillRect(30, -25, 24, 44);
    g.strokeStyle = "rgba(255,255,255,0.45)";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(42, -12); g.lineTo(35, -2); g.lineTo(48, 8);
    g.stroke();
    // 车顶“血角速递”标识与血污
    g.fillStyle = "#9c1016";
    g.font = "900 13px 'Microsoft YaHei', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("血角物流", -16, -2);
    g.fillStyle = "rgba(150, 18, 22, 0.55)";
    g.beginPath();
    g.arc(54, -22, 12, 0, Math.PI * 2);
    g.fill();
    // 车灯
    g.fillStyle = "rgba(255, 220, 120, 0.72)";
    g.fillRect(62, -24, 5, 9);
    g.fillRect(62, 10, 5, 9);
    g.fillStyle = "#c91820";
    g.fillRect(-68, -24, 4, 10);
    g.fillRect(-68, 9, 4, 10);
    g.restore();

    // 右上废弃打卡机/保安亭底座
    g.save();
    g.translate(WORLD_W - 140, 86);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(-44, -26, 94, 58);
    g.fillStyle = "#3a3531";
    g.strokeStyle = "#16110e";
    g.lineWidth = 3;
    g.fillRect(-48, -30, 92, 54);
    g.strokeRect(-48, -30, 92, 54);
    g.fillStyle = "#f2be49";
    g.font = "900 11px 'Microsoft YaHei', sans-serif";
    g.textAlign = "center";
    g.fillText("考勤机", -2, -2);
    g.fillStyle = "#ff2b33";
    g.beginPath();
    g.arc(32, -18, 4.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 初始陈年血迹点缀
    for (let i = 0; i < 18; i++) {
      const bx = rand(WALL_PAD + 40, WORLD_W - WALL_PAD - 40);
      const by = rand(WALL_PAD + 40, WORLD_H - WALL_PAD - 40);
      g.fillStyle = "rgba(105, 14, 18, 0.28)";
      g.beginPath();
      g.arc(bx, by, rand(6, 22), 0, Math.PI * 2);
      g.fill();
    }
  }

  // 生成可破坏办公杂物
  function spawnProps() {
    props = [];
    const kinds = ["box", "crate", "cooler", "plant", "chair"];
    let tries = 0;
    while (props.length < 22 && tries < 220) {
      tries++;
      const x = rand(WALL_PAD + 95, WORLD_W - WALL_PAD - 95);
      const y = rand(WALL_PAD + 95, WORLD_H - WALL_PAD - 95);
      if (dist(x, y, WORLD_W / 2, WORLD_H / 2) < 170) continue;
      if (PILLARS.some((p) => x > p.x - 40 && x < p.x + p.w + 40 && y > p.y - 40 && y < p.y + p.h + 40)) continue;
      if (props.some((pr) => dist(x, y, pr.x, pr.y) < 75)) continue;
      const kind = pick(kinds);
      props.push({
        x,
        y,
        r: kind === "crate" ? 20 : kind === "box" ? 17 : 15,
        hp: kind === "crate" ? 32 : 16,
        kind,
        rot: rand(-0.4, 0.4),
        flash: 0,
      });
    }
  }

  // 预先摆点散落文件到持久画布，增加“上班处”质感
  function scatterInitialPapers() {
    resetDecalChunks();
    for (let i = 0; i < 42; i++) {
      const px = rand(WALL_PAD + 30, WORLD_W - WALL_PAD - 30);
      const py = rand(WALL_PAD + 30, WORLD_H - WALL_PAD - 30);
      stampPaper(px, py, rand(0, Math.PI * 2), 0.72);
    }
  }

  function stampPaper(x, y, rot, alpha = 0.85) {
    forDecalArea(x, y, 22, (c, ox, oy) => {
      c.save();
      c.translate(x - ox, y - oy);
      c.rotate(rot);
      c.fillStyle = `rgba(235, 226, 204, ${alpha})`;
      c.fillRect(-7, -9, 14, 18);
      c.fillStyle = "rgba(80, 68, 56, 0.35)";
      c.fillRect(-4, -5, 8, 2);
      c.fillRect(-4, -1, 8, 2);
      c.fillRect(-4, 3, 5, 2);
      c.restore();
    });
  }

  function drawOrganicBlob(c, cx, cy, baseR, seedLobes = 8, stretchX = 1, stretchY = 1, rot = 0) {
    c.save();
    c.translate(cx, cy);
    c.rotate(rot);
    c.scale(stretchX, stretchY);
    const pts = [];
    for (let i = 0; i < seedLobes; i++) {
      const a = (i / seedLobes) * Math.PI * 2;
      const r = baseR * rand(0.62, 1.28);
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    c.beginPath();
    const last = pts[pts.length - 1];
    c.moveTo((last.x + pts[0].x) * 0.5, (last.y + pts[0].y) * 0.5);
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      c.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  function stampBlood(x, y, size, count = 4, color = "#9c1016", dirX = 0, dirY = 0) {
    if (size < 16 && bloodStampsThisFrame >= 6) return;
    bloodStampsThisFrame++;
    const isAcid = color === "#5fa630" || color === "#5ea832";
    const rimCol = isAcid ? "#223b10" : "#3a0406";
    const midCol = isAcid ? "#4f9121" : "#6e080d";
    const topCol = isAcid ? "#9bf054" : "#b8141c";
    const hasDir = Math.hypot(dirX, dirY) > 0.1;
    const baseAng = hasDir ? Math.atan2(dirY, dirX) : rand(0, Math.PI * 2);

    // 预计算飞溅子滴，确保跨分块边界时两边形状完全一致
    const drops = [];
    const dropCnt = Math.min(12, count + 2);
    for (let i = 0; i < dropCnt; i++) {
      const ang = baseAng + (hasDir ? rand(-0.95, 0.95) : rand(-Math.PI, Math.PI));
      const d = size * (hasDir ? rand(0.45, 2.2) : rand(0.25, 1.3));
      drops.push({
        x: x + Math.cos(ang) * d,
        y: y + Math.sin(ang) * d,
        r: size * rand(0.09, 0.24),
        ang,
        streak: hasDir && i % 2 === 0,
        lenMult: rand(1.9, 3.4),
        col: i % 3 === 0 ? rimCol : i % 2 === 0 ? midCol : topCol,
        a: rand(0.56, 0.88),
      });
    }
    const pad = size * 2.5 + 16;

    forDecalArea(x, y, pad, (dc, ox, oy) => {
      const lx = x - ox;
      const ly = y - oy;
      dc.save();
      if (size >= 14) {
        dc.globalAlpha = 0.78;
        dc.fillStyle = rimCol;
        drawOrganicBlob(dc, lx, ly, size * 0.84, 8, hasDir ? 1.22 : 1.04, 0.92, baseAng);
        dc.globalAlpha = 0.85;
        dc.fillStyle = midCol;
        drawOrganicBlob(dc, lx + 1.2, ly - 1.0, size * 0.65, 7, hasDir ? 1.16 : 1.0, 0.88, baseAng);
        dc.globalAlpha = 0.52;
        dc.fillStyle = topCol;
        drawOrganicBlob(dc, lx - 1.4, ly + 1.2, size * 0.36, 6, 1.08, 0.85, baseAng);
        dc.globalAlpha = 0.22;
        dc.fillStyle = isAcid ? "#e8ffbd" : "#ff9b9e";
        dc.beginPath();
        dc.ellipse(lx - size * 0.18, ly - size * 0.16, size * 0.14, size * 0.06, baseAng - 0.3, 0, Math.PI * 2);
        dc.fill();
      }
      for (let i = 0; i < drops.length; i++) {
        const dp = drops[i];
        const dx = dp.x - ox;
        const dy = dp.y - oy;
        dc.globalAlpha = dp.a;
        dc.fillStyle = dp.col;
        if (dp.streak) {
          dc.save();
          dc.translate(dx, dy);
          dc.rotate(dp.ang);
          dc.beginPath();
          dc.ellipse(0, 0, dp.r * dp.lenMult, dp.r * 0.6, 0, 0, Math.PI * 2);
          dc.fill();
          dc.restore();
        } else {
          dc.beginPath();
          dc.arc(dx, dy, dp.r, 0, Math.PI * 2);
          dc.fill();
        }
      }
      dc.restore();
    });
  }

  function stampBloodSpray(x, y, dirX, dirY, power = 1, isAcid = false) {
    if (bloodStampsThisFrame >= 6 && power < 1.3) return;
    bloodStampsThisFrame++;
    const ang = Math.atan2(dirY, dirX);
    const len = 20 + power * 24;
    const streaks = [];
    for (let i = 0; i < 5; i++) {
      const a = ang + rand(-0.55, 0.55);
      const d = rand(len * 0.2, len * 1.15);
      const r = rand(2.2, 5.0) * (0.7 + power * 0.25);
      streaks.push({
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        a,
        rx: r * rand(2.0, 3.6),
        ry: r * 0.55,
        al: rand(0.45, 0.8),
        col: isAcid ? (i % 2 ? "#4f9121" : "#82de48") : (i % 3 === 0 ? "#470508" : "#a81118"),
      });
    }
    forDecalArea(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, len + 20, (dc, ox, oy) => {
      dc.save();
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        dc.globalAlpha = s.al;
        dc.fillStyle = s.col;
        dc.save();
        dc.translate(s.x - ox, s.y - oy);
        dc.rotate(s.a);
        dc.beginPath();
        dc.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
        dc.fill();
        dc.restore();
      }
      dc.restore();
    });
  }

  function stampWool(x, y, count = 3) {
    const tufts = [];
    for (let i = 0; i < count; i++) {
      tufts.push({
        x: x + rand(-22, 22),
        y: y + rand(-22, 22),
        r: rand(3.5, 6.6),
        rot: rand(0, Math.PI),
        col: i % 3 === 0 ? "#d9b9ae" : "#e8dec7",
        a: rand(0.48, 0.72),
      });
    }
    forDecalArea(x, y, 36, (dc, ox, oy) => {
      dc.save();
      for (let i = 0; i < tufts.length; i++) {
        const t = tufts[i];
        dc.globalAlpha = t.a;
        dc.fillStyle = t.col;
        drawOrganicBlob(dc, t.x - ox, t.y - oy, t.r, 5, 1.2, 0.9, t.rot);
      }
      dc.restore();
    });
  }

  function stampScorch(x, y, r) {
    forDecalArea(x, y, r + 6, (dc, ox, oy) => {
      const lx = x - ox;
      const ly = y - oy;
      const grad = dc.createRadialGradient(lx, ly, r * 0.1, lx, ly, r);
      grad.addColorStop(0, "rgba(18, 12, 8, 0.72)");
      grad.addColorStop(0.55, "rgba(74, 16, 12, 0.45)");
      grad.addColorStop(1, "rgba(18, 12, 8, 0)");
      dc.fillStyle = grad;
      dc.beginPath();
      dc.arc(lx, ly, r, 0, Math.PI * 2);
      dc.fill();
    });
  }

  // ====== 动态邪典封面初始化与渲染 ======
  function initTitleScene() {
    titleScene.eyes = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      // 限制在左右最外侧暗边，避免漂在黑山羊原画脸上/胸前
      titleScene.eyes.push({
        nx: side === -1 ? rand(0.03, 0.16) : rand(0.89, 0.97),
        ny: rand(0.16, 0.86),
        size: rand(0.95, 1.9),
        phase: rand(0, Math.PI * 2),
        blinkSpeed: rand(0.7, 2.1),
        color: Math.random() > 0.25 ? "#ff2b33" : "#f2be49",
      });
    }
    titleScene.motes = [];
    for (let i = 0; i < 65; i++) {
      titleScene.motes.push({
        x: Math.random(),
        y: Math.random(),
        vy: rand(0.015, 0.06),
        vx: rand(-0.01, 0.01),
        r: rand(1.2, 4),
        wool: Math.random() > 0.55,
      });
    }
    titleScene.papers = [];
    for (let i = 0; i < 12; i++) {
      titleScene.papers.push({
        x: Math.random(),
        y: Math.random(),
        vy: rand(0.03, 0.08),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-1.2, 1.2),
        scale: rand(0.7, 1.3),
      });
    }
    titleScene.ties = [
      { x: 0.14, len: 140, phase: 0.2 },
      { x: 0.26, len: 105, phase: 1.8 },
      { x: 0.74, len: 118, phase: 0.9 },
      { x: 0.86, len: 152, phase: 2.5 },
    ];
  }

  const heroGoatImg = new Image();
  let heroGoatReady = false;
  heroGoatImg.onload = () => { heroGoatReady = true; };
  heroGoatImg.src = window.HERO_GOAT_DATA_URI || "hero-goat.jpg";

  function renderTitleScreen(dt) {
    titleScene.time += dt;
    const t = titleScene.time;
    const cx = vw >= 780 ? vw * 0.68 : vw * 0.5;
    const cy = vh * 0.48;

    // 暗沉底色（图片加载前保底）
    const bg = ctx.createRadialGradient(cx, cy, vw * 0.05, cx, cy, Math.max(vw, vh) * 0.72);
    bg.addColorStop(0, "#321310");
    bg.addColorStop(0.45, "#140c09");
    bg.addColorStop(1, "#050303");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    // 渲染高精厚涂油画黑山羊总监主视觉（带呼吸缩放 + 鼠标微视差）
    const flicker = 0.92 + Math.sin(t * 21) * 0.025 + (Math.sin(t * 6.7) > 0.955 ? -0.14 : 0);
    if (heroGoatReady && heroGoatImg.naturalWidth > 0) {
      const iw = heroGoatImg.naturalWidth;
      const ih = heroGoatImg.naturalHeight;
      const breath = 1.02 + Math.sin(t * 1.15) * 0.016;
      const baseScale = Math.max(vw / iw, vh / ih) * breath;
      const dw = iw * baseScale;
      const dh = ih * baseScale;
      const parX = clamp((mouse.x - vw * 0.5) / (vw * 0.5), -1, 1) * -14;
      const parY = clamp((mouse.y - vh * 0.5) / (vh * 0.5), -1, 1) * -9;
      // 宽屏靠右对齐保留黑山羊视觉重心，窄屏略偏右居中
      const anchorX = vw >= 780 ? 0.68 : 0.7;
      const dx = clamp(vw * 0.5 - dw * anchorX + (vw >= 780 ? vw * 0.14 : 0) + parX, vw - dw, 0);
      const dy = clamp((vh - dh) * 0.42 + parY, vh - dh, 0);

      ctx.save();
      ctx.globalAlpha = clamp(flicker, 0.75, 1);
      ctx.drawImage(heroGoatImg, dx, dy, dw, dh);
      ctx.restore();

      // 在黑山羊双目位置叠加极柔和的呼吸血光（增强压迫感与活体呼吸感）
      const eyePulse = 0.18 + Math.sin(t * 3.8) * 0.08 + (Math.sin(t * 11) > 0.92 ? 0.1 : 0);
      const eyeCoords = [
        [dx + dw * 0.642, dy + dh * 0.352],
        [dx + dw * 0.742, dy + dh * 0.352],
      ];
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const [ex, ey] of eyeCoords) {
        const er = Math.max(24, dw * 0.036);
        const eg = ctx.createRadialGradient(ex, ey, 1, ex, ey, er);
        eg.addColorStop(0, `rgba(255, 58, 52, ${eyePulse})`);
        eg.addColorStop(1, "rgba(255, 20, 20, 0)");
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 左侧菜单可读性暗雾渐变 + 底部胶片压暗
      const leftShade = ctx.createLinearGradient(0, 0, vw * 0.54, 0);
      leftShade.addColorStop(0, "rgba(6, 3, 2, 0.88)");
      leftShade.addColorStop(0.55, "rgba(8, 4, 3, 0.48)");
      leftShade.addColorStop(1, "rgba(8, 4, 3, 0)");
      ctx.fillStyle = leftShade;
      ctx.fillRect(0, 0, vw * 0.56, vh);

      const botShade = ctx.createLinearGradient(0, vh * 0.72, 0, vh);
      botShade.addColorStop(0, "rgba(6, 3, 2, 0)");
      botShade.addColorStop(1, "rgba(6, 3, 2, 0.65)");
      ctx.fillStyle = botShade;
      ctx.fillRect(0, vh * 0.72, vw, vh * 0.28);
    }

    // 极淡旋转血绘符文微光（点缀雾气深处，不遮挡黑山羊原画）
    const sigilR = Math.min(vw, vh) * 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.05);
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = "rgba(218, 36, 40, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 闪烁暖黄荧光灯尘光
    const beam = ctx.createRadialGradient(cx, 0, 10, cx, vh * 0.35, Math.min(vw, vh) * 0.7);
    beam.addColorStop(0, `rgba(242, 190, 73, ${0.1 * flicker})`);
    beam.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, vw, vh);

    // 四周黑暗中眨动的变异羊群眼睛
    for (const e of titleScene.eyes) {
      const blink = Math.sin(t * e.blinkSpeed + e.phase);
      if (blink < -0.62) continue;
      const open = clamp((blink + 0.62) * 1.4, 0.08, 1);
      const ex = e.nx * vw + Math.sin(t * 0.8 + e.phase) * 7;
      const ey = e.ny * vh + Math.cos(t * 0.6 + e.phase) * 4;
      const gap = 8 * e.size;
      ctx.save();
      ctx.fillStyle = e.color;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 12;
      ctx.globalAlpha = 0.68 * open;
      ctx.beginPath();
      ctx.ellipse(ex - gap * 0.5, ey, 3.8 * e.size, 2.2 * e.size * open, 0, 0, Math.PI * 2);
      ctx.ellipse(ex + gap * 0.5, ey, 3.8 * e.size, 2.2 * e.size * open, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 摇晃垂挂的带血领带/工牌剪影
    for (const tie of titleScene.ties) {
      const sx = tie.x * vw;
      const sway = Math.sin(t * 1.15 + tie.phase) * 16;
      ctx.save();
      ctx.strokeStyle = "rgba(180, 26, 32, 0.42)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, -10);
      ctx.quadraticCurveTo(sx + sway * 0.5, tie.len * 0.5, sx + sway, tie.len);
      ctx.stroke();
      ctx.fillStyle = "rgba(232, 222, 198, 0.25)";
      ctx.translate(sx + sway, tie.len + 12);
      ctx.rotate(sway * 0.015);
      ctx.fillRect(-10, -12, 20, 24);
      ctx.fillStyle = "rgba(190, 20, 24, 0.6)";
      ctx.fillRect(-6, -4, 12, 10);
      ctx.restore();
    }

    // 飘落的 A4 加班文件
    for (const p of titleScene.papers) {
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.y > 1.12) { p.y = -0.1; p.x = Math.random(); }
      ctx.save();
      ctx.translate(p.x * vw + Math.sin(t * 1.6 + p.rot) * 18, p.y * vh);
      ctx.rotate(p.rot);
      ctx.scale(p.scale, p.scale);
      ctx.fillStyle = "rgba(240, 232, 210, 0.28)";
      ctx.fillRect(-8, -11, 16, 22);
      ctx.fillStyle = "rgba(180, 22, 26, 0.35)";
      ctx.fillRect(-5, -6, 10, 2);
      ctx.fillRect(-5, -2, 8, 2);
      ctx.restore();
    }

    // 飘浮的灰烬与羊毛絮
    for (const m of titleScene.motes) {
      m.y -= m.vy * dt;
      m.x += m.vx * dt;
      if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
      if (m.x < 0) m.x = 1;
      if (m.x > 1) m.x = 0;
      ctx.fillStyle = m.wool ? "rgba(242, 234, 216, 0.35)" : "rgba(255, 110, 56, 0.45)";
      ctx.beginPath();
      ctx.arc(m.x * vw, m.y * vh, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 偶尔划过的胶片竖刮痕
    if (Math.random() < 0.08) {
      const sx = rand(0, vw);
      ctx.strokeStyle = "rgba(255, 240, 210, 0.16)";
      ctx.lineWidth = rand(0.6, 1.5);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + rand(-10, 10), vh);
      ctx.stroke();
    }

    // VHS 时间码跳动
    const mins = String(Math.floor(t / 60)).padStart(2, "0");
    const secs = String(Math.floor(t % 60)).padStart(2, "0");
    const frms = String(Math.floor((t * 60) % 60)).padStart(2, "0");
    ui.tapeTimecode.textContent = `21:${mins}:${secs}:${frms}`;
  }

  // ====== 开始/重置游戏 ======
  function createPlayer() {
    const role = ROLES[selectedRole] || ROLES.clerk;
    const tal = meta.talents || {};
    const tHp = Math.min(5, Number(tal.hp) || 0);
    const tDmg = Math.min(5, Number(tal.dmg) || 0);
    const tSpd = Math.min(5, Number(tal.spd) || 0);
    const tCrit = Math.min(5, Number(tal.crit) || 0);
    const tXp = Math.min(5, Number(tal.xp) || 0);
    return {
      roleId: selectedRole,
      role,
      x: WORLD_W / 2,
      y: WORLD_H / 2 + 120,
      vx: 0,
      vy: 0,
      r: 17,
      aimAngle: -Math.PI / 2,
      hp: role.hp + tHp,
      maxHp: role.hp + tHp,
      invuln: 0,
      flash: 0,
      frenzyTimer: 0,
      moveSpeed: Math.round(role.moveSpeed * (1 + tSpd * 0.06)),
      // 武器叠加属性
      guns: role.gunsStart || 1,
      damage: role.damage * (1 + tDmg * 0.1),
      fireRate: role.fireRate, // 每秒射击次数
      fireCd: 0,
      pellets: role.pellets,
      spread: role.spread,
      bulletSpeed: role.bulletSpeed,
      bulletRadius: role.pellets >= 3 ? 6 : 6.5,
      pierce: 0,
      bounces: role.bouncesStart || 0,
      knockback: role.knockback,
      critChance: Math.min(0.95, (role.critStart || 0.16) + tCrit * 0.04),
      critMult: 2.0,
      gibBoomLevel: role.gibBoomStart || 0,
      poisonLevel: 0,
      burnLevel: 0,
      frostLevel: 0,
      armorChance: 0,
      quakeDashLevel: 0,
      elements: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
      weapons: { blades: 0, vines: 0, chain: 0, meteor: 0, spikes: 0 },
      weaponCds: { vines: 0.4, chain: 0.5, meteor: 0.9, spikes: 0.7 },
      vineHits: 0,
      synCritBoom: false,
      synFrostPoison: false,
      synBurnPoison: false,
      synIronFort: false,
      // 续航与工具
      xp: 0,
      xpNeed: 42,
      xpMult: (role.xpMultStart || 1.0) * (1 + tXp * 0.12),
      level: 1,
      pickupRadius: 145,
      lifestealLevel: 0,
      lifestealNeed: 18,
      lifestealProg: 0,
      // 翻滚与近战（保留爽快击退与反弹弹幕，去掉过长无敌防站撸）
      dashCd: 0,
      dashCdMax: role.dashCdMax || 0.92,
      dashTime: 0,
      dashDx: 0,
      dashDy: 0,
      meleeCd: 0,
      meleeCdMax: 0.62,
      meleeRadius: 116,
      meleeDamage: 86,
      recoilKick: 0,
      owned: {}, // upgradeId -> count
      stepPhase: 0,
    };
  }

  function startNewGame() {
    Audio.init();
    Audio.setMode("combat", 1);
    applyModeArena(selectedMode);

    player = createPlayer();
    runRewarded = false;
    runBossKills = 0;
    enemies = [];
    bullets = [];
    enemyBullets = [];
    gems = [];
    particles = [];
    gibs = [];
    casings = [];
    floatTexts = [];
    hazards = [];
    shockwaves = [];
    supplies = [];
    chests = [];
    pendingSpawns = [];
    pendingExplosions = [];
    unlockedSynergies = new Set();
    vineEffects = [];
    lightningEffects = [];
    meteorWarnings = [];
    spikeEffects = [];
    bladeAngle = 0;
    bladeTrailAlpha = 0;
    bloodStampsThisFrame = 0;
    minimapTimer = 0;
    Object.keys(hudCache).forEach((k) => delete hudCache[k]);
    ambientMotes = [];
    for (let i = 0; i < 42; i++) {
      ambientMotes.push({
        x: rand(WALL_PAD, WORLD_W - WALL_PAD),
        y: rand(WALL_PAD, WORLD_H - WALL_PAD),
        vx: rand(-14, 14),
        vy: rand(-22, -6),
        r: rand(1.4, 3.2),
        ember: Math.random() > 0.62,
      });
    }
    supplyTimer = 9;
    footprintTimer = 0;
    bloodFootTimer = 0;
    meleeArc = null;

    wave = 1;
    waveKills = 0;
    totalKills = 0;
    combo = 0;
    comboTimer = 0;
    maxCombo = 0;
    rerolls = 2 + Math.min(5, Number((meta.talents || {}).reroll) || 0);
    pendingDrafts = 0;
    bossDefeatedOnce = false;
    const mode = MODES[selectedMode] || MODES.campaign;
    endlessMode = mode.endless;
    hitstop = 0;
    slowmo = 0;
    shakeTrauma = 0;
    lastBoomFeedbackAt = -1;

    cam.x = player.x;
    cam.y = player.y;

    scatterInitialPapers();
    spawnProps();
    startWave(1);

    setScreen("playing");
    renderBuildBar();
    renderElementBar();
    updateHud(true);
  }

  function returnToMenu() {
    if (gameState !== "title" && totalKills > 0 && !runRewarded) {
      settleRunRewards(false);
    }
    enemies = [];
    enemyBullets = [];
    hazards = [];
    ui.bossHud.hidden = true;
    ui.bannerToast.hidden = true;
    ui.bossStrobe.classList.remove("active");
    if (ui.lowHpVignette) ui.lowHpVignette.classList.remove("active");
    autoPausedForPortrait = false;
    saveBest();
    renderRoleMenu();
    setScreen("title");
  }

  function setScreen(state) {
    gameState = state;
    ui.titleScreen.classList.toggle("active", state === "title");
    if (ui.loadoutScreen) ui.loadoutScreen.classList.toggle("active", state === "loadout");
    if (ui.archiveScreen) ui.archiveScreen.classList.toggle("active", state === "archive");
    if (ui.shopScreen) ui.shopScreen.classList.toggle("active", state === "shop");
    ui.upgradeScreen.classList.toggle("active", state === "upgrade");
    ui.pauseScreen.classList.toggle("active", state === "pause");
    ui.endScreen.classList.toggle("active", state === "gameover" || state === "victory");
    ui.hud.hidden = state === "title" || state === "loadout" || state === "archive" || state === "shop";
    const bossAlive = enemies.some((e) => e.type === "boss");
    ui.bossStrobe.classList.toggle("active", state === "playing" && bossAlive);
    if (ui.lowHpVignette && state !== "playing") ui.lowHpVignette.classList.remove("active");

    if (state === "title" || state === "loadout" || state === "archive" || state === "shop") Audio.setMode("title");
    else if (state === "pause" || state === "upgrade") Audio.setMode("pause");
    else if (state === "playing") Audio.setMode(bossAlive ? "boss" : "combat", wave);
    moveStick.active = false; moveStick.id = null; moveStick.dx = 0; moveStick.dy = 0;
    aimStick.active = false; aimStick.id = null; aimStick.dx = 0; aimStick.dy = 0;
    syncTouchChrome();
  }

  function showBanner(main, sub, duration = 2.0) {
    ui.bannerMain.textContent = main;
    ui.bannerSub.textContent = sub;
    ui.bannerToast.hidden = false;
    ui.bannerToast.style.animation = "none";
    void ui.bannerToast.offsetWidth;
    ui.bannerToast.style.animation = "";
    bannerTimer = duration;
  }

  function startWave(w) {
    wave = w;
    waveKills = 0;
    waveSpawnTimer = 0.25;
    hazards = [];
    enemyBullets = [];
    pendingSpawns = [];
    midWaveRushDone = false;
    currentEvent = null;

    const mode = MODES[selectedMode] || MODES.campaign;
    const isBoss = mode.endless
      ? w % 3 === 0
      : (w % 5 === 0); // 闯关模式每 5 关一只黑山羊总监，第 25、30 关双总监！
    if (isBoss) {
      waveTimeLeft = 999;
      const isFinalBoss = !mode.endless && w === BOSS_WAVE;
      const bossCount = (mode.endless && w >= 9) || (!mode.endless && w >= 25) ? 2 : 1;
      const primaryKind = mode.endless
        ? (w % 9 === 0 ? "hydra" : w % 6 === 0 ? "matriarch" : "director")
        : (w <= 10 ? "director" : w <= 20 ? "matriarch" : "hydra");
      const kindMeta = BOSS_DEFS[primaryKind] || BOSS_DEFS.director;
      ui.waveLabel.textContent = isFinalBoss ? "第 30 关 · 终局" : bossCount >= 2 ? `第 ${w} 关 · 双头目` : `${mode.endless ? "无尽" : "闯关"} · 第 ${w} 波`;
      ui.waveSub.textContent = isFinalBoss ? "祭坛双头魔与血雾羊后终局决战！" : bossCount >= 2 ? "两尊邪典头目同时降临！" : kindMeta.name;
      showBanner(
        isFinalBoss ? "终极决战 · 双尊降临" : bossCount >= 2 ? "双头目查岗！" : `${kindMeta.short} · 第 ${w} 关`,
        isFinalBoss ? "通关第 30 关即刻加冕！" : kindMeta.tagline,
        2.8
      );
      Audio.playBossBell();
      Audio.setMode("boss", w);
      addShake(0.4, 0, 1);
      const hpScale = mode.endless
        ? (0.95 + w * 0.16) * (bossCount >= 2 ? 0.8 : 1)
        : (0.68 + w * 0.085) * (bossCount >= 2 ? 0.85 : 1);
      for (let b = 0; b < bossCount; b++) {
        const bKind = b === 0 ? primaryKind : (primaryKind === "hydra" ? "matriarch" : "director");
        spawnBoss(hpScale, bKind);
        if (b === 1) {
          const last = enemies[enemies.length - 1];
          if (last) { last.x = WORLD_W * 0.25; last.y = WORLD_H - WALL_PAD - 140; }
        }
      }
      for (let i = 0; i < Math.min(12, 5 + Math.floor(w / 5)); i++) spawnSheep("biter");
    } else {
      // 无尽模式第 2 波起每波随机事件；闯关模式 11 关起 55% 概率触发章节异变
      if ((mode.endless && w >= 2) || (!mode.endless && w >= 11 && Math.random() < 0.55)) {
        currentEvent = pick(ENDLESS_EVENTS);
      }
      waveTimeLeft = mode.endless ? (20 + Math.min(18, (w - 1) * 3)) : (18 + Math.min(14, Math.floor(w * 0.6)));
      const chapter = !mode.endless ? (w <= 10 ? "一章·门禁" : w <= 20 ? "二章·血楼" : "三章·祭坛") : "无尽血夜";
      ui.waveLabel.textContent = mode.endless ? `无尽 · 第 ${w} 波` : `${chapter} · 第 ${w}/30 关`;
      const subs = [
        "门禁已被咬开",
        "毒雾弥漫茶水间",
        "注意肚皮发红的羊",
        "红袍祭司摇响了铜铃",
        "全员失控 · 暴动高峰",
        "血肉横飞 · 越杀越猛",
      ];
      const isChapterJump = !mode.endless && (w === 11 || w === 21);
      ui.waveSub.textContent = currentEvent ? `${currentEvent.name} · ${currentEvent.desc}` : subs[Math.min(w - 1, subs.length - 1)];
      showBanner(
        isChapterJump ? (w === 11 ? "进入二章 · 血楼" : "进入三章 · 祭坛") : currentEvent ? currentEvent.name : (mode.endless ? `第 ${w} 波` : `第 ${w} / 30 关`),
        isChapterJump ? (w === 11 ? "血雾弥漫 · 血雾羊后在前方守候" : "祭坛苏醒 · 双头董事长降临！") : currentEvent ? currentEvent.desc : ui.waveSub.textContent,
        isChapterJump ? 2.8 : 2.1
      );
      Audio.setMode("combat", w);
      const initCount = Math.min(26, Math.round((4 + Math.min(18, w * 1.35)) * mode.diffMult));
      for (let i = 0; i < initCount; i++) spawnWaveEnemy();
    }
  }

  // ====== 5种变异羊 + 1个 Boss 生成器 ======
  function getEdgeSpawnPos() {
    const side = Math.floor(Math.random() * 4);
    const pad = WALL_PAD + 34;
    let x, y;
    for (let t = 0; t < 12; t++) {
      if (side === 0) { x = rand(pad, WORLD_W - pad); y = pad; }
      else if (side === 1) { x = WORLD_W - pad; y = rand(pad, WORLD_H - pad); }
      else if (side === 2) { x = rand(pad, WORLD_W - pad); y = WORLD_H - pad; }
      else { x = pad; y = rand(pad, WORLD_H - pad); }
      if (!player || dist(x, y, player.x, player.y) > 260) break;
    }
    return { x, y };
  }

  function spawnWaveEnemy() {
    const mode = MODES[selectedMode] || MODES.campaign;
    const cap = Math.round((56 + Math.min(60, wave * 5)) * (mode.id === "campaign" ? 1.18 : 1));
    if (enemies.length + pendingSpawns.length >= cap) return;
    const r = Math.random();
    let kind = "biter";
    if (currentEvent && r < 0.56) {
      if (currentEvent.bomberBoost) kind = "bomber";
      else if (currentEvent.acolyteBoost && r < 0.34) kind = "acolyte";
      else if (currentEvent.spitterBoost) kind = "spitter";
      else if (currentEvent.ramBoost) kind = "ram";
    } else if (wave === 1) {
      kind = "biter";
    } else if (wave === 2) {
      kind = r < 0.72 ? "biter" : r < 0.9 ? "ram" : "spitter";
    } else if (wave === 3) {
      kind = r < 0.56 ? "biter" : r < 0.76 ? "ram" : r < 0.9 ? "spitter" : "bomber";
    } else if (wave === 4) {
      kind = r < 0.44 ? "biter" : r < 0.64 ? "ram" : r < 0.79 ? "spitter" : r < 0.91 ? "bomber" : "acolyte";
    } else {
      kind = r < 0.34 ? "biter" : r < 0.54 ? "ram" : r < 0.71 ? "spitter" : r < 0.87 ? "bomber" : "acolyte";
    }
    // 地面先出现 0.52s 猩红召唤预警圈，避免凭空刷脸！
    const pos = getEdgeSpawnPos();
    pendingSpawns.push({ type: kind, x: pos.x, y: pos.y, t: 0.52, maxT: 0.52 });
  }

  function spawnSheep(type, ox, oy) {
    const pos = ox !== undefined ? { x: ox, y: oy } : getEdgeSpawnPos();
    const mode = MODES[selectedMode] || MODES.campaign;
    const scale = (1 + (wave - 1) * (mode.id === "campaign" ? 0.14 : 0.2)) * mode.diffMult;
    const e = {
      type,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      kbx: 0,
      kby: 0,
      facing: 0,
      flash: 0,
      squash: 0,
      hopPhase: rand(0, Math.PI * 2),
      hasteTimer: 0,
      dizzy: 0,
      state: "chase",
      stateTimer: rand(1.0, 2.2),
      chargeDx: 0,
      chargeDy: 0,
    };

    switch (type) {
      case "biter":
        e.r = 16;
        e.hp = Math.round(28 * scale);
        e.speed = rand(142, 172) + Math.min(48, wave * 6);
        e.kbResist = 0.06;
        e.xp = 11;
        break;
      case "ram":
        e.r = 23;
        e.hp = Math.round(86 * scale);
        e.speed = 114 + Math.min(32, wave * 4);
        e.kbResist = 0.4;
        e.xp = 24;
        break;
      case "spitter":
        e.r = 19;
        e.hp = Math.round(54 * scale);
        e.speed = 108 + Math.min(24, wave * 3);
        e.kbResist = 0.16;
        e.xp = 20;
        break;
      case "bomber":
        e.r = 22;
        e.hp = Math.round(44 * scale);
        e.speed = 132 + Math.min(34, wave * 4);
        e.kbResist = 0.12;
        e.xp = 22;
        break;
      case "acolyte":
        e.r = 21;
        e.hp = Math.round(82 * scale);
        e.speed = 98 + Math.min(24, wave * 3);
        e.kbResist = 0.28;
        e.xp = 30;
        e.stateTimer = 2.4;
        break;
    }
    e.maxHp = e.hp;
    enemies.push(e);
  }

  // ====== 三大章节差异化 Boss 定义 ======
  const BOSS_DEFS = {
    director: {
      name: "黑山羊 · 部门总监",
      short: "部门总监",
      tagline: "跪下加班 · 小心红线冲锋",
      r: 52,
      hpMult: 1.0,
      speed: 122,
      color: "#ff3138",
    },
    matriarch: {
      name: "血雾羊后 · 行政总裁",
      short: "血雾羊后",
      tagline: "血雾瞬移 · 毒酸环形喷泉",
      r: 50,
      hpMult: 1.18,
      speed: 136,
      color: "#e048ff",
    },
    hydra: {
      name: "祭坛双头魔 · 董事长",
      short: "双头董事长",
      tagline: "螺旋骨刺 · 三连重压地震",
      r: 62,
      hpMult: 1.45,
      speed: 110,
      color: "#f2be49",
    },
  };

  function spawnBoss(hpMult = 1, bossKind = "director") {
    const def = BOSS_DEFS[bossKind] || BOSS_DEFS.director;
    const pos = { x: WORLD_W / 2, y: WALL_PAD + 115 };
    const bossHp = Math.round(2450 * hpMult * def.hpMult);
    enemies.push({
      type: "boss",
      bossKind,
      bossName: def.name,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      kbx: 0,
      kby: 0,
      r: def.r,
      hp: bossHp,
      maxHp: bossHp,
      speed: def.speed,
      kbResist: 0.9,
      xp: 240,
      flash: 0,
      squash: 0,
      hopPhase: 0,
      facing: Math.PI / 2,
      state: "stalk",
      stateTimer: 1.4,
      patternIdx: 0,
      spiralAng: 0,
      chargeDx: 0,
      chargeDy: 0,
      phase2: false,
      hasteTimer: 0,
      dizzy: 0,
    });
    shockwaves.push({ x: pos.x, y: pos.y, r: 20, maxR: 320, color: def.color, life: 0.65, maxLife: 0.65 });
    slowmo = 0.52;
    addShake(0.45, 0, 0);
    Audio.playBossBell();
    showBanner(`${def.short}降临`, def.tagline, 2.2);
    ui.bossHud.hidden = false;
    if (ui.bossName) ui.bossName.textContent = def.name;
    ui.bossPhase.textContent = "一阶段";
    ui.bossStrobe.classList.add("active");
  }

  // ====== 打击反馈核心工具 ======
  function addShake(amount, dx = 0, dy = 0) {
    if (!shakeEnabled) return;
    // 收敛震屏上限，连环爆炸也清晰不晕人
    shakeTrauma = Math.min(0.76, shakeTrauma + amount * 0.72);
    if (dx || dy) {
      const len = Math.hypot(dx, dy) || 1;
      shakeDirX = clamp(shakeDirX + (dx / len) * amount * 6, -7, 7);
      shakeDirY = clamp(shakeDirY + (dy / len) * amount * 6, -7, 7);
    }
  }

  function spawnGibs(x, y, dirX, dirY, count, big = false, type = "biter") {
    const baseSpeed = big ? 360 : 250;
    const isAcid = type === "spitter";
    const isCult = type === "acolyte" || type === "boss";

    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dirY, dirX) + rand(-1.35, 1.35);
      const spd = rand(baseSpeed * 0.35, baseSpeed * 1.25);
      const kind = pick(isAcid
        ? ["meat", "acid", "wool", "bone"]
        : isCult
        ? ["meat", "robe", "bone", "eye"]
        : ["meat", "wool", "wool", "bone", "eye"]);
      gibs.push({
        x,
        y,
        z: rand(6, 18),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: rand(120, 260),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-14, 14),
        size: big ? rand(5, 12) : rand(3.5, 7.5),
        kind,
        life: rand(0.55, 0.95),
        bounced: false,
      });
    }

    // 溅射粒点
    for (let i = 0; i < (big ? 28 : 14); i++) {
      const a = Math.atan2(dirY, dirX) + rand(-1.5, 1.5);
      const spd = rand(90, big ? 480 : 340);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: rand(2.5, big ? 7 : 5),
        color: isAcid && Math.random() < 0.45 ? "#82de48" : Math.random() < 0.25 ? "#f2ead8" : "#d91c24",
        life: rand(0.2, 0.52),
        maxLife: 0.52,
      });
    }
  }

  function spawnFloatText(x, y, text, color, scale = 1) {
    if (!showDamageNums && /^[\d!]+$/.test(String(text))) return;
    if (floatTexts.length > 36) floatTexts.shift();
    floatTexts.push({
      x: x + rand(-12, 12),
      y: y + rand(-10, -2),
      vy: -78 * scale,
      text,
      color,
      scale,
      life: 0.56,
      maxLife: 0.56,
    });
  }

  function pruneDeadEnemies() {
    if (enemies.length === 0) return;
    let write = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e && !e.dead) enemies[write++] = e;
    }
    enemies.length = write;
  }

  function queueExplosion(x, y, radius, damage, friendly = true, color = "#ff3138") {
    if (pendingExplosions.length > 24) return;
    pendingExplosions.push({ x, y, radius, damage, friendly, color });
  }

  function flushExplosions() {
    let processed = 0;
    while (pendingExplosions.length > 0 && processed < 12) {
      const ex = pendingExplosions.shift();
      triggerExplosion(ex.x, ex.y, ex.radius, ex.damage, ex.friendly, ex.color);
      processed++;
    }
    if (pendingExplosions.length > 12) pendingExplosions.length = 12;
    pruneDeadEnemies();
  }

  function triggerExplosion(x, y, radius, damage, friendly = true, color = "#ff3138") {
    stampScorch(x, y, radius * 0.85);
    stampBlood(x, y, radius * 0.5, 6, friendly ? "#a31217" : "#6e1915");
    if (shockwaves.length > 28) shockwaves.shift();
    shockwaves.push({ x, y, r: 10, maxR: radius, color, life: 0.34, maxLife: 0.34 });
    Audio.playGib(true);
    // 连锁爆炸做节流，避免连续震屏和卡顿发晕
    if (elapsed - lastBoomFeedbackAt > 0.12) {
      lastBoomFeedbackAt = elapsed;
      addShake(0.18, 0, 0);
      hitstop = Math.max(hitstop, 0.014);
    }

    for (let i = 0; i < 18 && particles.length < 240; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(100, 440);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: rand(4, 9),
        color: i % 3 === 0 ? "#f2be49" : i % 2 === 0 ? color : "#efe6d2",
        life: rand(0.24, 0.55),
        maxLife: 0.55,
      });
    }

    // 只标记死亡并入队连锁爆炸，不在循环里 splice 数组
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      const d = dist(x, y, e.x, e.y);
      if (d <= radius + e.r) {
        const nx = (e.x - x) / (d || 1);
        const ny = (e.y - y) / (d || 1);
        damageEnemy(e, damage, nx, ny, 560, false, true);
      }
    }

    // 若敌方自爆羊，贴近爆炸伤害玩家
    if (!friendly && player && player.invuln <= 0 && player.dashTime <= 0) {
      if (dist(x, y, player.x, player.y) < radius * 0.68 + player.r) {
        hurtPlayer(1);
      }
    }
  }

  // ====== 射击（含双持多枪管协同！） ======
  function firePlayerGuns() {
    const p = player;
    const baseAngle = p.aimAngle;
    const gunCount = p.guns;
    const spreadArc = Math.min(Math.PI * 0.9, (gunCount - 1) * 0.34);

    for (let g = 0; g < gunCount; g++) {
      const sideOffset = gunCount === 1 ? 0 : (g / (gunCount - 1) - 0.5) * 2;
      const mountAng = baseAngle + sideOffset * (spreadArc * 0.65 + (gunCount > 1 ? 0.55 : 0));
      const mountDist = gunCount === 1 ? 24 : 26 + (Math.abs(sideOffset) * 4);
      const ox = p.x + Math.cos(mountAng) * mountDist + Math.cos(baseAngle) * 14;
      const oy = p.y + Math.sin(mountAng) * mountDist + Math.sin(baseAngle) * 14;

      const pellets = p.pellets;
      for (let i = 0; i < pellets; i++) {
        if (bullets.length > 260) bullets.shift();
        const jitter = pellets === 1
          ? rand(-p.spread * 0.45, p.spread * 0.45)
          : ((i / (pellets - 1) - 0.5) * p.spread * 2 + rand(-0.04, 0.04));
        const ang = baseAngle + jitter;
        const isCrit = Math.random() < p.critChance;
        const dmg = p.damage * (isCrit ? p.critMult : 1) * (gunCount > 2 ? 0.92 : 1);

        bullets.push({
          x: ox,
          y: oy,
          prevX: ox,
          prevY: oy,
          vx: Math.cos(ang) * p.bulletSpeed * rand(0.95, 1.06),
          vy: Math.sin(ang) * p.bulletSpeed * rand(0.95, 1.06),
          r: p.bulletRadius * (isCrit ? 1.25 : 1),
          dmg,
          isCrit,
          pierce: p.pierce,
          bounces: p.bounces,
          isBoom: p.gibBoomLevel > 0,
          knockback: p.knockback * (isCrit ? 1.25 : 1),
          hitSet: new Set(),
          life: 1.4,
        });
      }

      // 抛壳
      if (casings.length > 80) casings.shift();
      const ejectAng = baseAngle + Math.PI * 0.5 + rand(-0.45, 0.45);
      casings.push({
        x: p.x + Math.cos(mountAng) * 18,
        y: p.y + Math.sin(mountAng) * 18,
        z: 10,
        vx: Math.cos(ejectAng) * rand(110, 210),
        vy: Math.sin(ejectAng) * rand(110, 210),
        vz: rand(95, 155),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-16, 16),
        life: 1.8,
      });

      muzzleX = ox;
      muzzleY = oy;
    }

    // 超重型霰弹给玩家轻微后坐力，手感炸裂
    if (p.pellets >= 5) {
      p.vx -= Math.cos(baseAngle) * 48;
      p.vy -= Math.sin(baseAngle) * 48;
    }

    // 枪口爆裂火光与方向后坐
    muzzleFlash = 0.06;
    p.recoilKick = Math.min(10, 5 + p.pellets * 0.7);
    const shotPower = Math.min(2.2, 0.8 + (p.pellets - 1) * 0.25 + (p.damage - 24) * 0.02);
    addShake(0.11 * shotPower + (gunCount > 1 ? 0.05 : 0), -Math.cos(baseAngle), -Math.sin(baseAngle));
    Audio.playShot(shotPower, p.pellets);

    for (let i = 0; i < 4; i++) {
      const a = baseAngle + rand(-0.45, 0.45);
      particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * rand(140, 320),
        vy: Math.sin(a) * rand(140, 320),
        r: rand(2, 5),
        color: i === 0 ? "#fff8d6" : "#f2be49",
        life: rand(0.06, 0.14),
        maxLife: 0.14,
      });
    }
  }

  function performMelee() {
    const p = player;
    if (p.meleeCd > 0) return;
    p.meleeCd = p.meleeCdMax;
    const ang = p.aimAngle;
    meleeArc = { x: p.x, y: p.y, ang, r: p.meleeRadius, life: 0.2, maxLife: 0.2 };
    Audio.playMelee();
    addShake(0.26, Math.cos(ang), Math.sin(ang));

    let hitAny = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d <= p.meleeRadius + e.r) {
        const ea = Math.atan2(e.y - p.y, e.x - p.x);
        let diff = ea - ang;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 1.58) {
          damageEnemy(e, p.meleeDamage, Math.cos(ea), Math.sin(ea), 820, true, false);
          hitAny = true;
        }
      }
    }
    flushExplosions();

    // 顺劈顺带斩碎办公杂物（爆纸屑、水花！）
    for (let i = props.length - 1; i >= 0; i--) {
      const pr = props[i];
      if (dist(p.x, p.y, pr.x, pr.y) <= p.meleeRadius + pr.r) {
        breakProp(pr);
        props.splice(i, 1);
      }
    }

    // 顺劈反弹敌方酸液弹/骨刺！
    if (enemyBullets.length > 120) enemyBullets.splice(0, enemyBullets.length - 120);
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      if (dist(p.x, p.y, eb.x, eb.y) <= p.meleeRadius + eb.r + 14) {
        bullets.push({
          x: eb.x, y: eb.y, prevX: eb.x, prevY: eb.y,
          vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900,
          r: 8, dmg: p.meleeDamage * 1.1, isCrit: true,
          pierce: 2, bounces: 1, knockback: 420,
          hitSet: new Set(), life: 1.2,
        });
        enemyBullets.splice(i, 1);
        hitAny = true;
      }
    }

    if (hitAny) {
      hitstop = Math.max(hitstop, 0.04);
      addShake(0.22, Math.cos(ang), Math.sin(ang));
    }
  }

  function performDash() {
    const p = player;
    if (p.dashCd > 0 || p.dashTime > 0) return;
    let dx = 0, dy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
    if (dx === 0 && dy === 0 && moveStick.active && Math.hypot(moveStick.dx, moveStick.dy) > 0.12) {
      dx = moveStick.dx;
      dy = moveStick.dy;
    }
    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.aimAngle);
      dy = Math.sin(p.aimAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    p.dashDx = dx / len;
    p.dashDy = dy / len;
    p.dashTime = 0.2;
    p.dashCd = p.dashCdMax;
    p.invuln = Math.max(p.invuln, 0.25);
    Audio.playDash();

    for (let i = 0; i < 8; i++) {
      particles.push({
        x: p.x + rand(-10, 10), y: p.y + rand(-10, 10),
        vx: -p.dashDx * rand(80, 190) + rand(-60, 60),
        vy: -p.dashDy * rand(80, 190) + rand(-60, 60),
        r: rand(4, 8), color: "rgba(242,234,216,0.7)",
        life: rand(0.18, 0.34), maxLife: 0.34,
      });
    }
  }

  // ====== 伤害与爆体击杀（含五行异常状态 + 相生联动！） ======
  function damageEnemy(e, dmg, dirX, dirY, kbForce, isCrit, fromBoom, fromDot = false) {
    if (!e || e.dead || e.hp <= 0) return;
    // 水+木联动「蚀骨霜毒」：中毒且减速敌人额外 +45% 易伤！
    if (player && player.synFrostPoison && e.poisonTimer > 0 && e.chillTimer > 0) {
      dmg *= 1.45;
    }
    e.hp -= dmg;
    e.flash = fromDot ? 0.03 : 0.085;
    if (!fromDot) e.squash = 0.38;

    // 施加五行异常状态（来自子弹/近战，而非 DOT 本身）
    if (!fromDot && !fromBoom && player) {
      if (player.poisonLevel > 0) {
        e.poisonTimer = Math.max(e.poisonTimer || 0, 3.2);
        e.poisonDps = 10 + player.poisonLevel * 12;
      }
      if (player.burnLevel > 0) {
        e.burnTimer = Math.max(e.burnTimer || 0, 2.8);
        e.burnDps = 14 + player.burnLevel * 16;
      }
      if (player.frostLevel > 0) {
        e.chillTimer = Math.max(e.chillTimer || 0, 2.2 + player.frostLevel * 0.6);
      }
      // 金+火联动「炼狱爆击」：暴击触发小型烈焰爆破！
      if (isCrit && player.synCritBoom) {
        queueExplosion(e.x, e.y, 72, Math.max(24, dmg * 0.55), true, "#ff6a2e");
      }
    }

    const resist = e.state === "charge" ? Math.min(0.95, e.kbResist + 0.5) : e.kbResist;
    const kb = kbForce * (1 - resist);
    e.kbx += dirX * kb;
    e.kby += dirY * kb;

    // 每次命中喷射锥形动脉血迹，枪枪到肉！
    const isAcidHit = e.type === "spitter";
    stampBloodSpray(e.x, e.y, dirX, dirY, isCrit ? 1.35 : 0.75, isAcidHit);
    stampBlood(e.x + dirX * 10, e.y + dirY * 10, e.type === "boss" ? 15 : 10, isCrit ? 4 : 2, isAcidHit ? "#5ea832" : "#b3131b", dirX, dirY);
    for (let i = 0; i < (isCrit ? 8 : 5); i++) {
      const a = Math.atan2(dirY, dirX) + rand(-0.9, 0.9);
      const s = rand(90, isCrit ? 340 : 230);
      particles.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        r: rand(2.5, isCrit ? 5.5 : 4.2),
        color: e.type === "spitter" && i % 2 === 0 ? "#82de48" : isCrit && i === 0 ? "#f2be49" : "#d91c24",
        life: rand(0.16, 0.36), maxLife: 0.36,
      });
    }

    spawnFloatText(e.x, e.y - e.r * 0.8, Math.round(dmg) + (isCrit ? "!" : ""), isCrit ? "#f2be49" : "#f2ead8", isCrit ? 1.32 : 0.95);
    Audio.playHit(isCrit);

    if (e.type === "boss" && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      ui.bossPhase.textContent = "二阶段 · 狂暴！";
      showBanner("总监狂暴了！", "弹幕翻倍 · 全场染红", 2.0);
      Audio.playBossBell();
      addShake(0.8, 0, 0);
      shockwaves.push({ x: e.x, y: e.y, r: 24, maxR: 340, color: "#ff3138", life: 0.6, maxLife: 0.6 });
    }

    if (e.hp <= 0) {
      killEnemy(e, dirX, dirY, fromBoom);
    } else if (isCrit) {
      hitstop = Math.max(hitstop, 0.018);
    }
  }

  function applyRunGrade(won) {
    if (!ui.endGrade) return;
    const score = wave * 120 + totalKills * 4 + maxCombo * 10 + runBossKills * 450 + (won ? 900 : 0);
    const grade = won || score >= 2800 ? "S" : score >= 1700 ? "A" : score >= 950 ? "B" : score >= 480 ? "C" : "D";
    ui.endGrade.textContent = grade;
    ui.endGrade.className = `end-grade grade-${grade.toLowerCase()}`;
  }

  function killEnemy(e, dirX, dirY, fromBoom) {
    if (!e || e.dead) return;
    e.dead = true;

    const isBoss = e.type === "boss";
    const big = isBoss || e.type === "ram" || e.type === "bomber";
    const isAcidKill = e.type === "spitter";
    stampBloodSpray(e.x, e.y, dirX, dirY, isBoss ? 2.2 : big ? 1.5 : 1.05, isAcidKill);
    stampBlood(e.x, e.y, isBoss ? 64 : big ? 34 : 24, isBoss ? 14 : 7, isAcidKill ? "#5fa630" : "#9e1016", dirX, dirY);
    stampWool(e.x, e.y, isBoss ? 12 : 4);
    spawnGibs(e.x, e.y, dirX, dirY, isBoss ? 38 : big ? 16 : 10, big, e.type);

    Audio.playGib(big);
    if (Math.random() < 0.28 || big) {
      Audio.playBleat(e.type === "boss" ? 0.55 : e.type === "ram" ? 0.72 : 1.15);
    }

    // 微顿帧（根据射速节制，避免高频发卡）
    if (isBoss) {
      hitstop = 0.09;
      addShake(0.45, 0, 0);
    } else if (big) {
      hitstop = Math.max(hitstop, 0.022);
      addShake(0.18, dirX, dirY);
    } else {
      if (player.fireRate < 11) hitstop = Math.max(hitstop, 0.01);
      addShake(0.08, dirX, dirY);
    }

    // 掉落魂齿经验（上限 140，超出合并到现有经验宝石防后期卡顿）
    const gemCount = isBoss ? 14 : e.type === "acolyte" || e.type === "ram" ? 3 : 1;
    const perXp = e.xp / gemCount;
    for (let i = 0; i < gemCount; i++) {
      if (gems.length >= 140 && gems[0] && !gems[0].heal) {
        gems[0].xp += perXp;
        continue;
      }
      const a = rand(0, Math.PI * 2);
      const s = rand(40, isBoss ? 220 : 110);
      gems.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        xp: perXp,
        life: 25,
        golden: isBoss || e.type === "acolyte",
      });
    }

    // 残血时小概率掉回血止痛药/血包，保持紧迫感
    if (!isBoss && player.hp < player.maxHp) {
      const dropChance = (e.type === "ram" || e.type === "acolyte") ? 0.07 : 0.018;
      if (Math.random() < dropChance) {
        gems.push({
          x: e.x + rand(-14, 14),
          y: e.y + rand(-14, 14),
          vx: rand(-50, 50),
          vy: rand(-50, 50),
          xp: 0,
          heal: 1,
          life: 20,
          golden: false,
        });
      }
    }

    // 击杀后短时间踩出血脚印（迈阿密热线味！）
    if (dist(e.x, e.y, player.x, player.y) < 170) bloodFootTimer = Math.max(bloodFootTimer, 3.2);

    // 火+木联动「枯木燃爆」：燃烧的羊死后喷出剧毒酸雾！
    if (player && player.synBurnPoison && e.burnTimer > 0 && hazards.length < 18) {
      hazards.push({ x: e.x, y: e.y, r: 34, life: 2.8, maxLife: 2.8, friendly: true });
    }

    // 自爆毛球羊：死后连锁炸周围（入队迭代结算，绝不递归崩溃！）
    if (e.type === "bomber") {
      queueExplosion(e.x, e.y, 145, 108, true, "#ff4a36");
    }

    // 玩家叠加“血爆协议”：任何击杀触发连锁肉爆！
    if (player.gibBoomLevel > 0 && !fromBoom) {
      const br = 82 + player.gibBoomLevel * 32;
      const bd = player.damage * (0.65 + player.gibBoomLevel * 0.4);
      queueExplosion(e.x, e.y, br, bd, true, "#e62a2e");
    }

    // 连杀与吸血 KPI
    waveKills++;
    totalKills++;
    combo++;
    comboTimer = 3.2;
    if (combo > maxCombo) maxCombo = combo;

    if (player.lifestealLevel > 0 && player.hp < player.maxHp) {
      player.lifestealProg++;
      if (player.lifestealProg >= player.lifestealNeed) {
        player.lifestealProg = 0;
        player.hp = Math.min(player.maxHp, player.hp + 1);
        spawnFloatText(player.x, player.y - 26, "+1 血", "#82de48", 1.25);
      }
    }

    // 击败 Boss 掉落黄金黑市秘匣 + 触发通关或继续无尽波次（兼容双头目！）
    if (isBoss) {
      runBossKills += 1;
      chests.push({ x: e.x, y: e.y, r: 22, life: 35, bob: 0 });
      spawnFloatText(e.x, e.y - 52, "掉落黄金秘匣！", "#ffd25a", 1.45);
      const otherBossAlive = enemies.some((o) => o !== e && o.type === "boss" && !o.dead);
      if (otherBossAlive) {
        addShake(0.45, 0, 0);
        spawnFloatText(e.x, e.y - 26, "击败一名头目！", "#ffd25a", 1.4);
        return;
      }
      ui.bossHud.hidden = true;
      ui.bossStrobe.classList.remove("active");
      saveBest();
      const mode = MODES[selectedMode] || MODES.campaign;
      if (!mode.endless && !bossDefeatedOnce && wave >= BOSS_WAVE) {
        bossDefeatedOnce = true;
        const reward = settleRunRewards(true);
        ui.endTag.textContent = "考勤完成";
        ui.endTitle.textContent = "黑山羊已被处决";
        ui.endDesc.textContent = "整片广场只剩你还在喘气，要继续无尽加班吗？";
        ui.btnEndless.hidden = false;
        ui.endWave.textContent = String(wave);
        ui.endKills.textContent = String(totalKills);
        ui.endCombo.textContent = String(maxCombo);
        ui.endCoins.textContent = `+${reward.earned}`;
        if (ui.endUnlocks) {
          ui.endUnlocks.hidden = reward.unlockedNames.length === 0;
          ui.endUnlocks.textContent = reward.unlockedNames.length > 0 ? `🎉 解锁新角色：${reward.unlockedNames.join("、")}` : "";
        }
        applyRunGrade(true);
        setScreen("victory");
      } else {
        pendingDrafts += 1;
        rerolls += 1;
        openUpgradeDraft("总监奖金配给", "击败头目！挑一件神器继续突围");
      }
    }
  }

  function hurtPlayer(dmg) {
    const p = player;
    if (p.invuln > 0 || p.dashTime > 0 || gameState !== "playing") return;
    // 土系「镇魂石印」/ 土+金「钢铁堡垒」格挡判定
    if (p.armorChance > 0 && Math.random() < p.armorChance) {
      p.invuln = 0.45;
      Audio.playHit(true);
      shockwaves.push({ x: p.x, y: p.y, r: 10, maxR: 58, color: "#c99c62", life: 0.25, maxLife: 0.25 });
      spawnFloatText(p.x, p.y - 26, "格挡!", "#e8c799", 1.25);
      return;
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = 0.68;
    p.flash = 0.16;
    Audio.playHurt();
    addShake(0.65, 0, 0);
    hitstop = 0.065;
    combo = 0;

    // 震开贴脸羊群给足喘息空间
    for (const e of enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < 210) {
        const nx = (e.x - p.x) / (d || 1);
        const ny = (e.y - p.y) / (d || 1);
        e.kbx += nx * 560 * (1 - e.kbResist * 0.6);
        e.kby += ny * 560 * (1 - e.kbResist * 0.6);
      }
    }
    stampBlood(p.x, p.y, 20, 5, "#b3131b");
    bloodFootTimer = 4.2;
    spawnFloatText(p.x, p.y - 26, `-${dmg}`, "#ff3138", 1.35);

    if (p.hp <= 0) {
      saveBest();
      const reward = settleRunRewards(false);
      ui.endTag.textContent = "考勤异常";
      ui.endTitle.textContent = "被羊群吞没";
      ui.endDesc.textContent = "办公室地板已经彻底变红了";
      ui.btnEndless.hidden = true;
      ui.endWave.textContent = String(wave);
      ui.endKills.textContent = String(totalKills);
      ui.endCombo.textContent = String(maxCombo);
      ui.endCoins.textContent = `+${reward.earned}`;
      if (ui.endUnlocks) {
        ui.endUnlocks.hidden = reward.unlockedNames.length === 0;
        ui.endUnlocks.textContent = reward.unlockedNames.length > 0 ? `🎉 解锁新角色：${reward.unlockedNames.join("、")}` : "";
      }
      applyRunGrade(false);
      setScreen("gameover");
    }
    updateHud(true);
  }

  // ====== 肉鸽升级抽卡（前期保底提升五行新武器刷新概率！） ======
  function rollUpgrades() {
    const pool = UPGRADES.filter((u) => !u.max || (player.owned[u.id] || 0) < u.max);
    const hasAnyWep = player && Object.values(player.weapons).some((v) => v > 0);
    const wepBoost = !hasAnyWep && player.level <= 4 ? 2.6 : player.level <= 6 ? 1.55 : 1.15;
    const chosen = [];
    const copy = pool.slice();
    while (chosen.length < 3 && copy.length > 0) {
      const totalW = copy.reduce((s, u) => s + u.weight * (u.kind === "weapon" ? wepBoost : 1), 0);
      let r = Math.random() * totalW;
      let idx = 0;
      for (let i = 0; i < copy.length; i++) {
        r -= copy[i].weight * (copy[i].kind === "weapon" ? wepBoost : 1);
        if (r <= 0) { idx = i; break; }
      }
      chosen.push(copy.splice(idx, 1)[0]);
    }
    return chosen;
  }

  function openUpgradeDraft(title = "升级配给", subtitle = "挑一件邪门装备，效果可无限叠加") {
    Audio.playLevelUp();
    ui.upgradeTitle.textContent = title;
    ui.upgradeSubtitle.textContent = subtitle;
    ui.rerollCount.textContent = String(rerolls);
    ui.btnReroll.disabled = rerolls <= 0;
    activeChoices = rollUpgrades();
    renderUpgradeCards();
    setScreen("upgrade");
  }

  function renderUpgradeCards() {
    const rarityLabel = { common: "普通", rare: "稀有", cult: "邪典" };
    ui.upgradeCards.innerHTML = "";
    activeChoices.forEach((u, idx) => {
      const owned = player.owned[u.id] || 0;
      const elInfo = ELEMENTS[u.el] || { name: "邪", color: "#f2be49" };
      const btn = document.createElement("button");
      const isWep = u.kind === "weapon";
      btn.className = `upgrade-card rarity-${u.rarity} el-card-${u.el || "metal"}${isWep ? " is-weapon" : ""}`;
      btn.innerHTML = `
        <div class="card-top">
          <span class="card-icon">${u.icon}</span>
          <span style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
            ${isWep ? `<span class="card-wep-badge">${owned > 0 ? `进阶 Lv.${owned + 1}` : "新攻击方式"}</span>` : ""}
            <span class="card-el-badge ${u.el || "metal"}">${elInfo.name}</span>
            <span class="card-rarity">${rarityLabel[u.rarity]} · [${idx + 1}]</span>
          </span>
        </div>
        <div class="card-name">${u.name}</div>
        <div class="card-desc">${u.desc}</div>
        <div class="card-stat">${u.stat}</div>
        <div class="card-owned">${owned > 0 ? `已叠加 ×${owned}` : "尚未持有"}</div>
      `;
      btn.addEventListener("click", () => selectUpgrade(idx));
      ui.upgradeCards.appendChild(btn);
    });
  }

  function checkBuildSynergies() {
    const p = player;
    const el = p.elements;
    const hit = (id, title, sub) => {
      if (unlockedSynergies.has(id)) return;
      unlockedSynergies.add(id);
      showBanner(title, sub, 2.3);
      Audio.playLevelUp();
    };
    if (el.metal >= 2 && el.fire >= 2) { p.synCritBoom = true; hit("metalFire", "五行联动 · 炼狱爆击", "金+火：暴击引发烈焰爆裂！"); }
    if (el.water >= 1 && el.wood >= 1) { p.synFrostPoison = true; hit("waterWood", "五行联动 · 蚀骨霜毒", "水+木：霜毒目标易伤 +45%！"); }
    if (el.fire >= 1 && el.wood >= 1) { p.synBurnPoison = true; hit("fireWood", "五行联动 · 枯木燃爆", "火+木：灼烧死亡喷出毒雾！"); }
    if (el.earth >= 2 && el.metal >= 2 && !p.synIronFort) {
      p.synIronFort = true;
      p.armorChance = Math.min(0.8, p.armorChance + 0.25);
      hit("earthMetal", "五行联动 · 钢铁堡垒", "土+金：额外获得 +25% 护甲格挡！");
    }
    if (el.metal >= 1 && el.wood >= 1 && el.water >= 1 && el.fire >= 1 && el.earth >= 1) {
      p.fireRate *= 1.25;
      p.damage *= 1.35;
      p.moveSpeed *= 1.15;
      p.hp = p.maxHp;
      hit("allFive", "五行归宗 · 邪神降临", "全属性狂飙 + 生命回满！");
    }
    if (p.guns >= 2 && p.pellets >= 4) hit("twinShotgun", "流派成型 · 邪门双霰", "多管霰弹轰飞整片羊群！");
    if (p.gibBoomLevel >= 2) hit("chainBoom", "流派成型 · 连环肉爆", "击杀一只炸穿一屏幕！");
    if (p.bounces >= 2 && p.pierce >= 2) hit("blender", "流派成型 · 弹幕绞肉机", "穿透 + 跳弹全场乱窜！");
    if (p.guns >= 4) hit("armory", "流派成型 · 移动军火库", "火力已彻底失控！");
  }

  function selectUpgrade(idx) {
    const u = activeChoices[idx];
    if (!u || gameState !== "upgrade") return;
    u.apply(player);
    player.owned[u.id] = (player.owned[u.id] || 0) + 1;
    if (u.el && player.elements[u.el] !== undefined) {
      player.elements[u.el] += 1;
    }
    Audio.playCardPick();
    renderBuildBar();
    renderElementBar();

    if (pendingDrafts > 0) {
      pendingDrafts--;
      openUpgradeDraft("额外升级配给", "刚才连续升级，再挑一件！");
    } else {
      setScreen("playing");
      // 选完给一小段保护防止刚进场吃弹
      player.invuln = Math.max(player.invuln, 0.7);
      if (waveTimeLeft <= 0 && !enemies.some((e) => e.type === "boss")) {
        startWave(wave + 1);
      }
      // 五行独立武器升至 Lv.3 时触发「终极觉醒」演出！
      if (u.kind === "weapon" && u.wepKey && player.weapons[u.wepKey] === 3) {
        const evoMap = {
          blades: ["武器觉醒 · 血金诛邪剑", "猩红金刃高速绞杀并迸发火星！"],
          vines: ["武器觉醒 · 噬血灵藤", "紫翠毒藤每命中 10 次回复 1 生命！"],
          chain: ["武器觉醒 · 极光雷暴", "双层等离子雷链附带冰霜震荡波！"],
          meteor: ["武器觉醒 · 业火炼狱", "天火坠落额外留下持续灼烧法环！"],
          spikes: ["武器觉醒 · 山岳镇魂碑", "每根碑刺爆出玄武震荡波强力眩晕！"],
        };
        const evo = evoMap[u.wepKey];
        if (evo) {
          showBanner(evo[0], evo[1], 2.5);
          shockwaves.push({ x: player.x, y: player.y, r: 16, maxR: 220, color: "#ffd25a", life: 0.45, maxLife: 0.45 });
          Audio.playLevelUp();
        }
      } else {
        checkBuildSynergies();
      }
    }
    updateHud(true);
  }

  function renderElementBar() {
    if (!ui.elementBar || !player) return;
    ui.elementBar.innerHTML = Object.entries(ELEMENTS).map(([key, info]) => {
      const cnt = player.elements[key] || 0;
      return `<span class="el-pip el-${key}${cnt > 0 ? " active" : ""}">${info.name} ${cnt}</span>`;
    }).join("");
  }

  function renderBuildBar() {
    ui.buildBar.innerHTML = "";
    Object.entries(player.owned).forEach(([id, count]) => {
      const def = UPGRADES.find((u) => u.id === id);
      if (!def) return;
      const el = document.createElement("div");
      el.className = `build-icon rarity-${def.rarity}${def.kind === "weapon" ? " is-weapon" : ""}`;
      if (def.kind === "weapon" && ELEMENTS[def.el]) {
        el.style.borderColor = ELEMENTS[def.el].color;
      }
      el.title = `${def.name} ×${count}`;
      el.innerHTML = `${def.icon}<span class="build-count">×${count}</span>`;
      ui.buildBar.appendChild(el);
    });
  }

  // ====== 主更新循环 ======
  function updatePlaying(dt) {
    if (hitstop > 0) {
      hitstop -= dt;
      updateShake(dt);
      return;
    }
    if (slowmo > 0) {
      slowmo -= dt;
      dt *= 0.35;
    }
    elapsed += dt;
    bloodStampsThisFrame = 0;

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) ui.bannerToast.hidden = true;
    }

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    if (muzzleFlash > 0) muzzleFlash -= dt;

    const p = player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt);
    p.frenzyTimer = Math.max(0, p.frenzyTimer - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.meleeCd = Math.max(0, p.meleeCd - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.recoilKick = Math.max(0, p.recoilKick - dt * 42);
    if (bloodFootTimer > 0) bloodFootTimer -= dt;

    // 移动与翻滚（土系「震地翻滚」落地释放岩震波！）
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      if (p.dashTime <= 0 && p.quakeDashLevel > 0) {
        queueExplosion(p.x, p.y, 110 + p.quakeDashLevel * 28, 45 + p.quakeDashLevel * 38, true, "#c99c62");
      }
      p.vx = p.dashDx * (p.moveSpeed * 2.55);
      p.vy = p.dashDy * (p.moveSpeed * 2.55);
      if (Math.random() < 0.7) {
        particles.push({
          x: p.x, y: p.y, vx: 0, vy: 0, r: p.r * 0.78,
          color: "rgba(242,234,216,0.28)", life: 0.14, maxLife: 0.14,
        });
      }
    } else {
      let mx = 0, my = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
      if (mx === 0 && my === 0 && moveStick.active) {
        mx = moveStick.dx;
        my = moveStick.dy;
      }
      const len = Math.hypot(mx, my);
      const speedScale = moveStick.active && !keys.has("KeyW") && !keys.has("KeyA") && !keys.has("KeyS") && !keys.has("KeyD")
        ? Math.min(1, len)
        : 1;
      if (len > 0.04) {
        p.vx = lerp(p.vx, (mx / len) * p.moveSpeed * speedScale, Math.min(1, dt * 16));
        p.vy = lerp(p.vy, (my / len) * p.moveSpeed * speedScale, Math.min(1, dt * 16));
        p.stepPhase += dt * 13 * speedScale;
      } else {
        p.vx = lerp(p.vx, 0, Math.min(1, dt * 18));
        p.vy = lerp(p.vy, 0, Math.min(1, dt * 18));
      }
    }

    p.x = clamp(p.x + p.vx * dt, WALL_PAD + p.r, WORLD_W - WALL_PAD - p.r);
    p.y = clamp(p.y + p.vy * dt, WALL_PAD + p.r, WORLD_H - WALL_PAD - p.r);
    for (const pil of PILLARS) {
      const res = circleRectResolve(p.x, p.y, p.r, pil);
      if (res) { p.x += res.x; p.y += res.y; }
    }

    // 地面血脚印（写入对应 512×512 分块画布）
    if (bloodFootTimer > 0 && Math.hypot(p.vx, p.vy) > 90) {
      footprintTimer -= dt;
      if (footprintTimer <= 0) {
        footprintTimer = 0.14;
        const moveAng = Math.atan2(p.vy, p.vx);
        const side = Math.sin(p.stepPhase) > 0 ? 6 : -6;
        const fx = p.x + Math.cos(moveAng + Math.PI / 2) * side;
        const fy = p.y + Math.sin(moveAng + Math.PI / 2) * side;
        forDecalArea(fx, fy, 10, (dc, ox, oy) => {
          dc.save();
          dc.translate(fx - ox, fy - oy);
          dc.rotate(moveAng);
          dc.fillStyle = "rgba(155, 16, 22, 0.42)";
          dc.beginPath();
          dc.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
          dc.fill();
          dc.restore();
        });
      }
    }

    // 瞄准：手机手瞄右摇杆 > 手机自动锁敌 > 桌面鼠标瞄准（兼容 camZoom 动态缩放）
    lockedTarget = null;
    const viewW = vw / camZoom;
    const viewH = vh / camZoom;
    let aimWorldX = cam.x + (mouse.x - vw / 2) / camZoom;
    let aimWorldY = cam.y + (mouse.y - vh / 2) / camZoom;
    let lookAheadX = 0;
    let lookAheadY = 0;

    if (touchMode) {
      if (aimStick.active && Math.hypot(aimStick.dx, aimStick.dy) > 0.14) {
        p.aimAngle = Math.atan2(aimStick.dy, aimStick.dx);
        lookAheadX = aimStick.dx * 56;
        lookAheadY = aimStick.dy * 42;
      } else {
        const target = findNearestEnemy(p.x, p.y);
        if (target) {
          lockedTarget = target;
          p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
          lookAheadX = clamp((target.x - p.x) * 0.12, -52, 52);
          lookAheadY = clamp((target.y - p.y) * 0.12, -38, 38);
        } else if (Math.hypot(p.vx, p.vy) > 40) {
          p.aimAngle = Math.atan2(p.vy, p.vx);
        }
      }
    } else {
      p.aimAngle = Math.atan2(aimWorldY - p.y, aimWorldX - p.x);
      lookAheadX = clamp((aimWorldX - p.x) * 0.16, -110, 110);
      lookAheadY = clamp((aimWorldY - p.y) * 0.16, -80, 80);
    }

    const targetCamX = clamp(p.x + lookAheadX, Math.min(WORLD_W / 2, viewW / 2), Math.max(WORLD_W / 2, WORLD_W - viewW / 2));
    const targetCamY = clamp(p.y + lookAheadY, Math.min(WORLD_H / 2, viewH / 2), Math.max(WORLD_H / 2, WORLD_H - viewH / 2));
    cam.x = lerp(cam.x, targetCamX, Math.min(1, dt * 9.5));
    cam.y = lerp(cam.y, targetCamY, Math.min(1, dt * 9.5));

    // 开火（触控模式有敌人或手瞄时自动开火；喝了续命咖啡或加班狂热波次加速）
    const wantFire = touchMode
      ? ((autoFire && !!lockedTarget) || aimStick.active)
      : (mouse.down || autoFire);
    if (wantFire && p.fireCd <= 0) {
      const evRof = currentEvent && currentEvent.rofMult ? currentEvent.rofMult : 1;
      const effRof = p.fireRate * (p.frenzyTimer > 0 ? 1.45 : 1) * evRof;
      p.fireCd = 1 / effRof;
      firePlayerGuns();
    }

    // 场中定时刷新“续命黑咖啡 / 急救补给”引导玩家跑动
    if (wave >= 2) {
      supplyTimer -= dt;
      if (supplyTimer <= 0 && supplies.length < (currentEvent && currentEvent.supplyFast ? 3 : 2)) {
        supplyTimer = currentEvent && currentEvent.supplyFast ? rand(6, 9) : rand(12, 17);
        const sx = rand(WALL_PAD + 140, WORLD_W - WALL_PAD - 140);
        const sy = rand(WALL_PAD + 140, WORLD_H - WALL_PAD - 140);
        if (!PILLARS.some((pil) => pointInRect(sx, sy, { x: pil.x - 40, y: pil.y - 40, w: pil.w + 80, h: pil.h + 80 }))) {
          supplies.push({ x: sx, y: sy, r: 18, life: 16 });
        }
      }
    }
    for (let i = supplies.length - 1; i >= 0; i--) {
      const sp = supplies[i];
      sp.life -= dt;
      if (sp.life <= 0) { supplies.splice(i, 1); continue; }
      if (dist(p.x, p.y, sp.x, sp.y) < p.r + sp.r + 6) {
        const healAmt = 1 + (p.role && p.role.coffeeHealBonus ? p.role.coffeeHealBonus : 0);
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        p.frenzyTimer = 5.5;
        Audio.playLevelUp();
        shockwaves.push({ x: sp.x, y: sp.y, r: 10, maxR: 120, color: "#f2be49", life: 0.35, maxLife: 0.35 });
        spawnFloatText(p.x, p.y - 30, `☕ 加班狂热！+${healAmt}血`, "#ffd25a", 1.25);
        supplies.splice(i, 1);
      }
    }

    // 酸液腐蚀滩（敌方伤玩家；火+木联动生成的 friendly 毒雾灼伤羊群！）
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.life -= dt;
      if (h.life <= 0) { hazards.splice(i, 1); continue; }
      if (h.friendly) {
        h.tick = (h.tick || 0) - dt;
        if (h.tick <= 0) {
          h.tick = 0.35;
          for (const e of enemies) {
            if (!e || e.dead) continue;
            if (dist(e.x, e.y, h.x, h.y) < h.r + e.r) {
              damageEnemy(e, 18, 0, -1, 0, false, true, true);
            }
          }
          flushExplosions();
        }
      } else if (h.life < h.maxLife - 0.2 && dist(p.x, p.y, h.x, h.y) < h.r * 0.9 + p.r * 0.5) {
        hurtPlayer(1);
      }
    }

    // 刷怪与波次倒计时
    const bossActive = enemies.some((e) => e.type === "boss");
    if (!bossActive) {
      waveTimeLeft -= dt;
      // 无尽/第2波起：波次过半触发小高潮“羊潮突袭！”
      if (!midWaveRushDone && wave >= 2 && waveTimeLeft <= 11) {
        midWaveRushDone = true;
        const rushCount = Math.min(12, 4 + Math.floor(wave * 0.8));
        showBanner("羊潮突袭！", "守住这波小高潮", 1.5);
        Audio.playBleat(0.75);
        for (let i = 0; i < rushCount; i++) spawnWaveEnemy();
      }
      waveSpawnTimer -= dt;
      const interval = Math.max(0.22, 1.08 - wave * 0.11);
      if (waveSpawnTimer <= 0 && waveTimeLeft > 1.2) {
        waveSpawnTimer = interval;
        const batch = wave === 1 ? 1 : 1 + Math.floor(wave / 2);
        for (let i = 0; i < batch; i++) spawnWaveEnemy();
      }
      if (waveTimeLeft <= 0) {
        waveTimeLeft = 0;
        // 清场残余并给一波爆爽奖励
        enemies.forEach((e) => {
          stampWool(e.x, e.y, 2);
          spawnGibs(e.x, e.y, 0, -1, 4, false, e.type);
        });
        enemies = [];
        enemyBullets = [];
        pendingExplosions = [];
        pendingSpawns = [];
        // 过波回 1 血 + 刷新 +1
        p.hp = Math.min(p.maxHp, p.hp + 1);
        rerolls += 1;
        openUpgradeDraft(`第 ${wave} 波通关！`, "回血 +1 · 刷新 +1 · 挑一件强化再战");
        return;
      }
    }

    // 更新地面召唤预警圈（倒计时到 0 真正刷出变异羊）
    for (let i = pendingSpawns.length - 1; i >= 0; i--) {
      const ps = pendingSpawns[i];
      ps.t -= dt;
      if (ps.t <= 0) {
        spawnSheep(ps.type, ps.x, ps.y);
        shockwaves.push({ x: ps.x, y: ps.y, r: 6, maxR: 34, color: "#ff3138", life: 0.22, maxLife: 0.22 });
        pendingSpawns.splice(i, 1);
      }
    }

    // 黑市黄金秘匣拾取（回血 +2 + 立即奖 60 羊角币 + 额外三选一！）
    for (let i = chests.length - 1; i >= 0; i--) {
      const ch = chests[i];
      ch.bob += dt * 5;
      ch.life -= dt;
      if (ch.life <= 0) { chests.splice(i, 1); continue; }
      if (dist(p.x, p.y, ch.x, ch.y) < p.r + ch.r + 12) {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        meta.coins += 60;
        saveMeta();
        Audio.playLevelUp();
        shockwaves.push({ x: ch.x, y: ch.y, r: 12, maxR: 165, color: "#ffd25a", life: 0.42, maxLife: 0.42 });
        spawnFloatText(p.x, p.y - 34, "秘匣！+2血 +60币", "#ffd25a", 1.45);
        chests.splice(i, 1);
        pendingDrafts += 1;
        if (gameState === "playing") openUpgradeDraft("黑市黄金秘匣", "Boss 遗宝！额外白嫖一件强化！");
        return;
      }
    }

    // 漂浮灰烬/浮尘氛围
    for (const m of ambientMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < WALL_PAD) { m.y = WORLD_H - WALL_PAD; m.x = rand(WALL_PAD, WORLD_W - WALL_PAD); }
      if (m.x < WALL_PAD) m.x = WORLD_W - WALL_PAD;
      if (m.x > WORLD_W - WALL_PAD) m.x = WALL_PAD;
    }

    updateBullets(dt);
    updateEnemyBullets(dt);
    updateElementWeapons(dt);
    updateEnemies(dt);
    updateGems(dt);
    updateParticlesAndGibs(dt);
    updateShake(dt);

    if (meleeArc) {
      meleeArc.life -= dt;
      if (meleeArc.life <= 0) meleeArc = null;
    }

    // 缓存 Boss 状态（每帧仅扫描一次，供 HUD 与小地图共用）
    let bossCount = 0, bossCurHp = 0, bossTotHp = 0, bossFirstName = "";
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e && e.type === "boss" && !e.dead) {
        if (bossCount === 0) bossFirstName = e.bossName || "黑山羊 · 部门总监";
        bossCount++;
        bossCurHp += Math.max(0, e.hp);
        bossTotHp += e.maxHp;
      }
    }
    if (bossCount > 0) {
      if (hudCache.bossHidden !== false) { ui.bossHud.hidden = false; hudCache.bossHidden = false; }
      const bTitle = bossCount >= 2 ? "双尊查岗 · 终局对决" : bossFirstName;
      if (ui.bossName && hudCache.bossTitle !== bTitle) { ui.bossName.textContent = bTitle; hudCache.bossTitle = bTitle; }
      const bw = `${clamp((bossCurHp / (bossTotHp || 1)) * 100, 0, 100).toFixed(1)}%`;
      if (hudCache.bossBarW !== bw) { ui.bossBarFill.style.width = bw; hudCache.bossBarW = bw; }
      if (bossCount >= 2 && hudCache.bossPhase !== `双头目 ×${bossCount}`) {
        ui.bossPhase.textContent = `双头目 ×${bossCount}`;
        hudCache.bossPhase = `双头目 ×${bossCount}`;
      }
    } else if (hudCache.bossHidden !== true) {
      ui.bossHud.hidden = true;
      hudCache.bossHidden = true;
    }

    updateHud(false, bossCount > 0);
    minimapTimer -= dt;
  }

  // ====== 五行炫酷独立武器（金飞剑 / 木毒藤 / 水雷链 / 火天火 / 土碑刺） ======
  function buildLightningPoints(x1, y1, x2, y2, segs = 5, jitter = 18) {
    const pts = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const off = rand(-jitter, jitter);
      pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
    }
    pts.push({ x: x2, y: y2 });
    return pts;
  }

  function updateElementWeapons(dt) {
    const p = player;
    const w = p.weapons;
    const cds = p.weaponCds;

    // 1) 金 · 万剑考勤阵（Lv.3 觉醒为「血金诛邪剑」：猩红金刃更快双倍切击！）
    if (w.blades > 0) {
      const evo = w.blades >= 3;
      const bladeCount = Math.min(6, w.blades + 1);
      const orbitR = 76 + w.blades * 10;
      const spinSpd = (evo ? 4.4 : 3.2) + w.blades * 0.42;
      bladeAngle += spinSpd * dt;
      bladeTrailAlpha = lerp(bladeTrailAlpha, 1, Math.min(1, dt * 8));
      const bladeDmg = (evo ? 40 : 28) + w.blades * 18;
      for (let b = 0; b < bladeCount; b++) {
        const ang = bladeAngle + (b / bladeCount) * Math.PI * 2;
        const bx = p.x + Math.cos(ang) * orbitR;
        const by = p.y + Math.sin(ang) * orbitR;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e || e.dead) continue;
          if ((e.bladeCd || 0) > 0) continue;
          if (dist(bx, by, e.x, e.y) < e.r + (evo ? 26 : 22)) {
            e.bladeCd = Math.max(evo ? 0.16 : 0.22, (evo ? 0.34 : 0.42) - w.blades * 0.03);
            const nx = (e.x - p.x) / (dist(p.x, p.y, e.x, e.y) || 1);
            const ny = (e.y - p.y) / (dist(p.x, p.y, e.x, e.y) || 1);
            const isCrit = Math.random() < p.critChance * 0.85;
            damageEnemy(e, bladeDmg * (isCrit ? p.critMult : 1), nx, ny, 380, isCrit, false);
            spawnSparks(bx, by);
            Audio.playElementWeapon("metal");
          }
        }
      }
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e && !e.dead && e.bladeCd > 0) e.bladeCd -= dt;
      }
    }

    // 2) 木 · 鬼藤鞭笞（定时向最近多只羊甩出带刺毒藤，强力中毒 + 束缚减速）
    if (w.vines > 0) {
      cds.vines -= dt;
      if (cds.vines <= 0) {
        const range = 250 + w.vines * 36;
        const count = Math.min(5, 1 + w.vines);
        const candidates = [];
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e || e.dead) continue;
          const d = dist(p.x, p.y, e.x, e.y);
          if (d <= range) candidates.push({ e, d });
        }
        if (candidates.length > 0) {
          cds.vines = Math.max(1.05, 2.05 - w.vines * 0.16);
          candidates.sort((a, b) => a.d - b.d);
          const hitDmg = 30 + w.vines * 18;
          for (let k = 0; k < Math.min(count, candidates.length); k++) {
            const target = candidates[k].e;
            const ang = Math.atan2(target.y - p.y, target.x - p.x);
            const nx = Math.cos(ang), ny = Math.sin(ang);
            vineEffects.push({
              x1: p.x, y1: p.y, x2: target.x, y2: target.y,
              bend: (k % 2 === 0 ? 1 : -1) * rand(28, 56),
              life: 0.34, maxLife: 0.34,
            });
            target.poisonTimer = Math.max(target.poisonTimer || 0, 4.2);
            target.poisonDps = Math.max(target.poisonDps || 0, 16 + w.vines * 14);
            target.dizzy = Math.max(target.dizzy || 0, 0.35);
            damageEnemy(target, hitDmg, nx, ny, 220, false, false);
            // Lv.3 觉醒「噬血灵藤」：每命中 10 次回复 1 点生命！
            if (w.vines >= 3 && p.hp < p.maxHp) {
              p.vineHits = (p.vineHits || 0) + 1;
              if (p.vineHits >= 10) {
                p.vineHits = 0;
                p.hp = Math.min(p.maxHp, p.hp + 1);
                spawnFloatText(p.x, p.y - 28, "灵藤 +1血", "#82de48", 1.25);
              }
            }
          }
          Audio.playElementWeapon("wood");
        } else {
          cds.vines = 0.25;
        }
      }
    }

    // 3) 水 · 液氮雷链（冰青闪电链在羊群间弹跳，全员急冻减速！）
    if (w.chain > 0) {
      cds.chain -= dt;
      if (cds.chain <= 0) {
        const firstRange = 360 + w.chain * 32;
        let first = null, bestD = firstRange;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e || e.dead) continue;
          const d = dist(p.x, p.y, e.x, e.y);
          if (d < bestD) { bestD = d; first = e; }
        }
        if (first) {
          cds.chain = Math.max(0.95, 1.95 - w.chain * 0.16);
          const maxJumps = 2 + w.chain * 2;
          const jumpRange = 210 + w.chain * 24;
          const hitDmg = 34 + w.chain * 19;
          const visited = new Set();
          let prevX = p.x, prevY = p.y;
          let cur = first;
          for (let j = 0; j < maxJumps && cur; j++) {
            visited.add(cur);
            lightningEffects.push({
              pts: buildLightningPoints(prevX, prevY, cur.x, cur.y, 5, 16),
              life: 0.24, maxLife: 0.24,
            });
            cur.chillTimer = Math.max(cur.chillTimer || 0, 2.8 + w.chain * 0.45);
            if (w.chain >= 3) {
              shockwaves.push({ x: cur.x, y: cur.y, r: 8, maxR: 54, color: "#7de0ff", life: 0.22, maxLife: 0.22 });
            }
            const nx = (cur.x - prevX) / (dist(prevX, prevY, cur.x, cur.y) || 1);
            const ny = (cur.y - prevY) / (dist(prevX, prevY, cur.x, cur.y) || 1);
            damageEnemy(cur, hitDmg * Math.pow(0.92, j), nx, ny, 140, false, false);
            prevX = cur.x; prevY = cur.y;
            let nextE = null, nd = jumpRange;
            for (let i = 0; i < enemies.length; i++) {
              const e = enemies[i];
              if (!e || e.dead || visited.has(e)) continue;
              const d = dist(prevX, prevY, e.x, e.y);
              if (d < nd) { nd = d; nextE = e; }
            }
            cur = nextE;
          }
          Audio.playElementWeapon("water");
        } else {
          cds.chain = 0.25;
        }
      }
    }

    // 4) 火 · 红印天火（锁定羊群降下赤红陨火法阵，0.44s 后烈焰轰爆！）
    if (w.meteor > 0) {
      cds.meteor -= dt;
      if (cds.meteor <= 0) {
        const alive = enemies.filter((e) => e && !e.dead && dist(e.x, e.y, p.x, p.y) < 520);
        if (alive.length > 0) {
          cds.meteor = Math.max(1.35, 2.55 - w.meteor * 0.18);
          const count = Math.min(4, w.meteor);
          const rad = 82 + w.meteor * 16;
          const dmg = 64 + w.meteor * 36;
          for (let k = 0; k < count; k++) {
            const pickE = alive[Math.floor(Math.random() * alive.length)];
            meteorWarnings.push({
              x: clamp(pickE.x + rand(-24, 24), WALL_PAD + 40, WORLD_W - WALL_PAD - 40),
              y: clamp(pickE.y + rand(-24, 24), WALL_PAD + 40, WORLD_H - WALL_PAD - 40),
              r: rad,
              dmg,
              burnLevel: w.meteor,
              t: 0.44 + k * 0.12,
              maxT: 0.44 + k * 0.12,
            });
          }
        } else {
          cds.meteor = 0.3;
        }
      }
    }
    for (let i = meteorWarnings.length - 1; i >= 0; i--) {
      const m = meteorWarnings[i];
      m.t -= dt;
      if (m.t <= 0) {
        queueExplosion(m.x, m.y, m.r, m.dmg, true, "#ff6a2e");
        // Lv.3 觉醒「业火炼狱」：落地额外生成友方灼烧法环！
        if (m.burnLevel >= 3 && hazards.length < 18) {
          hazards.push({ x: m.x, y: m.y, r: Math.round(m.r * 0.56), life: 3.0, maxLife: 3.0, friendly: true });
        }
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e || e.dead) continue;
          if (dist(m.x, m.y, e.x, e.y) <= m.r + e.r) {
            e.burnTimer = Math.max(e.burnTimer || 0, 3.6);
            e.burnDps = Math.max(e.burnDps || 0, 20 + m.burnLevel * 16);
          }
        }
        Audio.playElementWeapon("fire");
        meteorWarnings.splice(i, 1);
      }
    }

    // 5) 土 · 石碑裂地（朝羊群方向撕裂地面爆出成排玄武岩碑刺，震晕并掀翻公羊！）
    if (w.spikes > 0) {
      cds.spikes -= dt;
      if (cds.spikes <= 0) {
        const target = findNearestEnemy(p.x, p.y);
        if (target && dist(p.x, p.y, target.x, target.y) < 420) {
          cds.spikes = Math.max(1.4, 2.5 - w.spikes * 0.18);
          const baseAng = Math.atan2(target.y - p.y, target.x - p.x);
          const rays = Math.min(7, 1 + Math.floor(w.spikes * 1.2));
          const spread = rays === 1 ? 0 : Math.min(Math.PI * 1.65, rays * 0.42);
          const dmg = 56 + w.spikes * 30;
          for (let r = 0; r < rays; r++) {
            const ang = rays === 1 ? baseAng : baseAng + (r / (rays - 1) - 0.5) * spread;
            for (let s = 1; s <= 3; s++) {
              const distOut = s * 64 + 18;
              const sx = clamp(p.x + Math.cos(ang) * distOut, WALL_PAD + 20, WORLD_W - WALL_PAD - 20);
              const sy = clamp(p.y + Math.sin(ang) * distOut, WALL_PAD + 20, WORLD_H - WALL_PAD - 20);
              spikeEffects.push({
                x: sx, y: sy, ang,
                h: 22 + s * 6 + w.spikes * 3,
                life: 0.42, maxLife: 0.42,
              });
              // Lv.3 觉醒「山岳镇魂碑」：爆出土金震荡波！
              if (w.spikes >= 3 && s === 2 && shockwaves.length < 28) {
                shockwaves.push({ x: sx, y: sy, r: 10, maxR: 88, color: "#e8c799", life: 0.28, maxLife: 0.28 });
              }
              for (let j = 0; j < enemies.length; j++) {
                const e = enemies[j];
                if (!e || e.dead) continue;
                if (dist(sx, sy, e.x, e.y) <= e.r + 34) {
                  damageEnemy(e, dmg, Math.cos(ang), Math.sin(ang), 620, false, false);
                  e.dizzy = Math.max(e.dizzy || 0, 0.55);
                }
              }
              for (let j = props.length - 1; j >= 0; j--) {
                if (dist(sx, sy, props[j].x, props[j].y) <= props[j].r + 28) {
                  breakProp(props[j]);
                  props.splice(j, 1);
                }
              }
            }
          }
          addShake(0.24, Math.cos(baseAng), Math.sin(baseAng));
          Audio.playElementWeapon("earth");
        } else {
          cds.spikes = 0.25;
        }
      }
    }

    // 视觉特效衰减
    for (let i = vineEffects.length - 1; i >= 0; i--) {
      vineEffects[i].life -= dt;
      if (vineEffects[i].life <= 0) vineEffects.splice(i, 1);
    }
    for (let i = lightningEffects.length - 1; i >= 0; i--) {
      lightningEffects[i].life -= dt;
      if (lightningEffects[i].life <= 0) lightningEffects.splice(i, 1);
    }
    for (let i = spikeEffects.length - 1; i >= 0; i--) {
      spikeEffects[i].life -= dt;
      if (spikeEffects[i].life <= 0) spikeEffects.splice(i, 1);
    }
    flushExplosions();
  }

  function drawElementWeapons(viewL, viewR, viewT, viewB) {
    const p = player;
    if (!p) return;

    // 4) 火 · 红印天火预警法阵 + 坠落火柱（底层）
    for (let i = 0; i < meteorWarnings.length; i++) {
      const m = meteorWarnings[i];
      if (m.x + m.r < viewL || m.x - m.r > viewR || m.y + m.r < viewT || m.y - m.r > viewB) continue;
      const prog = 1 - m.t / m.maxT;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = `rgba(255, 74, 34, ${0.12 + prog * 0.26})`;
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 198, 92, ${0.55 + prog * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, m.r * (1 - prog * 0.72), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#ff4a26";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.stroke();
      // 预渲染光晕精灵
      ctx.globalAlpha = 0.3 + prog * 0.6;
      ctx.drawImage(meteorGlowSprite, -m.r * 0.85, -m.r * 0.85, m.r * 1.7, m.r * 1.7);
      // 彗星拖尾从右上高速坠落
      if (prog > 0.35) {
        const drop = (1 - prog) / 0.65;
        const cx = drop * 110;
        const cy = -drop * 260;
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#ff9a3c";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx + 38, cy - 88);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.fillStyle = "#fff6cc";
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5) 土 · 石碑裂地（玄武岩尖刺 + 琥珀符文边）
    for (let i = 0; i < spikeEffects.length; i++) {
      const sp = spikeEffects[i];
      if (sp.x + 48 < viewL || sp.x - 48 > viewR || sp.y + 48 < viewT || sp.y - 48 > viewB) continue;
      const a = clamp(sp.life / sp.maxLife, 0, 1);
      const pop = a > 0.72 ? (1 - (a - 0.72) / 0.28) : a / 0.72;
      const hh = sp.h * Math.max(0.15, pop);
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.ang);
      ctx.globalAlpha = Math.min(1, a * 1.4);
      // 地面裂纹底
      ctx.fillStyle = "#1c130d";
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // 玄武岩碑刺主体
      ctx.fillStyle = "#4d3e30";
      ctx.strokeStyle = "#d9ae6e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 8);
      ctx.lineTo(-5, -hh);
      ctx.lineTo(6, -hh * 0.78);
      ctx.lineTo(13, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2) 木 · 鬼藤鞭笞（带刺翡翠长藤）
    for (let i = 0; i < vineEffects.length; i++) {
      const v = vineEffects[i];
      const a = clamp(v.life / v.maxLife, 0, 1);
      const mx = (v.x1 + v.x2) * 0.5;
      const my = (v.y1 + v.y2) * 0.5;
      const ang = Math.atan2(v.y2 - v.y1, v.x2 - v.x1);
      const cpx = mx - Math.sin(ang) * v.bend * (0.4 + 0.6 * a);
      const cpy = my + Math.cos(ang) * v.bend * (0.4 + 0.6 * a);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = "round";
      ctx.strokeStyle = (player.weapons.vines >= 3) ? "#b36bff" : "#205218";
      ctx.lineWidth = 9 * a + 2;
      ctx.beginPath();
      ctx.moveTo(v.x1, v.y1);
      ctx.quadraticCurveTo(cpx, cpy, v.x2, v.y2);
      ctx.stroke();
      ctx.strokeStyle = "#8af257";
      ctx.lineWidth = 3.5 * a + 1;
      ctx.stroke();
      // 末端荆棘爆点
      ctx.fillStyle = "#d8ff9e";
      ctx.beginPath();
      ctx.arc(v.x2, v.y2, 8 * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3) 水 · 液氮雷链（冰青分形电弧 + 霜环）
    for (let i = 0; i < lightningEffects.length; i++) {
      const l = lightningEffects[i];
      const a = clamp(l.life / l.maxLife, 0, 1);
      const pts = l.pts;
      if (pts.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.strokeStyle = (player.weapons.chain >= 3) ? "#a5f0ff" : "#36b8ff";
      ctx.lineWidth = ((player.weapons.chain >= 3) ? 12 : 8) * a + 2;
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.8 * a + 0.8;
      ctx.stroke();
      const endP = pts[pts.length - 1];
      ctx.strokeStyle = "#7de0ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(endP.x, endP.y, 18 * (1.2 - a * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1) 金 · 万剑考勤阵（Lv.3 觉醒为「血金诛邪剑」猩红金刃！）
    if (p.weapons.blades > 0) {
      const evo = p.weapons.blades >= 3;
      const bladeCount = Math.min(6, p.weapons.blades + 1);
      const orbitR = 76 + p.weapons.blades * 10;
      ctx.save();
      ctx.globalAlpha = (evo ? 0.34 : 0.22) * bladeTrailAlpha;
      ctx.strokeStyle = evo ? "#ff3b3f" : "#f2c14e";
      ctx.lineWidth = evo ? 8 : 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, orbitR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      for (let b = 0; b < bladeCount; b++) {
        const ang = bladeAngle + (b / bladeCount) * Math.PI * 2;
        const bx = p.x + Math.cos(ang) * orbitR;
        const by = p.y + Math.sin(ang) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang + Math.PI * 0.5);
        ctx.strokeStyle = evo ? "rgba(255, 62, 62, 0.72)" : "rgba(255, 206, 92, 0.55)";
        ctx.lineWidth = evo ? 5.5 : 4;
        ctx.beginPath();
        ctx.moveTo(evo ? -34 : -26, 4);
        ctx.quadraticCurveTo(-10, -2, 0, 0);
        ctx.stroke();
        ctx.fillStyle = evo ? "#ffd6d6" : "#fff3bf";
        ctx.strokeStyle = evo ? "#c91820" : "#8a5a12";
        ctx.lineWidth = evo ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(evo ? 24 : 19, 0);
        ctx.lineTo(-10, evo ? -6.5 : -5);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, evo ? 6.5 : 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = evo ? "#f2be49" : "#c91820";
        ctx.fillRect(-13, -6, 3.5, 12);
        ctx.restore();
      }
    }
  }

  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      let alive = b.life > 0;

      // 边界弹射或销毁
      if (alive && (b.x < WALL_PAD + b.r || b.x > WORLD_W - WALL_PAD - b.r)) {
        if (b.bounces > 0) {
          b.bounces--;
          b.vx = -b.vx;
          b.x = clamp(b.x, WALL_PAD + b.r, WORLD_W - WALL_PAD - b.r);
          b.hitSet.clear();
          spawnSparks(b.x, b.y);
        } else {
          spawnSparks(b.x, b.y);
          alive = false;
        }
      }
      if (alive && (b.y < WALL_PAD + b.r || b.y > WORLD_H - WALL_PAD - b.r)) {
        if (b.bounces > 0) {
          b.bounces--;
          b.vy = -b.vy;
          b.y = clamp(b.y, WALL_PAD + b.r, WORLD_H - WALL_PAD - b.r);
          b.hitSet.clear();
          spawnSparks(b.x, b.y);
        } else {
          spawnSparks(b.x, b.y);
          alive = false;
        }
      }

      // 水泥柱碰撞/弹射
      if (alive) {
        for (const pil of PILLARS) {
          if (pointInRect(b.x, b.y, { x: pil.x - b.r, y: pil.y - b.r, w: pil.w + b.r * 2, h: pil.h + b.r * 2 })) {
            spawnSparks(b.x, b.y);
            if (b.bounces > 0) {
              b.bounces--;
              const res = circleRectResolve(b.x, b.y, b.r + 2, pil);
              if (res) {
                if (Math.abs(res.nx) > Math.abs(res.ny)) b.vx = -b.vx;
                else b.vy = -b.vy;
                b.x += res.x;
                b.y += res.y;
                b.hitSet.clear();
              }
            } else {
              alive = false;
            }
            break;
          }
        }
      }

      // 击碎可破坏办公杂物（爆纸屑、水花！）
      if (alive) {
        for (let j = props.length - 1; j >= 0; j--) {
          const pr = props[j];
          if (dist(b.x, b.y, pr.x, pr.y) < pr.r + b.r) {
            pr.hp -= b.dmg * 0.7;
            pr.flash = 0.08;
            if (pr.hp <= 0) {
              breakProp(pr);
              props.splice(j, 1);
            } else {
              spawnSparks(b.x, b.y);
            }
            if (b.pierce > 0) b.pierce--;
            else { alive = false; break; }
          }
        }
      }

      // 击中羊群（不直接 splice，配合 flushExplosions 安全清理）
      if (alive) {
        const spd = Math.hypot(b.vx, b.vy) || 1;
        const dx = b.vx / spd;
        const dy = b.vy / spd;
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e || e.dead || b.hitSet.has(e)) continue;
          if (dist(b.x, b.y, e.x, e.y) < e.r + b.r) {
            b.hitSet.add(e);
            damageEnemy(e, b.dmg, dx, dy, b.knockback, b.isCrit, false);
            if (b.pierce > 0) {
              b.pierce--;
              b.dmg *= 0.94;
            } else {
              alive = false;
              break;
            }
          }
        }
      }

      if (!alive) bullets.splice(i, 1);
    }
    flushExplosions();
  }

  function breakProp(pr) {
    if (pr.kind === "box") {
      for (let i = 0; i < 6; i++) {
        stampPaper(pr.x + rand(-24, 24), pr.y + rand(-24, 24), rand(0, Math.PI * 2), 0.85);
      }
      for (let i = 0; i < 12; i++) {
        const a = rand(0, Math.PI * 2);
        particles.push({
          x: pr.x, y: pr.y, vx: Math.cos(a) * rand(70, 220), vy: Math.sin(a) * rand(70, 220),
          r: rand(3, 6), color: i % 2 === 0 ? "#efe6d2" : "#b89058", life: 0.45, maxLife: 0.45,
        });
      }
    } else if (pr.kind === "cooler") {
      forDecalArea(pr.x, pr.y, 40, (dc, ox, oy) => {
        dc.fillStyle = "rgba(85, 190, 225, 0.36)";
        dc.beginPath();
        dc.arc(pr.x - ox, pr.y - oy, 34, 0, Math.PI * 2);
        dc.fill();
      });
      for (let i = 0; i < 14; i++) {
        const a = rand(0, Math.PI * 2);
        particles.push({
          x: pr.x, y: pr.y, vx: Math.cos(a) * rand(80, 240), vy: Math.sin(a) * rand(80, 240),
          r: rand(3, 6), color: "#7adfff", life: 0.42, maxLife: 0.42,
        });
      }
    } else {
      const col = pr.kind === "plant" ? "#579e3c" : pr.kind === "crate" ? "#9e7242" : "#6b5d50";
      for (let i = 0; i < 12; i++) {
        const a = rand(0, Math.PI * 2);
        particles.push({
          x: pr.x, y: pr.y, vx: Math.cos(a) * rand(60, 200), vy: Math.sin(a) * rand(60, 200),
          r: rand(3, 6), color: col, life: 0.4, maxLife: 0.4,
        });
      }
    }
    Audio.playGib(false);
  }

  function spawnSparks(x, y) {
    for (let i = 0; i < 5; i++) {
      const a = rand(0, Math.PI * 2);
      particles.push({
        x, y, vx: Math.cos(a) * rand(90, 220), vy: Math.sin(a) * rand(90, 220),
        r: rand(2, 3.5), color: "#f2be49", life: 0.14, maxLife: 0.14,
      });
    }
  }

  function updateEnemyBullets(dt) {
    const p = player;
    if (enemyBullets.length > 120) enemyBullets.splice(0, enemyBullets.length - 120);
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;

      if (eb.life <= 0) {
        enemyBullets.splice(i, 1);
        continue;
      }
      if (eb.puddle && Math.random() < 0.28 && particles.length < 240) {
        particles.push({ x: eb.x, y: eb.y, vx: rand(-22, 22), vy: rand(-22, 22), r: 2.8, color: "#82de48", life: 0.22, maxLife: 0.22 });
      }
      if (eb.x < WALL_PAD || eb.x > WORLD_W - WALL_PAD || eb.y < WALL_PAD || eb.y > WORLD_H - WALL_PAD) {
        if (eb.puddle) {
          if (hazards.length > 18) hazards.shift();
          hazards.push({ x: clamp(eb.x, WALL_PAD + 28, WORLD_W - WALL_PAD - 28), y: clamp(eb.y, WALL_PAD + 28, WORLD_H - WALL_PAD - 28), r: 30, life: 3.2, maxLife: 3.2 });
        }
        enemyBullets.splice(i, 1);
        continue;
      }

      if (PILLARS.some((pil) => pointInRect(eb.x, eb.y, pil))) {
        enemyBullets.splice(i, 1);
        continue;
      }

      if (dist(eb.x, eb.y, p.x, p.y) < eb.r + p.r - 2) {
        hurtPlayer(1);
        enemyBullets.splice(i, 1);
      }
    }
  }

  function updateEnemies(dt) {
    const p = player;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.squash = Math.max(0, e.squash - dt * 3.8);
      e.hasteTimer = Math.max(0, e.hasteTimer - dt);
      e.dizzy = Math.max(0, e.dizzy - dt);
      e.hopPhase += dt * (e.hasteTimer > 0 ? 15 : 10);

      // 五行持续异常状态（中毒 DOT / 灼烧 DOT / 冰冻减速）
      if (e.poisonTimer > 0) {
        e.poisonTimer -= dt;
        e.poisonTick = (e.poisonTick || 0) - dt;
        if (e.poisonTick <= 0) {
          e.poisonTick = 0.55;
          damageEnemy(e, (e.poisonDps || 18) * 0.55, 0, -1, 0, false, true, true);
          if (e.dead) continue;
        }
      }
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick = (e.burnTick || 0) - dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.42;
          damageEnemy(e, (e.burnDps || 24) * 0.42, 0, -1, 0, false, true, true);
          if (e.dead) continue;
        }
      }
      if (e.chillTimer > 0) e.chillTimer -= dt;

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      const speedMult = (e.hasteTimer > 0 ? 1.48 : 1.0) * (currentEvent && currentEvent.speedMult ? currentEvent.speedMult : 1) * (e.chillTimer > 0 ? 0.58 : 1.0);

      if (e.dizzy > 0) {
        e.vx = lerp(e.vx, 0, Math.min(1, dt * 8));
        e.vy = lerp(e.vy, 0, Math.min(1, dt * 8));
      } else if (e.type === "biter" || e.type === "bomber") {
        e.facing = Math.atan2(ny, nx);
        e.vx = nx * e.speed * speedMult;
        e.vy = ny * e.speed * speedMult;
      } else if (e.type === "ram") {
        e.stateTimer -= dt;
        if (e.state === "chase") {
          e.facing = Math.atan2(ny, nx);
          e.vx = nx * e.speed * speedMult;
          e.vy = ny * e.speed * speedMult;
          if (d < 370 && e.stateTimer <= 0) {
            e.state = "windup";
            e.stateTimer = 0.62;
            e.chargeDx = nx;
            e.chargeDy = ny;
            e.vx = 0;
            e.vy = 0;
          }
        } else if (e.state === "windup") {
          e.vx = 0;
          e.vy = 0;
          if (e.stateTimer <= 0) {
            e.state = "charge";
            e.stateTimer = 0.72;
            Audio.playBleat(0.7);
          }
        } else if (e.state === "charge") {
          e.vx = e.chargeDx * 540 * speedMult;
          e.vy = e.chargeDy * 540 * speedMult;
          if (e.stateTimer <= 0) {
            e.state = "chase";
            e.stateTimer = rand(2.2, 3.2);
          }
        }
      } else if (e.type === "spitter") {
        e.facing = Math.atan2(ny, nx);
        e.stateTimer -= dt;
        const desired = d > 360 ? 1 : d < 210 ? -0.75 : 0;
        e.vx = nx * e.speed * desired * speedMult + (-ny * 0.35 * e.speed);
        e.vy = ny * e.speed * desired * speedMult + (nx * 0.35 * e.speed);
        if (e.stateTimer <= 0 && d < 560) {
          e.stateTimer = rand(2.0, 2.9);
          const ang = Math.atan2(ny, nx);
          enemyBullets.push({
            x: e.x + Math.cos(ang) * 18,
            y: e.y + Math.sin(ang) * 18,
            vx: Math.cos(ang) * 320,
            vy: Math.sin(ang) * 320,
            r: 9,
            color: "#82de48",
            puddle: true,
            life: 1.5,
          });
        }
      } else if (e.type === "acolyte") {
        e.facing = Math.atan2(ny, nx);
        e.stateTimer -= dt;
        const desired = d > 420 ? 1 : d < 270 ? -0.8 : 0.1;
        e.vx = nx * e.speed * desired * speedMult;
        e.vy = ny * e.speed * desired * speedMult;
        if (e.stateTimer <= 0) {
          e.stateTimer = 4.6;
          shockwaves.push({ x: e.x, y: e.y, r: 16, maxR: 210, color: "#f2be49", life: 0.45, maxLife: 0.45 });
          for (const ally of enemies) {
            if (dist(e.x, e.y, ally.x, ally.y) < 220) ally.hasteTimer = 3.0;
          }
          if (enemies.length < 75) {
            spawnSheep("biter", clamp(e.x + rand(-40, 40), WALL_PAD + 30, WORLD_W - WALL_PAD - 30), clamp(e.y + rand(-40, 40), WALL_PAD + 30, WORLD_H - WALL_PAD - 30));
            spawnSheep("biter", clamp(e.x + rand(-40, 40), WALL_PAD + 30, WORLD_W - WALL_PAD - 30), clamp(e.y + rand(-40, 40), WALL_PAD + 30, WORLD_H - WALL_PAD - 30));
          }
        }
      } else if (e.type === "boss") {
        updateBossAI(e, dt, nx, ny, d);
      }

      // 击退衰减与实际移动
      e.kbx *= Math.pow(0.0025, dt);
      e.kby *= Math.pow(0.0025, dt);
      e.x += (e.vx + e.kbx) * dt;
      e.y += (e.vy + e.kby) * dt;

      // 羊群轻微互推避免全叠成一个点
      if (e.type !== "boss") {
        for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
          const o = enemies[j];
          const sx = e.x - o.x;
          const sy = e.y - o.y;
          const sd = Math.hypot(sx, sy);
          const minD = e.r + o.r - 2;
          if (sd > 0.01 && sd < minD) {
            const push = (minD - sd) * 0.35;
            e.x += (sx / sd) * push;
            e.y += (sy / sd) * push;
            if (o.type !== "boss") {
              o.x -= (sx / sd) * push;
              o.y -= (sy / sd) * push;
            }
          }
        }
      }

      // 撞墙 / 撞柱（冲锋羊撞墙会晕眩！）
      let hitWall = false;
      if (e.x < WALL_PAD + e.r) { e.x = WALL_PAD + e.r; hitWall = true; }
      if (e.x > WORLD_W - WALL_PAD - e.r) { e.x = WORLD_W - WALL_PAD - e.r; hitWall = true; }
      if (e.y < WALL_PAD + e.r) { e.y = WALL_PAD + e.r; hitWall = true; }
      if (e.y > WORLD_H - WALL_PAD - e.r) { e.y = WORLD_H - WALL_PAD - e.r; hitWall = true; }
      for (const pil of PILLARS) {
        const res = circleRectResolve(e.x, e.y, e.r, pil);
        if (res) { e.x += res.x; e.y += res.y; hitWall = true; }
      }
      if (hitWall && e.state === "charge") {
        e.state = e.type === "boss" ? "stalk" : "chase";
        e.dizzy = e.type === "boss" ? 0.6 : 1.05;
        e.stateTimer = e.type === "boss" ? 1.1 : 2.5;
        addShake(e.type === "boss" ? 0.5 : 0.2, 0, 0);
      }

      // 被高击退飞驰时顺带拖出放射血擦痕
      if (Math.hypot(e.kbx, e.kby) > 190 && Math.random() < 0.42) {
        stampBlood(e.x, e.y, 9, 2, e.type === "spitter" ? "#5fa630" : "#8f1015", e.kbx, e.kby);
      }

      // 贴脸咬人
      if (!e.dead && dist(e.x, e.y, p.x, p.y) < e.r + p.r - 4) {
        if (e.type === "bomber") {
          e.dead = true;
          queueExplosion(e.x, e.y, 130, 80, false, "#ff4a36");
          continue;
        } else {
          hurtPlayer(1);
        }
      }
    }
    flushExplosions();
  }

  function updateBossAI(e, dt, nx, ny, d) {
    e.stateTimer -= dt;
    const p2 = e.phase2;
    const kind = e.bossKind || "director";

    // —— 二章 Boss：血雾羊后 · 行政总裁（毒酸喷泉 / 血雾瞬移 / 召唤毒羊） ——
    if (kind === "matriarch") {
      if (e.state === "stalk") {
        e.facing = Math.atan2(ny, nx);
        e.vx = nx * e.speed * (p2 ? 1.35 : 1.0);
        e.vy = ny * e.speed * (p2 ? 1.35 : 1.0);
        if (e.stateTimer <= 0) {
          const pat = e.patternIdx % 3;
          e.patternIdx++;
          if (pat === 0) {
            e.state = "fountain";
            e.stateTimer = p2 ? 1.85 : 1.45;
            e.shotTick = 0;
            e.vx = 0; e.vy = 0;
          } else if (pat === 1) {
            e.state = "blink";
            e.stateTimer = 0.52;
            e.vx = 0; e.vy = 0;
            shockwaves.push({ x: e.x, y: e.y, r: 16, maxR: 135, color: "#e048ff", life: 0.35, maxLife: 0.35 });
          } else {
            e.state = "summon";
            e.stateTimer = 0.75;
            e.vx = 0; e.vy = 0;
            Audio.playBossBell();
            shockwaves.push({ x: e.x, y: e.y, r: 24, maxR: 260, color: "#82de48", life: 0.5, maxLife: 0.5 });
            const cnt = p2 ? 5 : 3;
            for (let k = 0; k < cnt; k++) {
              const a = (k / cnt) * Math.PI * 2;
              spawnSheep(k % 2 === 0 ? "spitter" : "bomber", clamp(e.x + Math.cos(a) * 115, WALL_PAD + 36, WORLD_W - WALL_PAD - 36), clamp(e.y + Math.sin(a) * 115, WALL_PAD + 36, WORLD_H - WALL_PAD - 36));
            }
          }
        }
      } else if (e.state === "fountain") {
        e.shotTick -= dt;
        e.spiralAng = (e.spiralAng || 0) + dt * 2.2;
        if (e.shotTick <= 0) {
          e.shotTick = p2 ? 0.34 : 0.44;
          const ways = p2 ? 10 : 8;
          for (let k = 0; k < ways; k++) {
            const ang = e.spiralAng + (k / ways) * Math.PI * 2;
            enemyBullets.push({
              x: e.x + Math.cos(ang) * 44, y: e.y + Math.sin(ang) * 44,
              vx: Math.cos(ang) * (p2 ? 320 : 275), vy: Math.sin(ang) * (p2 ? 320 : 275),
              r: 9.5, color: k % 2 === 0 ? "#82de48" : "#e048ff", puddle: k % 2 === 0, life: 2.1,
            });
          }
        }
        if (e.stateTimer <= 0) { e.state = "stalk"; e.stateTimer = p2 ? 1.1 : 1.55; }
      } else if (e.state === "blink") {
        if (e.stateTimer <= 0) {
          const ang = rand(0, Math.PI * 2);
          e.x = clamp(player.x + Math.cos(ang) * 240, WALL_PAD + 70, WORLD_W - WALL_PAD - 70);
          e.y = clamp(player.y + Math.sin(ang) * 240, WALL_PAD + 70, WORLD_H - WALL_PAD - 70);
          shockwaves.push({ x: e.x, y: e.y, r: 18, maxR: 165, color: "#e048ff", life: 0.4, maxLife: 0.4 });
          addShake(0.28, 0, 0);
          Audio.playBleat(0.95);
          e.state = "stalk";
          e.stateTimer = p2 ? 1.0 : 1.4;
        }
      } else if (e.state === "summon") {
        if (e.stateTimer <= 0) { e.state = "stalk"; e.stateTimer = p2 ? 1.15 : 1.5; }
      }
      return;
    }

    // —— 三章 Boss：祭坛双头魔 · 董事长（旋转十字骨刺 / 三连地震 / 精英援军） ——
    if (kind === "hydra") {
      if (e.state === "stalk") {
        e.facing = Math.atan2(ny, nx);
        e.vx = nx * e.speed * (p2 ? 1.32 : 1.0);
        e.vy = ny * e.speed * (p2 ? 1.32 : 1.0);
        if (e.stateTimer <= 0) {
          const pat = e.patternIdx % 3;
          e.patternIdx++;
          if (pat === 0) {
            e.state = "spiral";
            e.stateTimer = p2 ? 2.1 : 1.7;
            e.shotTick = 0;
            e.vx = 0; e.vy = 0;
          } else if (pat === 1) {
            e.state = "quake";
            e.stateTimer = 1.65;
            e.shotTick = 0;
            e.vx = 0; e.vy = 0;
          } else {
            e.state = "summon";
            e.stateTimer = 0.8;
            e.vx = 0; e.vy = 0;
            Audio.playBossBell();
            shockwaves.push({ x: e.x, y: e.y, r: 30, maxR: 340, color: "#f2be49", life: 0.55, maxLife: 0.55 });
            spawnSheep("acolyte", clamp(e.x - 110, WALL_PAD + 40, WORLD_W - WALL_PAD - 40), clamp(e.y, WALL_PAD + 40, WORLD_H - WALL_PAD - 40));
            spawnSheep("ram", clamp(e.x + 110, WALL_PAD + 40, WORLD_W - WALL_PAD - 40), clamp(e.y, WALL_PAD + 40, WORLD_H - WALL_PAD - 40));
            if (p2) spawnSheep("bomber", clamp(e.x, WALL_PAD + 40, WORLD_W - WALL_PAD - 40), clamp(e.y + 110, WALL_PAD + 40, WORLD_H - WALL_PAD - 40));
          }
        }
      } else if (e.state === "spiral") {
        e.shotTick -= dt;
        e.spiralAng = (e.spiralAng || 0) + dt * (p2 ? 3.2 : 2.4);
        if (e.shotTick <= 0) {
          e.shotTick = p2 ? 0.14 : 0.19;
          const arms = p2 ? 6 : 4;
          for (let k = 0; k < arms; k++) {
            const ang = e.spiralAng + (k / arms) * Math.PI * 2;
            enemyBullets.push({
              x: e.x + Math.cos(ang) * 56, y: e.y + Math.sin(ang) * 56,
              vx: Math.cos(ang) * (p2 ? 380 : 330), vy: Math.sin(ang) * (p2 ? 380 : 330),
              r: 10, color: k % 2 === 0 ? "#f2be49" : "#ff3138", puddle: false, life: 2.3,
            });
          }
        }
        if (e.stateTimer <= 0) { e.state = "stalk"; e.stateTimer = p2 ? 1.15 : 1.55; }
      } else if (e.state === "quake") {
        e.shotTick -= dt;
        if (e.shotTick <= 0) {
          e.shotTick = 0.52;
          stampScorch(e.x, e.y, 130);
          shockwaves.push({ x: e.x, y: e.y, r: 26, maxR: 255, color: "#ffd25a", life: 0.44, maxLife: 0.44 });
          addShake(0.42, 0, 0);
          Audio.playElementWeapon("earth");
          if (dist(player.x, player.y, e.x, e.y) < 175) hurtPlayer(1);
        }
        if (e.stateTimer <= 0) { e.state = "stalk"; e.stateTimer = p2 ? 1.05 : 1.45; }
      } else if (e.state === "summon") {
        if (e.stateTimer <= 0) { e.state = "stalk"; e.stateTimer = p2 ? 1.15 : 1.5; }
      }
      return;
    }

    // —— 一章 Boss：黑山羊 · 部门总监（扇形骨刺 / 红线冲锋 / 招羊） ——
    if (e.state === "stalk") {
      e.facing = Math.atan2(ny, nx);
      e.vx = nx * e.speed * (p2 ? 1.38 : 1.0);
      e.vy = ny * e.speed * (p2 ? 1.38 : 1.0);
      if (e.stateTimer <= 0) {
        const pat = e.patternIdx % 3;
        e.patternIdx++;
        if (pat === 0) {
          // 扇形骨刺/血球弹幕
          e.state = "barrage";
          e.stateTimer = p2 ? 1.55 : 1.25;
          e.vx = 0; e.vy = 0;
          e.shotTick = 0;
        } else if (pat === 1) {
          // 冲锋红线蓄力
          e.state = "windup";
          e.stateTimer = p2 ? 0.56 : 0.72;
          e.chargeDx = nx;
          e.chargeDy = ny;
          e.vx = 0; e.vy = 0;
        } else {
          // 敲钟招羊群
          e.state = "summon";
          e.stateTimer = 0.75;
          e.vx = 0; e.vy = 0;
          Audio.playBossBell();
          shockwaves.push({ x: e.x, y: e.y, r: 30, maxR: 320, color: "#f2be49", life: 0.55, maxLife: 0.55 });
          const count = p2 ? 6 : 4;
          for (let k = 0; k < count; k++) {
            const a = (k / count) * Math.PI * 2;
            const kind = k % 3 === 0 ? "bomber" : "biter";
            spawnSheep(kind, clamp(e.x + Math.cos(a) * 110, WALL_PAD + 36, WORLD_W - WALL_PAD - 36), clamp(e.y + Math.sin(a) * 110, WALL_PAD + 36, WORLD_H - WALL_PAD - 36));
          }
        }
      }
    } else if (e.state === "barrage") {
      e.shotTick -= dt;
      if (e.shotTick <= 0) {
        e.shotTick = p2 ? 0.28 : 0.38;
        const base = Math.atan2(ny, nx);
        const ways = p2 ? 7 : 5;
        for (let k = 0; k < ways; k++) {
          const ang = base + (k - (ways - 1) / 2) * 0.22;
          enemyBullets.push({
            x: e.x + Math.cos(ang) * 48,
            y: e.y + Math.sin(ang) * 48,
            vx: Math.cos(ang) * (p2 ? 390 : 330),
            vy: Math.sin(ang) * (p2 ? 390 : 330),
            r: 10,
            color: p2 ? "#ff3138" : "#f2be49",
            puddle: false,
            life: 2.4,
          });
        }
      }
      if (e.stateTimer <= 0) {
        e.state = "stalk";
        e.stateTimer = p2 ? 1.2 : 1.7;
      }
    } else if (e.state === "windup") {
      if (e.stateTimer <= 0) {
        e.state = "charge";
        e.stateTimer = 0.68;
        Audio.playBleat(0.45);
        addShake(0.35, e.chargeDx, e.chargeDy);
      }
    } else if (e.state === "charge") {
      e.vx = e.chargeDx * (p2 ? 710 : 600);
      e.vy = e.chargeDy * (p2 ? 710 : 600);
      if (Math.random() < 0.5) {
        stampBlood(e.x, e.y, 12, 1, "#7d0c10");
      }
      if (e.stateTimer <= 0) {
        e.state = "stalk";
        e.stateTimer = p2 ? 1.0 : 1.5;
        shockwaves.push({ x: e.x, y: e.y, r: 18, maxR: 155, color: "#ff3138", life: 0.34, maxLife: 0.34 });
        stampScorch(e.x, e.y, 44);
      }
    } else if (e.state === "summon") {
      if (e.stateTimer <= 0) {
        e.state = "stalk";
        e.stateTimer = p2 ? 1.2 : 1.6;
      }
    }
  }

  function updateGems(dt) {
    const p = player;
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.life -= dt;
      g.vx *= Math.pow(0.015, dt);
      g.vy *= Math.pow(0.015, dt);

      const d = dist(p.x, p.y, g.x, g.y);
      if (d < p.pickupRadius) {
        const pull = 580 + (1 - d / p.pickupRadius) * 420;
        g.vx = ((p.x - g.x) / (d || 1)) * pull;
        g.vy = ((p.y - g.y) / (d || 1)) * pull;
      }
      g.x = clamp(g.x + g.vx * dt, WALL_PAD + 10, WORLD_W - WALL_PAD - 10);
      g.y = clamp(g.y + g.vy * dt, WALL_PAD + 10, WORLD_H - WALL_PAD - 10);

      if (d < p.r + 14) {
        if (g.heal) {
          p.hp = Math.min(p.maxHp, p.hp + g.heal);
          spawnFloatText(p.x, p.y - 26, `+${g.heal} 血`, "#82de48", 1.25);
          Audio.playCardPick();
          gems.splice(i, 1);
          continue;
        }
        const evXp = currentEvent && currentEvent.xpMult ? currentEvent.xpMult : 1;
        p.xp += g.xp * p.xpMult * evXp;
        Audio.playPickup();
        gems.splice(i, 1);

        if (p.xp >= p.xpNeed) {
          p.xp -= p.xpNeed;
          p.level += 1;
          p.xpNeed = Math.round(p.xpNeed * 1.26 + 22);
          openUpgradeDraft(`LV.${p.level} 邪能晋升`, "加班魂攒满了，挑一件叠起来！");
          return;
        }
      } else if (g.life <= 0) {
        gems.splice(i, 1);
      }
    }
  }

  function updateParticlesAndGibs(dt) {
    if (particles.length > 240) particles.splice(0, particles.length - 240);
    if (gibs.length > 90) gibs.splice(0, gibs.length - 90);
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    for (let i = gibs.length - 1; i >= 0; i--) {
      const g = gibs[i];
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vz -= 780 * dt;
      g.z += g.vz * dt;
      g.rot += g.vrot * dt;
      if (g.z <= 0) {
        g.z = 0;
        g.vz = -g.vz * 0.36;
        g.vx *= 0.56;
        g.vy *= 0.56;
        g.vrot *= 0.55;
        if (!g.bounced) {
          g.bounced = true;
          stampBlood(g.x, g.y, g.size * 1.3, 1, g.kind === "acid" ? "#5fa630" : "#8f0e14");
        }
      }
      g.life -= dt;
      if (g.life <= 0) {
        // 最终尸块/羊毛留在地面增加邪典现场感（写入 512 分块画布）
        if (g.kind === "meat" || g.kind === "wool" || g.kind === "bone") {
          forDecalArea(g.x, g.y, g.size + 8, (dc, ox, oy) => {
            dc.save();
            dc.translate(g.x - ox, g.y - oy);
            dc.rotate(g.rot);
            if (g.kind === "bone") {
              dc.fillStyle = "rgba(235, 226, 204, 0.72)";
              dc.fillRect(-g.size, -1.8, g.size * 2, 3.6);
              dc.beginPath();
              dc.arc(-g.size, 0, 2.8, 0, Math.PI * 2);
              dc.arc(g.size, 0, 2.8, 0, Math.PI * 2);
              dc.fill();
            } else if (g.kind === "meat") {
              dc.fillStyle = "rgba(92, 10, 14, 0.85)";
              drawOrganicBlob(dc, 0, 0, g.size * 0.9, 5, 1.25, 0.85, 0);
              dc.fillStyle = "rgba(182, 24, 30, 0.7)";
              drawOrganicBlob(dc, -1, -1, g.size * 0.45, 5, 1, 0.8, 0);
            } else {
              dc.fillStyle = "rgba(225, 215, 195, 0.6)";
              drawOrganicBlob(dc, 0, 0, g.size * 0.78, 5, 1.15, 0.9, 0);
            }
            dc.restore();
          });
        }
        gibs.splice(i, 1);
      }
    }

    for (let i = casings.length - 1; i >= 0; i--) {
      const c = casings[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vz -= 640 * dt;
      c.z += c.vz * dt;
      c.rot += c.vrot * dt;
      if (c.z <= 0) {
        c.z = 0;
        c.vz = -c.vz * 0.42;
        c.vx *= 0.62;
        c.vy *= 0.62;
      }
      c.life -= dt;
      if (c.life <= 0) casings.splice(i, 1);
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      sw.r = lerp(sw.maxR, 12, sw.life / sw.maxLife);
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.18, dt);
      ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }

    for (const pr of props) {
      pr.flash = Math.max(0, pr.flash - dt);
    }
  }

  function updateShake(dt) {
    shakeTrauma = Math.max(0, shakeTrauma - dt * 4.2);
    shakeDirX *= Math.pow(0.0002, dt);
    shakeDirY *= Math.pow(0.0002, dt);
  }

  // ====== 渲染战斗场景 ======
  function renderWorld() {
    ctx.fillStyle = "#120e0b";
    ctx.fillRect(0, 0, vw, vh);

    const shakeMag = shakeTrauma * shakeTrauma * 9.5;
    const sx = (Math.random() * 2 - 1) * shakeMag + shakeDirX;
    const sy = (Math.random() * 2 - 1) * shakeMag + shakeDirY;
    const viewW = vw / camZoom;
    const viewH = vh / camZoom;
    const camLeft = Math.floor(viewW / 2 - cam.x + sx);
    const camTop = Math.floor(viewH / 2 - cam.y + sy);
    const viewL = -camLeft - 64;
    const viewR = viewL + viewW + 128;
    const viewT = -camTop - 64;
    const viewB = viewT + viewH + 128;

    ctx.save();
    ctx.scale(camZoom, camZoom);
    ctx.translate(camLeft, camTop);

    // 1) 裁切绘制可视区底图（避免每帧绘制整张 2600×1900 大画布！）
    const gsX = Math.max(0, Math.floor(-camLeft));
    const gsY = Math.max(0, Math.floor(-camTop));
    const gsW = Math.min(WORLD_W - gsX, Math.ceil(viewW + 4));
    const gsH = Math.min(WORLD_H - gsY, Math.ceil(viewH + 4));
    if (gsW > 0 && gsH > 0) {
      ctx.drawImage(groundCanvas, gsX, gsY, gsW, gsH, gsX, gsY, gsW, gsH);
    }

    // 2) 仅绘制视口内已创建过的 512×512 持久血浆/纸屑分块
    const cX0 = Math.max(0, Math.floor(viewL / DECAL_CHUNK));
    const cY0 = Math.max(0, Math.floor(viewT / DECAL_CHUNK));
    const cX1 = Math.min(decalCols - 1, Math.floor(viewR / DECAL_CHUNK));
    const cY1 = Math.min(decalRows - 1, Math.floor(viewB / DECAL_CHUNK));
    for (let cy = cY0; cy <= cY1; cy++) {
      for (let cx = cX0; cx <= cX1; cx++) {
        const ch = decalChunks[cy * decalCols + cx];
        if (ch) ctx.drawImage(ch.canvas, ch.x, ch.y);
      }
    }

    // 酸液腐蚀滩（视口裁切 + 友方火+木毒雾带金边区分，不伤玩家）
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.x + h.r < viewL || h.x - h.r > viewR || h.y + h.r < viewT || h.y - h.r > viewB) continue;
      const a = clamp(h.life / 1.2, 0, 1);
      ctx.globalAlpha = 0.6 * a;
      ctx.fillStyle = h.friendly ? "#3f8c30" : "#5ea832";
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();
      if (h.friendly) {
        ctx.strokeStyle = "#f2be49";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = h.friendly ? "#a7f27e" : "#9ef25a";
      const bub = Math.sin(elapsed * 8 + h.x) * 3;
      ctx.beginPath();
      ctx.arc(h.x - 10, h.y + bub, 5, 0, Math.PI * 2);
      ctx.arc(h.x + 12, h.y - bub, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 冲击波
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      if (sw.x + sw.r < viewL || sw.x - sw.r > viewR || sw.y + sw.r < viewT || sw.y - sw.r > viewB) continue;
      const a = sw.life / sw.maxLife;
      ctx.globalAlpha = a;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 6 * a + 2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 召唤预警红圈（刷怪前 0.52s 闪烁）
    if (pendingSpawns.length > 0) {
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      for (let i = 0; i < pendingSpawns.length; i++) {
        const ps = pendingSpawns[i];
        if (ps.x < viewL || ps.x > viewR || ps.y < viewT || ps.y > viewB) continue;
        const prog = 1 - ps.t / ps.maxT;
        ctx.strokeStyle = `rgba(255, 49, 56, ${0.4 + prog * 0.55})`;
        ctx.beginPath();
        ctx.arc(ps.x, ps.y, 22 - prog * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(201, 24, 32, ${0.15 + prog * 0.25})`;
        ctx.beginPath();
        ctx.arc(ps.x, ps.y, 14 * prog, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.setLineDash([]);
    }

    // 冲锋红线预警
    let drewDashLine = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.state === "windup") {
        if (!drewDashLine) { ctx.setLineDash([20, 12]); drewDashLine = true; }
        const len = e.type === "boss" ? 560 : 340;
        ctx.strokeStyle = `rgba(255, 42, 48, ${0.45 + Math.sin(elapsed * 30) * 0.25})`;
        ctx.lineWidth = e.type === "boss" ? 44 : 18;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.chargeDx * len, e.y + e.chargeDy * len);
        ctx.stroke();
      }
    }
    if (drewDashLine) ctx.setLineDash([]);

    // 抛壳
    ctx.fillStyle = "#f2be49";
    for (let i = 0; i < casings.length; i++) {
      const c = casings[i];
      if (c.x < viewL || c.x > viewR || c.y < viewT || c.y > viewB) continue;
      ctx.save();
      ctx.translate(c.x, c.y - c.z);
      ctx.rotate(c.rot);
      ctx.fillRect(-3, -1.5, 6, 3);
      ctx.restore();
    }

    // 魂齿经验 / 回血止痛药
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      if (g.x < viewL || g.x > viewR || g.y < viewT || g.y > viewB) continue;
      const gy = g.y + Math.sin(elapsed * 7 + g.x) * 2.5;
      if (g.heal) {
        ctx.fillStyle = "#f2ead8";
        ctx.strokeStyle = "#162410";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(g.x, gy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e62a2e";
        ctx.fillRect(g.x - 5, gy - 2, 10, 4);
        ctx.fillRect(g.x - 2, gy - 5, 4, 10);
      } else {
        ctx.fillStyle = g.golden ? "#ffd25a" : "#ffdf85";
        ctx.strokeStyle = "#5c2f0c";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(g.x, gy - 7);
        ctx.lineTo(g.x + 6, gy);
        ctx.lineTo(g.x, gy + 7);
        ctx.lineTo(g.x - 6, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 可破坏办公杂物（视口裁切）
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (pr.x + 42 < viewL || pr.x - 42 > viewR || pr.y + 42 < viewT || pr.y - 42 > viewB) continue;
      drawProp(pr);
    }

    // 续命黑咖啡补给信标
    for (let i = 0; i < supplies.length; i++) {
      const sp = supplies[i];
      if (sp.x + 36 < viewL || sp.x - 36 > viewR || sp.y + 36 < viewT || sp.y - 36 > viewB) continue;
      const pulse = 1 + Math.sin(elapsed * 7 + sp.x) * 0.12;
      const blink = sp.life < 3.5 && Math.floor(elapsed * 10) % 2 === 0;
      if (blink) continue;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.strokeStyle = "rgba(242, 190, 73, 0.72)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(242, 190, 73, 0.14)";
      ctx.fill();
      ctx.fillStyle = "#f2ead8";
      ctx.strokeStyle = "#18100c";
      ctx.lineWidth = 2.2;
      ctx.fillRect(-9, -8, 18, 18);
      ctx.strokeRect(-9, -8, 18, 18);
      ctx.strokeStyle = "#f2ead8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(10, 1, 5, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = "#5c3317";
      ctx.fillRect(-7, -6, 14, 5);
      ctx.fillStyle = "#e62a2e";
      ctx.fillRect(-2, 1, 4, 7);
      ctx.fillRect(-4, 3, 8, 3);
      ctx.restore();
    }

    // 黑市黄金秘匣渲染（Boss 掉落）
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.x + 36 < viewL || ch.x - 36 > viewR || ch.y + 36 < viewT || ch.y - 36 > viewB) continue;
      const pulse = 1 + Math.sin(ch.bob) * 0.14;
      ctx.save();
      ctx.translate(ch.x, ch.y + Math.sin(ch.bob * 0.8) * 3);
      ctx.strokeStyle = "rgba(255, 210, 90, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 210, 90, 0.2)";
      ctx.fill();
      ctx.fillStyle = "#591014";
      ctx.strokeStyle = "#ffd25a";
      ctx.lineWidth = 2.6;
      ctx.fillRect(-15, -11, 30, 22);
      ctx.strokeRect(-15, -11, 30, 22);
      ctx.fillStyle = "#ffd25a";
      ctx.fillRect(-15, -2, 30, 4);
      ctx.fillRect(-4, -5, 8, 10);
      ctx.restore();
    }

    // 固定水泥柱/花坛掩体（视口裁切）
    for (let i = 0; i < PILLARS.length; i++) {
      const pil = PILLARS[i];
      if (pil.x + pil.w < viewL || pil.x > viewR || pil.y + pil.h < viewT || pil.y > viewB) continue;
      drawPillar(pil);
    }

    // 飞散尸块（视口裁切）
    for (let i = 0; i < gibs.length; i++) {
      const g = gibs[i];
      if (g.x < viewL || g.x > viewR || g.y < viewT || g.y > viewB) continue;
      ctx.save();
      ctx.translate(g.x, g.y - g.z);
      ctx.rotate(g.rot);
      if (g.kind === "meat") {
        ctx.fillStyle = "#7a0c12";
        ctx.beginPath();
        ctx.moveTo(-g.size, -g.size * 0.35);
        ctx.lineTo(-g.size * 0.2, -g.size * 0.9);
        ctx.lineTo(g.size * 0.95, -g.size * 0.45);
        ctx.lineTo(g.size * 0.65, g.size * 0.75);
        ctx.lineTo(-g.size * 0.5, g.size * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#d9222a";
        ctx.beginPath();
        ctx.arc(-g.size * 0.1, -g.size * 0.1, g.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(242, 224, 210, 0.55)";
        ctx.fillRect(1, -2, 3, 2);
      } else if (g.kind === "wool") {
        ctx.fillStyle = "#e8dec7";
        ctx.beginPath();
        ctx.arc(-2, -1, g.size * 0.65, 0, Math.PI * 2);
        ctx.arc(3, 1, g.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(180, 22, 28, 0.4)";
        ctx.beginPath();
        ctx.arc(1, 0, g.size * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (g.kind === "bone") {
        ctx.fillStyle = "#efe6d2";
        ctx.fillRect(-g.size, -2, g.size * 2, 4);
        ctx.beginPath();
        ctx.arc(-g.size, -1.2, 2.8, 0, Math.PI * 2);
        ctx.arc(-g.size, 1.4, 2.6, 0, Math.PI * 2);
        ctx.arc(g.size, -1.2, 2.8, 0, Math.PI * 2);
        ctx.arc(g.size, 1.4, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (g.kind === "eye") {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(0, 0, g.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ff2b33";
        ctx.beginPath();
        ctx.arc(1, 0, g.size * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (g.kind === "acid") {
        ctx.fillStyle = "#4d9120";
        ctx.beginPath();
        ctx.arc(0, 0, g.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#9ef25a";
        ctx.beginPath();
        ctx.arc(-1, -1, g.size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#7a1218";
        ctx.fillRect(-g.size, -g.size * 0.6, g.size * 2, g.size * 1.2);
      }
      ctx.restore();
    }

    // 变异羊群（视口裁切）
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.x + e.r + 36 < viewL || e.x - e.r - 36 > viewR || e.y + e.r + 36 < viewT || e.y - e.r - 36 > viewB) continue;
      drawEnemy(e);
    }

    // 触控锁敌红框提示
    if (touchMode && lockedTarget && gameState === "playing") {
      const t = lockedTarget;
      const pulse = 1 + Math.sin(elapsed * 16) * 0.08;
      ctx.strokeStyle = "rgba(255, 49, 56, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, (t.r + 10) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 玩家与多枪管双持
    drawPlayer();

    // 五行炫酷独立武器特效（飞剑 / 毒藤 / 雷链 / 天火 / 石碑）
    drawElementWeapons(viewL, viewR, viewT, viewB);

    // 近战顺劈血弧
    if (meleeArc) {
      const a = meleeArc.life / meleeArc.maxLife;
      ctx.save();
      ctx.translate(meleeArc.x, meleeArc.y);
      ctx.rotate(meleeArc.ang);
      ctx.globalAlpha = a;
      ctx.strokeStyle = "#f2ead8";
      ctx.lineWidth = 18 * a;
      ctx.beginPath();
      ctx.arc(0, 0, meleeArc.r, -1.18, 1.18);
      ctx.stroke();
      ctx.strokeStyle = "#ff3138";
      ctx.lineWidth = 8 * a;
      ctx.beginPath();
      ctx.arc(0, 0, meleeArc.r - 12, -1.1, 1.1);
      ctx.stroke();
      ctx.restore();
    }

    // 玩家子弹（无循环 save/restore + 视口裁切）
    ctx.lineCap = "round";
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      if (b.x < viewL || b.x > viewR || b.y < viewT || b.y > viewB) continue;
      ctx.strokeStyle = b.isCrit
        ? "#ffd25a"
        : b.pierce > 0
        ? "#78ecff"
        : b.isBoom
        ? "#ff4a36"
        : b.bounces > 0
        ? "#ffbe4f"
        : "#ffea9c";
      ctx.lineWidth = b.pierce > 0 ? b.r * 1.1 : b.r * 1.38;
      ctx.beginPath();
      ctx.moveTo(b.prevX, b.prevY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = b.isCrit ? "#fffbe0" : "#fff";
      if (b.pierce > 0) {
        const ang = Math.atan2(b.vy, b.vx);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(b.x + ca * b.r * 1.4, b.y + sa * b.r * 1.4);
        ctx.lineTo(b.x - ca * b.r + sa * b.r * 0.55, b.y - sa * b.r - ca * b.r * 0.55);
        ctx.lineTo(b.x - ca * b.r - sa * b.r * 0.55, b.y - sa * b.r + ca * b.r * 0.55);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 敌方弹幕（视口裁切 + 轻量光晕）
    for (let i = 0; i < enemyBullets.length; i++) {
      const eb = enemyBullets[i];
      if (eb.x < viewL || eb.x > viewR || eb.y < viewT || eb.y > viewB) continue;
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (!eb.puddle) {
        ctx.save();
        ctx.translate(eb.x, eb.y);
        ctx.rotate(Math.atan2(eb.vy, eb.vx));
        ctx.beginPath();
        ctx.moveTo(eb.r * 1.45, 0);
        ctx.lineTo(-eb.r * 0.85, -eb.r * 0.65);
        ctx.lineTo(-eb.r * 0.35, 0);
        ctx.lineTo(-eb.r * 0.85, eb.r * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e8ffbd";
        ctx.beginPath();
        ctx.arc(eb.x - 2, eb.y - 2, eb.r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 广场漂浮灰烬/浮尘（视口裁切）
    for (let i = 0; i < ambientMotes.length; i++) {
      const m = ambientMotes[i];
      if (m.x < viewL || m.x > viewR || m.y < viewT || m.y > viewB) continue;
      ctx.fillStyle = m.ember ? "rgba(255, 130, 56, 0.38)" : "rgba(242, 234, 216, 0.2)";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 粒子（视口裁切，无逐粒子 save/restore）
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      if (pt.x < viewL || pt.x > viewR || pt.y < viewT || pt.y > viewB) continue;
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 路灯暖光光池 + 枪口瞬闪照亮（预渲染精灵贴图，零梯度分配！）
    for (let i = 0; i < LAMP_POSTS.length; i++) {
      const lp = LAMP_POSTS[i];
      if (lp.x + 240 < viewL || lp.x - 240 > viewR || lp.y + 240 < viewT || lp.y - 240 > viewB) continue;
      ctx.globalAlpha = 0.9 + Math.sin(elapsed * 9 + lp.x) * 0.05;
      ctx.drawImage(lampGlowSprite, lp.x - 240, lp.y - 240, 480, 480);
    }
    ctx.globalAlpha = 1;
    if (muzzleFlash > 0) {
      ctx.drawImage(muzzleGlowSprite, muzzleX - 150, muzzleY - 150, 300, 300);
    }

    // 漂浮伤害数字（视口裁切 + font 字符串复用）
    ctx.textAlign = "center";
    ctx.strokeStyle = "#0b0706";
    ctx.lineWidth = 4;
    let lastFontSize = -1;
    for (let i = 0; i < floatTexts.length; i++) {
      const ft = floatTexts[i];
      if (ft.x < viewL || ft.x > viewR || ft.y < viewT || ft.y > viewB) continue;
      const fs = Math.round(18 * ft.scale);
      if (fs !== lastFontSize) {
        ctx.font = `900 ${fs}px Impact, 'Microsoft YaHei', sans-serif`;
        lastFontSize = fs;
      }
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 三章节视觉主题氛围叠色（纯 fillRect，零渐变开销、丝滑 60fps！）
    if (endlessMode && wave >= 4) {
      ctx.fillStyle = `rgba(92, 10, 22, ${0.1 + Math.sin(elapsed * 1.4) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 21) {
      // 三章·祭坛：黑曜紫红邪典压迫氛围
      ctx.fillStyle = `rgba(42, 8, 52, ${0.18 + Math.sin(elapsed * 1.8) * 0.04})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 11) {
      // 二章·血楼：暗绯血雾染顶
      ctx.fillStyle = `rgba(110, 12, 16, ${0.13 + Math.sin(elapsed * 1.5) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function drawPillar(pil) {
    // 接地阴影
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.fillRect(pil.x + 8, pil.y + 10, pil.w, pil.h);

    ctx.fillStyle = pil.kind === "planter" ? "#453b31" : "#3a3530";
    ctx.fillRect(pil.x, pil.y, pil.w, pil.h);
    ctx.strokeStyle = "#16110e";
    ctx.lineWidth = 3;
    ctx.strokeRect(pil.x, pil.y, pil.w, pil.h);

    if (pil.kind === "planter") {
      ctx.fillStyle = "#344f28";
      ctx.fillRect(pil.x + 10, pil.y + 10, pil.w - 20, pil.h - 20);
      ctx.fillStyle = "#487032";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(pil.x + 24 + i * 21, pil.y + pil.h / 2 + (i % 2 ? -7 : 6), 13, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 黄色警示水泥防撞墩
      ctx.fillStyle = "#9c7a2d";
      ctx.fillRect(pil.x + 6, pil.y + 6, pil.w - 12, 10);
      ctx.fillRect(pil.x + 6, pil.y + pil.h - 16, pil.w - 12, 10);
    }
  }

  function drawProp(pr) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.rot);
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.fillRect(-pr.r + 4, -pr.r + 5, pr.r * 2, pr.r * 2);

    if (pr.flash > 0) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(-pr.r, -pr.r, pr.r * 2, pr.r * 2);
      ctx.restore();
      return;
    }

    if (pr.kind === "box") {
      ctx.fillStyle = "#b08956";
      ctx.strokeStyle = "#2b1d12";
      ctx.lineWidth = 2.5;
      ctx.fillRect(-pr.r, -pr.r, pr.r * 2, pr.r * 2);
      ctx.strokeRect(-pr.r, -pr.r, pr.r * 2, pr.r * 2);
      ctx.fillStyle = "#efe6d2";
      ctx.fillRect(-7, -4, 14, 8);
    } else if (pr.kind === "crate") {
      ctx.fillStyle = "#7d5832";
      ctx.strokeStyle = "#20140a";
      ctx.lineWidth = 3;
      ctx.fillRect(-pr.r, -pr.r, pr.r * 2, pr.r * 2);
      ctx.strokeRect(-pr.r, -pr.r, pr.r * 2, pr.r * 2);
      ctx.beginPath();
      ctx.moveTo(-pr.r, -pr.r);
      ctx.lineTo(pr.r, pr.r);
      ctx.stroke();
    } else if (pr.kind === "cooler") {
      ctx.fillStyle = "#d9d4c7";
      ctx.strokeStyle = "#1c1814";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5fc2e8";
      ctx.beginPath();
      ctx.arc(0, 0, pr.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === "plant") {
      ctx.fillStyle = "#8a4b32";
      ctx.beginPath();
      ctx.arc(0, 0, pr.r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4d8a35";
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 8, Math.sin(a) * 8, 9, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "#4f4a45";
      ctx.strokeStyle = "#171412";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr.r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 三章节视觉主题氛围叠色（纯 fillRect，零渐变开销、丝滑 60fps！）
    if (endlessMode && wave >= 4) {
      ctx.fillStyle = `rgba(92, 10, 22, ${0.1 + Math.sin(elapsed * 1.4) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 21) {
      // 三章·祭坛：黑曜紫红邪典压迫氛围
      ctx.fillStyle = `rgba(42, 8, 52, ${0.18 + Math.sin(elapsed * 1.8) * 0.04})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 11) {
      // 二章·血楼：暗绯血雾染顶
      ctx.fillStyle = `rgba(110, 12, 16, ${0.13 + Math.sin(elapsed * 1.5) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function drawPlayer() {
    const p = player;
    const role = p.role || ROLES.clerk;
    const blink = p.invuln > 0 && Math.floor(elapsed * 22) % 2 === 0;
    const speed = Math.hypot(p.vx, p.vy);
    const stride = speed > 28 ? Math.sin(p.stepPhase) : 0;

    // 淡红色激光瞄准线
    ctx.save();
    ctx.strokeStyle = p.frenzyTimer > 0 ? "rgba(242, 190, 73, 0.42)" : "rgba(255, 58, 64, 0.28)";
    ctx.lineWidth = p.frenzyTimer > 0 ? 2.6 : 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.aimAngle) * 240, p.y + Math.sin(p.aimAngle) * 240);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);

    // 续命咖啡狂热光环
    if (p.frenzyTimer > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(242, 190, 73, ${0.55 + Math.sin(elapsed * 18) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.rotate(elapsed * 3.2);
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 接地阴影
    ctx.fillStyle = "rgba(0,0,0,0.44)";
    ctx.beginPath();
    ctx.ellipse(0, 12, p.r * 1.12, p.r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();

    if (blink) ctx.globalAlpha = 0.56;

    const bob = Math.abs(stride) * 1.8;
    ctx.rotate(p.aimAngle);
    ctx.translate(0, -bob * 0.25);

    // 交替迈步的皮鞋/裤腿
    ctx.fillStyle = "#191512";
    ctx.strokeStyle = "#0a0706";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(stride * 7, -7, 6.5, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(-stride * 7, 7, 6.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 宽肩衬衫/制服躯干
    ctx.fillStyle = p.flash > 0 ? "#ff3138" : role.shirt;
    ctx.strokeStyle = "#120e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.quadraticCurveTo(4, -20, 11, -11);
    ctx.lineTo(13, 0);
    ctx.lineTo(11, 11);
    ctx.quadraticCurveTo(4, 20, -10, 16);
    ctx.quadraticCurveTo(-15, 0, -10, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 制服衣领细节与肩章 / 格子纹
    if (role.cap && p.flash <= 0) {
      // 保洁/安保金肩章
      ctx.fillStyle = "#d6a43e";
      ctx.fillRect(-5, -17, 7, 4);
      ctx.fillRect(-5, 13, 7, 4);
    } else if (role.headphones && p.flash <= 0) {
      // 码农格子纹
      ctx.strokeStyle = "rgba(18, 28, 20, 0.35)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-8, -14); ctx.lineTo(-8, 14);
      ctx.moveTo(0, -16); ctx.lineTo(0, 16);
      ctx.moveTo(-12, -5); ctx.lineTo(10, -5);
      ctx.moveTo(-12, 5); ctx.lineTo(10, 5);
      ctx.stroke();
    } else if (p.flash <= 0) {
      // 衬衫折痕与血点
      ctx.strokeStyle = "rgba(80, 62, 48, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, -12); ctx.lineTo(4, -10);
      ctx.moveTo(-4, 12); ctx.lineTo(4, 10);
      ctx.stroke();
      ctx.fillStyle = "rgba(179, 19, 27, 0.45)";
      ctx.beginPath();
      ctx.arc(6, -8, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 飘动的血色/金色领带
    const tieWave = Math.sin(p.stepPhase * 1.1) * 2;
    ctx.fillStyle = role.tie;
    ctx.strokeStyle = "#140808";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, -3.5);
    ctx.lineTo(15, tieWave);
    ctx.lineTo(2, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 行政专员胸前工牌
    if (role.badge) {
      ctx.fillStyle = "#f2ead8";
      ctx.strokeStyle = "#1a1410";
      ctx.lineWidth = 1;
      ctx.fillRect(3, 6, 5.5, 4);
      ctx.strokeRect(3, 6, 5.5, 4);
      ctx.fillStyle = "#c91820";
      ctx.fillRect(4, 7, 3, 2);
    }

    // 伸出的双手臂与袖口
    ctx.fillStyle = p.flash > 0 ? "#ff3138" : role.shirt;
    ctx.strokeStyle = "#120e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    drawRoundRect(ctx, 4, -14, 12, 6, 3);
    drawRoundRect(ctx, 4, 8, 12, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e6be9c";
    ctx.beginPath();
    ctx.arc(16, -11, 3.4, 0, Math.PI * 2);
    ctx.arc(16, 11, 3.4, 0, Math.PI * 2);
    ctx.fill();

    // 所有已叠加枪管（主枪 + 双持邪能副枪，细节分段绘制）
    const gunCount = p.guns;
    const spreadArc = Math.min(Math.PI * 0.9, (gunCount - 1) * 0.34);
    for (let g = 0; g < gunCount; g++) {
      const sideOffset = gunCount === 1 ? 0 : (g / (gunCount - 1) - 0.5) * 2;
      const localAng = sideOffset * (spreadArc * 0.65 + (gunCount > 1 ? 0.55 : 0));
      const mountDist = gunCount === 1 ? 14 : 20 + Math.abs(sideOffset) * 3;
      const isSidearm = gunCount > 1 && g !== Math.floor(gunCount / 2);

      // 副枪邪能连接丝线
      if (isSidearm) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 49, 56, 0.38)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(localAng) * (mountDist - 2), Math.sin(localAng) * (mountDist - 2));
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.rotate(localAng);
      ctx.translate(mountDist - p.recoilKick, 0);
      ctx.rotate(-localAng);
      const isShotgun = p.pellets >= 3;
      const barrelLen = isShotgun ? 24 : 20;
      const barrelW = isShotgun ? 10 : 8;
      // 握把
      ctx.fillStyle = "#593822";
      ctx.fillRect(-2, -barrelW * 0.45, 7, barrelW * 0.9);
      // 枪身金属套筒
      ctx.fillStyle = isSidearm ? "#4a2a2c" : "#3a3634";
      ctx.strokeStyle = "#0e0a08";
      ctx.lineWidth = 2;
      ctx.fillRect(0, -barrelW / 2, barrelLen, barrelW);
      ctx.strokeRect(0, -barrelW / 2, barrelLen, barrelW);
      // 枪管高光与准星黄点
      ctx.fillStyle = "#7a746c";
      ctx.fillRect(4, -barrelW * 0.25, barrelLen - 8, 2);
      ctx.fillStyle = isSidearm ? "#ff4a4f" : "#f2be49";
      ctx.fillRect(barrelLen - 5, -barrelW * 0.35, 3.5, barrelW * 0.7);
      if (muzzleFlash > 0) {
        ctx.fillStyle = "#fff8d6";
        ctx.beginPath();
        ctx.moveTo(barrelLen + 2, -6);
        ctx.lineTo(barrelLen + rand(14, 22), 0);
        ctx.lineTo(barrelLen + 2, 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 头部肤色微露 + 头发/帽子/耳机
    ctx.fillStyle = "#e6be9c";
    ctx.strokeStyle = "#140f0c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 坚毅双眼（财务主管金丝眼镜）
    ctx.fillStyle = "#18100c";
    ctx.fillRect(5, -4.5, 2.5, 2.4);
    ctx.fillRect(5, 2.1, 2.5, 2.4);
    if (role.glasses) {
      ctx.strokeStyle = "#f2be49";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(4, -5.8, 4.5, 4.8);
      ctx.strokeRect(4, 1, 4.5, 4.8);
    }

    if (role.cap) {
      // 安保大叔鸭舌帽
      ctx.fillStyle = "#1d2f4a";
      ctx.strokeStyle = "#0d1624";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-1, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 帽檐朝前
      ctx.beginPath();
      ctx.ellipse(7, 0, 7, 8.5, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f2be49";
      ctx.beginPath();
      ctx.arc(3, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (role.helmet) {
      // 外卖骑手亮黄头盔
      ctx.fillStyle = "#f2c12e";
      ctx.strokeStyle = "#1d1710";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-1, 0, 11.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#222";
      ctx.fillRect(4, -7.5, 5, 15);
      ctx.fillStyle = "#fff";
      ctx.fillRect(-7, -3, 7, 6);
    } else {
      // 凌乱加班黑发 + 呆毛
      ctx.fillStyle = role.hair;
      ctx.beginPath();
      ctx.arc(-2.5, 0, 9.8, Math.PI * 0.45, Math.PI * 1.55);
      ctx.quadraticCurveTo(5, -6, 3, -9);
      ctx.quadraticCurveTo(2, 0, 3, 9);
      ctx.quadraticCurveTo(5, 6, -2.5, 9.8);
      ctx.closePath();
      ctx.fill();
      if (role.apron) {
        // 茶水间大妈发卷
        ctx.fillStyle = "#f5a6c2";
        ctx.beginPath();
        ctx.arc(-6, -5, 3, 0, Math.PI * 2);
        ctx.arc(-8, 1, 3, 0, Math.PI * 2);
        ctx.arc(-5, 6, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (role.horns) {
        // 狂信实习生小羊角头箍
        ctx.strokeStyle = "#efe6d2";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, -7); ctx.quadraticCurveTo(-8, -16, -13, -10);
        ctx.moveTo(0, 7); ctx.quadraticCurveTo(-8, 16, -13, 10);
        ctx.stroke();
      } else {
        // 呆毛翘起
        ctx.strokeStyle = role.hair;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.quadraticCurveTo(-11, -7, -13, -2);
        ctx.stroke();
      }

      if (role.headphones) {
        // 码农头戴耳机
        ctx.strokeStyle = "#222";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(-2, 0, 10.8, Math.PI * 0.52, Math.PI * 1.48);
        ctx.stroke();
        ctx.fillStyle = "#f2be49";
        ctx.strokeStyle = "#16110e";
        ctx.lineWidth = 1.5;
        ctx.fillRect(-5, -13, 6, 5);
        ctx.strokeRect(-5, -13, 6, 5);
        ctx.fillRect(-5, 8, 6, 5);
        ctx.strokeRect(-5, 8, 6, 5);
      }
    }

    // 残血时头上缠带血绷带！
    if (p.hp <= 2) {
      ctx.fillStyle = "#f2ead8";
      ctx.fillRect(-6, -9, 10, 3.5);
      ctx.fillStyle = "#c91820";
      ctx.fillRect(-3, -9, 4, 3.5);
    }

    ctx.restore();

    // 三章节视觉主题氛围叠色（纯 fillRect，零渐变开销、丝滑 60fps！）
    if (endlessMode && wave >= 4) {
      ctx.fillStyle = `rgba(92, 10, 22, ${0.1 + Math.sin(elapsed * 1.4) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 21) {
      // 三章·祭坛：黑曜紫红邪典压迫氛围
      ctx.fillStyle = `rgba(42, 8, 52, ${0.18 + Math.sin(elapsed * 1.8) * 0.04})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 11) {
      // 二章·血楼：暗绯血雾染顶
      ctx.fillStyle = `rgba(110, 12, 16, ${0.13 + Math.sin(elapsed * 1.5) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function drawEnemy(e) {
    const hop = e.type === "boss" ? Math.abs(Math.sin(e.hopPhase * 0.45)) * 7 : Math.abs(Math.sin(e.hopPhase)) * 4.5;
    const stride = Math.sin(e.hopPhase);
    const sx = 1 + e.squash * 0.45;
    const sy = 1 - e.squash * 0.32;
    const flash = e.flash > 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    // 地面影子
    ctx.fillStyle = "rgba(0,0,0,0.44)";
    ctx.beginPath();
    ctx.ellipse(0, e.r * 0.58, e.r * 1.1, e.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 祭司狂暴光环 / 五行异常状态环（毒绿 / 灼烧橙 / 冰冻青）
    if (e.chillTimer > 0) {
      ctx.strokeStyle = "rgba(78, 197, 255, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (e.poisonTimer > 0 && Math.random() < 0.22 && particles.length < 240) {
      particles.push({ x: e.x + rand(-e.r, e.r), y: e.y + rand(-e.r, e.r), vx: 0, vy: -35, r: 3, color: "#77d94a", life: 0.28, maxLife: 0.28 });
    }
    if (e.burnTimer > 0 && Math.random() < 0.26 && particles.length < 240) {
      particles.push({ x: e.x + rand(-e.r, e.r), y: e.y + rand(-e.r, e.r), vx: rand(-15, 15), vy: -55, r: 3.5, color: "#ff722e", life: 0.24, maxLife: 0.24 });
    }
    if (e.hasteTimer > 0) {
      ctx.strokeStyle = "rgba(242, 190, 73, 0.78)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (e.type === "acolyte") {
      ctx.save();
      ctx.strokeStyle = "rgba(242, 190, 73, 0.35)";
      ctx.lineWidth = 1.6;
      ctx.rotate(elapsed * 1.2);
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 蓄力鼻息蒸汽（角撞公羊 & Boss）
    if (e.state === "windup" && Math.random() < 0.45) {
      const a = Math.atan2(e.chargeDy, e.chargeDx);
      particles.push({
        x: e.x + Math.cos(a) * e.r,
        y: e.y + Math.sin(a) * e.r,
        vx: -Math.cos(a) * rand(25, 65) + rand(-35, 35),
        vy: -Math.sin(a) * rand(25, 65) + rand(-35, 35),
        r: rand(4, 8),
        color: "rgba(242, 234, 216, 0.65)",
        life: 0.25,
        maxLife: 0.25,
      });
    }

    ctx.translate(0, -hop);
    ctx.scale(sx, sy);

    if (e.type === "biter") {
      ctx.rotate(e.facing);
      // 4只乱蹬的小黑蹄
      ctx.fillStyle = "#1a1411";
      ctx.beginPath();
      ctx.ellipse(-7 + stride * 4, -12, 4, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(-7 - stride * 4, 12, 4, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(5 - stride * 4, -11, 3.8, 2.4, 0, 0, Math.PI * 2);
      ctx.ellipse(5 + stride * 4, 11, 3.8, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 脏毛多层绒球
      ctx.fillStyle = flash ? "#fff" : "#d8ccb2";
      ctx.strokeStyle = "#18120e";
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 8.5 - 2, Math.sin(a) * 8, 8.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = flash ? "#fff" : "#efe6d2";
      ctx.beginPath();
      ctx.arc(-2, 0, e.r * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 背上溅血脏印
      if (!flash) {
        ctx.fillStyle = "rgba(150, 20, 24, 0.48)";
        ctx.beginPath();
        ctx.arc(-6, 4, 4, 0, Math.PI * 2);
        ctx.arc(2, -6, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 垂耳 + 小羊角 + 獠牙血嘴头
      ctx.fillStyle = flash ? "#fff" : "#241916";
      ctx.beginPath();
      ctx.ellipse(5, -11.5, 5.5, 2.6, -0.55, 0, Math.PI * 2);
      ctx.ellipse(5, 11.5, 5.5, 2.6, 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = flash ? "#fff" : "#bfb08c";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(6, -5); ctx.lineTo(1, -10);
      ctx.moveTo(6, 5); ctx.lineTo(1, 10);
      ctx.stroke();
      ctx.fillStyle = flash ? "#fff" : "#241916";
      ctx.beginPath();
      ctx.ellipse(11, 0, 9, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 血嘴与小白獠牙
      ctx.fillStyle = "#b3131b";
      ctx.beginPath();
      ctx.ellipse(16.5, 0, 4.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(15.5, -3.2, 2.2, 1.8);
      ctx.fillRect(15.5, 1.4, 2.2, 1.8);
      // 发光红横瞳
      ctx.fillStyle = "#ff2b33";
      ctx.fillRect(10.5, -5.2, 3.6, 2.6);
      ctx.fillRect(10.5, 2.6, 3.6, 2.6);
    } else if (e.type === "ram") {
      ctx.rotate(e.facing);
      // 粗壮黑蹄
      ctx.fillStyle = "#16110e";
      ctx.beginPath();
      ctx.ellipse(-10 + stride * 5, -18, 6, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(-10 - stride * 5, 18, 6, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(8 - stride * 5, -17, 5.5, 3.8, 0, 0, Math.PI * 2);
      ctx.ellipse(8 + stride * 5, 17, 5.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 深灰厚毛肌肉身躯
      ctx.fillStyle = flash ? "#fff" : "#443d37";
      ctx.strokeStyle = "#120e0b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-2, 0, e.r * 1.06, e.r * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 背脊深色毛鬃
      if (!flash) {
        ctx.fillStyle = "#2b2520";
        ctx.beginPath();
        ctx.ellipse(-6, 0, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        // 肩毛高光块
        ctx.fillStyle = "#5c534b";
        ctx.beginPath();
        ctx.ellipse(6, -10, 8, 5, -0.3, 0, Math.PI * 2);
        ctx.ellipse(6, 10, 8, 5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 粗大带螺纹螺旋弯角
      ctx.lineCap = "round";
      [-1, 1].forEach((side) => {
        ctx.strokeStyle = flash ? "#fff" : "#18120c";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(8, side * 11);
        ctx.quadraticCurveTo(26, side * 30, 4, side * 29);
        ctx.stroke();
        ctx.strokeStyle = flash ? "#fff" : "#d4be92";
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(8, side * 11);
        ctx.quadraticCurveTo(26, side * 30, 4, side * 29);
        ctx.stroke();
        if (!flash) {
          // 羊角骨节纹
          ctx.strokeStyle = "rgba(50, 38, 22, 0.55)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(12, side * 16); ctx.lineTo(17, side * 13);
          ctx.moveTo(15, side * 22); ctx.lineTo(19, side * 21);
          ctx.moveTo(11, side * 26); ctx.lineTo(13, side * 29);
          ctx.stroke();
        }
      });

      // 公羊额头、铜鼻环与怒眼
      ctx.fillStyle = flash ? "#fff" : "#221c18";
      ctx.beginPath();
      ctx.ellipse(14, 0, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f2be49";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(24, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = e.state === "windup" || e.state === "charge" ? "#ffeb59" : "#ff2b33";
      ctx.fillRect(14, -7.5, 4.8, 3.6);
      ctx.fillRect(14, 3.9, 4.8, 3.6);
    } else if (e.type === "spitter") {
      ctx.rotate(e.facing);
      // 干瘪爪蹄
      ctx.fillStyle = "#263318";
      ctx.beginPath();
      ctx.ellipse(-6 + stride * 3, -15, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(-6 - stride * 3, 15, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 病态橄榄绿臃肿毛囊
      ctx.fillStyle = flash ? "#fff" : "#7c945c";
      ctx.strokeStyle = "#141f0e";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(-2, 0, e.r * 1.02, e.r * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 发光脓包
      if (!flash) {
        const bp = Math.sin(elapsed * 9 + e.x) * 1.2;
        ctx.fillStyle = "#a3f257";
        ctx.strokeStyle = "#233814";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-8, -7, 4.5 + bp * 0.4, 0, Math.PI * 2);
        ctx.arc(-5, 8, 5 - bp * 0.4, 0, Math.PI * 2);
        ctx.arc(1, -11, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 耷拉变异耳
      ctx.fillStyle = flash ? "#fff" : "#445730";
      ctx.beginPath();
      ctx.ellipse(3, -16, 6.5, 3, -0.9, 0, Math.PI * 2);
      ctx.ellipse(3, 16, 6.5, 3, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // 半透明鼓胀剧毒喉囊 + 滴绿涎大嘴
      const sacR = 9 + Math.sin(elapsed * 12) * 1.7;
      ctx.fillStyle = flash ? "#fff" : "rgba(130, 222, 72, 0.92)";
      ctx.strokeStyle = "#1c330c";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(12, 0, sacR, sacR * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!flash) {
        ctx.fillStyle = "#e8ffbd";
        ctx.beginPath();
        ctx.arc(14, -3, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1a280f";
        ctx.fillRect(6, -6.5, 3.5, 3);
        ctx.fillRect(6, 3.5, 3.5, 3);
      }
    } else if (e.type === "bomber") {
      const pulse = 1 + Math.sin(elapsed * 20) * 0.11;
      ctx.scale(pulse, pulse);

      // 烤焦粉红膨胀球体
      ctx.fillStyle = flash ? "#fff" : "#d9766a";
      ctx.strokeStyle = "#2b0a08";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!flash) {
        // 内部熔岩裂纹
        ctx.strokeStyle = Math.sin(elapsed * 24) > 0 ? "#ffdf59" : "#ff2b33";
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-12, -8); ctx.lineTo(-2, -1); ctx.lineTo(10, -10);
        ctx.moveTo(-2, -1); ctx.lineTo(3, 12);
        ctx.moveTo(-10, 9); ctx.lineTo(-2, -1);
        ctx.stroke();

        // 办公“易燃”黄黑警示斜带
        ctx.save();
        ctx.rotate(-0.45);
        ctx.fillStyle = "#f2be49";
        ctx.fillRect(-e.r * 0.92, -4.5, e.r * 1.84, 9);
        ctx.fillStyle = "#1a120d";
        for (let k = -14; k <= 14; k += 8) {
          ctx.fillRect(k, -4.5, 4, 9);
        }
        ctx.restore();

        // 惊恐斗鸡眼
        ctx.rotate(e.facing);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(10, -6, 4.5, 0, Math.PI * 2);
        ctx.arc(10, 6, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1a0606";
        ctx.beginPath();
        ctx.arc(11.5, -5.5, 2, 0, Math.PI * 2);
        ctx.arc(11.5, 5.5, 2, 0, Math.PI * 2);
        ctx.fill();

        // 尾巴滋滋火花引线
        ctx.strokeStyle = "#2b1c12";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-e.r, 0);
        ctx.quadraticCurveTo(-e.r - 8, -8, -e.r - 12, 4);
        ctx.stroke();
        ctx.fillStyle = Math.random() > 0.5 ? "#fff8d6" : "#ff8a2a";
        ctx.beginPath();
        ctx.arc(-e.r - 12, 4, rand(3, 6), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.type === "acolyte") {
      ctx.rotate(e.facing);
      // 飘荡破烂绯红长袍下摆
      const flutter = Math.sin(elapsed * 9 + e.x) * 3;
      ctx.fillStyle = flash ? "#fff" : "#6b1118";
      ctx.strokeStyle = "#160606";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-e.r - 6, -12 + flutter);
      ctx.quadraticCurveTo(0, -e.r - 4, e.r * 0.72, -10);
      ctx.lineTo(e.r * 0.72, 10);
      ctx.quadraticCurveTo(0, e.r + 4, -e.r - 6, 12 - flutter);
      ctx.lineTo(-e.r + 1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 金色邪教滚边
      if (!flash) {
        ctx.strokeStyle = "#f2be49";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.72, 0.7, Math.PI * 2 - 0.7);
        ctx.stroke();
      }

      // 伸出权杖与铜铃
      ctx.strokeStyle = "#3a2514";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, 14);
      ctx.lineTo(24, 18);
      ctx.stroke();
      ctx.fillStyle = "#f2be49";
      ctx.strokeStyle = "#3a2008";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(26, 18, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 惨白羊头骨面具与双高角
      ctx.strokeStyle = flash ? "#fff" : "#d9cbb0";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(2, -7); ctx.quadraticCurveTo(-8, -20, -14, -14);
      ctx.moveTo(2, 7); ctx.quadraticCurveTo(-8, 20, -14, 14);
      ctx.stroke();
      ctx.fillStyle = flash ? "#fff" : "#efe6d2";
      ctx.strokeStyle = "#180a08";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(3, 0, 12, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f2be49";
      ctx.beginPath();
      ctx.arc(6, -4, 2.6, 0, Math.PI * 2);
      ctx.arc(6, 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === "boss") {
      const bKind = e.bossKind || "director";
      if (e.phase2 || bKind === "hydra") {
        ctx.save();
        ctx.rotate(-elapsed * (bKind === "hydra" ? 1.1 : 1.4));
        ctx.strokeStyle = bKind === "matriarch"
          ? `rgba(224,72,255,${0.65 + Math.sin(elapsed * 14) * 0.25})`
          : bKind === "hydra"
          ? `rgba(242,190,73,${0.62 + Math.sin(elapsed * 12) * 0.22})`
          : `rgba(255,49,56,${0.65 + Math.sin(elapsed * 16) * 0.25})`;
        ctx.lineWidth = 5;
        ctx.setLineDash([18, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.rotate(e.facing);

      if (bKind === "matriarch") {
        // —— 二章 Boss：血雾羊后 · 行政总裁（紫绯长裙披风 + 皇冠 + 双盘长角） ——
        const gown = Math.sin(elapsed * 6) * 7;
        ctx.fillStyle = flash ? "#fff" : "#3a0e2c";
        ctx.strokeStyle = "#e048ff";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-12, -46);
        ctx.quadraticCurveTo(-74, -44 + gown, -78, 0);
        ctx.quadraticCurveTo(-74, 44 - gown, -12, 46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = flash ? "#fff" : "#5e1538";
        ctx.strokeStyle = e.phase2 ? "#82de48" : "#f2be49";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(-2, 0, e.r * 0.92, e.r * 1.06, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        [-1, 1].forEach((side) => {
          ctx.lineCap = "round";
          ctx.strokeStyle = flash ? "#fff" : "#1c0515";
          ctx.lineWidth = 13;
          ctx.beginPath();
          ctx.moveTo(10, side * 20);
          ctx.bezierCurveTo(44, side * 66, -12, side * 90, -34, side * 62);
          ctx.stroke();
          ctx.strokeStyle = flash ? "#fff" : "#d98cff";
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          ctx.moveTo(10, side * 20);
          ctx.bezierCurveTo(44, side * 66, -12, side * 90, -34, side * 62);
          ctx.stroke();
        });
        ctx.fillStyle = flash ? "#fff" : "#1d0919";
        ctx.strokeStyle = "#e048ff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(22, 0, 24, 21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 金冠
        ctx.fillStyle = "#f2be49";
        ctx.beginPath();
        ctx.moveTo(2, -14); ctx.lineTo(-10, -22); ctx.lineTo(-2, -6);
        ctx.lineTo(-14, 0); ctx.lineTo(-2, 6); ctx.lineTo(-10, 22); ctx.lineTo(2, 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#82de48";
        ctx.fillRect(28, -13, 9, 7);
        ctx.fillRect(28, 6, 9, 7);
      } else if (bKind === "hydra") {
        // —— 三章 Boss：祭坛双头魔 · 董事长（巨型黑金长袍 + 左右双山羊魔头！） ——
        const robe = Math.sin(elapsed * 5) * 8;
        ctx.fillStyle = flash ? "#fff" : "#140b18";
        ctx.strokeStyle = "#f2be49";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-18, -58);
        ctx.quadraticCurveTo(-82, -52 + robe, -86, 0);
        ctx.quadraticCurveTo(-82, 52 - robe, -18, 58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = flash ? "#fff" : "#24101f";
        ctx.strokeStyle = e.phase2 ? "#ff3138" : "#f2be49";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(-4, 0, e.r * 0.9, e.r * 1.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 胸前巨型金印
        ctx.strokeStyle = "rgba(242, 190, 73, 0.7)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(4, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        // 左右双山羊头
        [-24, 24].forEach((hy) => {
          ctx.strokeStyle = flash ? "#fff" : "#e3d1a6";
          ctx.lineWidth = 7;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(22, hy - 10); ctx.quadraticCurveTo(42, hy - 34, 8, hy - 36);
          ctx.moveTo(22, hy + 10); ctx.quadraticCurveTo(42, hy + 34, 8, hy + 36);
          ctx.stroke();
          ctx.fillStyle = flash ? "#fff" : "#140a0e";
          ctx.strokeStyle = "#f2be49";
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.ellipse(26, hy, 22, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = e.phase2 ? "#fff3c2" : "#ff3138";
          ctx.fillRect(32, hy - 9, 8, 6);
          ctx.fillRect(32, hy + 3, 8, 6);
        });
      } else {
        // —— 一章 Boss：黑山羊 · 部门总监 ——
        const cape = Math.sin(elapsed * 6) * 6;
        ctx.fillStyle = flash ? "#fff" : "#0f0a0a";
        ctx.beginPath();
        ctx.moveTo(-16, -46);
        ctx.quadraticCurveTo(-68, -38 + cape, -72, 0);
        ctx.quadraticCurveTo(-68, 38 - cape, -16, 46);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = flash ? "#fff" : e.phase2 ? "#2d0c0e" : "#1d1817";
        ctx.strokeStyle = e.phase2 ? "#ff3138" : "#f2be49";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(-2, 0, e.r * 0.94, e.r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (!flash) {
          ctx.strokeStyle = "rgba(242, 190, 73, 0.18)";
          ctx.lineWidth = 2;
          for (let k = -36; k <= 36; k += 12) {
            ctx.beginPath();
            ctx.moveTo(-34, k);
            ctx.lineTo(22, k);
            ctx.stroke();
          }
          ctx.fillStyle = "#f2be49";
          ctx.fillRect(14, -46, 6, 8);
          ctx.fillRect(14, 38, 6, 8);
        }

        const bossTieWave = Math.sin(elapsed * 7) * 5;
        ctx.fillStyle = "#d91c24";
        ctx.strokeStyle = "#260405";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, -10);
        ctx.lineTo(48, bossTieWave);
        ctx.lineTo(10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        [-1, 1].forEach((side) => {
          ctx.lineCap = "round";
          ctx.strokeStyle = flash ? "#fff" : "#0b0706";
          ctx.lineWidth = 15;
          ctx.beginPath();
          ctx.moveTo(12, side * 24);
          ctx.quadraticCurveTo(50, side * 74, -18, side * 80);
          ctx.stroke();
          ctx.strokeStyle = flash ? "#fff" : "#e3d1a6";
          ctx.lineWidth = 9.5;
          ctx.beginPath();
          ctx.moveTo(12, side * 24);
          ctx.quadraticCurveTo(50, side * 74, -18, side * 80);
          ctx.stroke();
          ctx.strokeStyle = flash ? "#fff" : "#8f7a56";
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(-4, side * 34);
          ctx.quadraticCurveTo(-24, side * 64, -48, side * 56);
          ctx.stroke();
        });

        ctx.fillStyle = flash ? "#fff" : "#120c0c";
        ctx.strokeStyle = e.phase2 ? "#ff3138" : "#63513a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(22, 0, 26, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (!flash) {
          ctx.strokeStyle = "#ff2b33";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(10, 0); ctx.lineTo(28, 0);
          ctx.moveTo(22, -7); ctx.lineTo(22, 7);
          ctx.stroke();
        }

        ctx.fillStyle = "rgba(255, 43, 51, 0.35)";
        ctx.beginPath();
        ctx.arc(33, -10.5, 11, 0, Math.PI * 2);
        ctx.arc(33, 10.5, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = e.phase2 ? "#fff3c2" : "#ff2b33";
        ctx.fillRect(28, -15, 10, 9);
        ctx.fillRect(28, 6, 10, 9);
        ctx.fillStyle = "#1a0303";
        ctx.fillRect(29, -11.5, 8, 2.5);
        ctx.fillRect(29, 9.5, 8, 2.5);
      }
    }

    ctx.restore();

    // 单独在世界正立坐标系画小血条与晕眩星
    if (e.type !== "boss" && e.type !== "biter" && e.hp < e.maxHp) {
      const bw = e.r * 1.9;
      const bx = e.x - bw / 2;
      const by = e.y - e.r - 12 - hop;
      ctx.fillStyle = "rgba(12, 8, 6, 0.85)";
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = e.type === "spitter" ? "#82de48" : "#ff3138";
      ctx.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), 4);
    }

    if (e.dizzy > 0) {
      ctx.fillStyle = "#f2be49";
      for (let s = 0; s < 3; s++) {
        const a = elapsed * 8 + (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(e.x + Math.cos(a) * e.r, e.y - e.r - 14 - hop + Math.sin(a) * 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ====== HUD 更新（脏检查缓存，杜绝每帧无意义 DOM 重排拖帧！） ======
  function updateHud(force, bossAliveCached) {
    if (!player) return;
    const p = player;

    if (force || ui.hpPips.childElementCount !== p.maxHp) {
      ui.hpPips.innerHTML = "";
      for (let i = 0; i < p.maxHp; i++) {
        const pip = document.createElement("div");
        pip.className = `hp-pip${i < p.hp ? "" : " empty"}`;
        ui.hpPips.appendChild(pip);
      }
      hudCache.hp = p.hp;
      hudCache.maxHp = p.maxHp;
    } else if (hudCache.hp !== p.hp || hudCache.maxHp !== p.maxHp) {
      const ch = ui.hpPips.children;
      for (let i = 0; i < ch.length; i++) {
        ch[i].classList.toggle("empty", i >= p.hp);
      }
      hudCache.hp = p.hp;
      hudCache.maxHp = p.maxHp;
    }

    const hpStr = `${p.hp} / ${p.maxHp}`;
    if (force || hudCache.hpStr !== hpStr) { ui.hpText.textContent = hpStr; hudCache.hpStr = hpStr; }

    const xpW = `${Math.round(clamp((p.xp / p.xpNeed) * 100, 0, 100))}%`;
    if (force || hudCache.xpW !== xpW) { ui.xpFill.style.width = xpW; hudCache.xpW = xpW; }

    const lvlStr = `LV.${p.level}`;
    if (force || hudCache.lvlStr !== lvlStr) { ui.levelLabel.textContent = lvlStr; hudCache.lvlStr = lvlStr; }

    const gunsStr = String(p.guns);
    if (force || hudCache.gunsStr !== gunsStr) { ui.statGuns.textContent = gunsStr; hudCache.gunsStr = gunsStr; }

    const baseRof = p.role ? p.role.fireRate : 5.4;
    const baseKb = p.role ? p.role.knockback : 390;
    const rofStr = `${((p.fireRate * (p.frenzyTimer > 0 ? 1.45 : 1)) / baseRof).toFixed(1)}x`;
    if (force || hudCache.rofStr !== rofStr) { ui.statRof.textContent = rofStr; hudCache.rofStr = rofStr; }

    const pelStr = String(p.pellets);
    if (force || hudCache.pelStr !== pelStr) { ui.statPellets.textContent = pelStr; hudCache.pelStr = pelStr; }

    const kbStr = `${(p.knockback / baseKb).toFixed(1)}x`;
    if (force || hudCache.kbStr !== kbStr) { ui.statKb.textContent = kbStr; hudCache.kbStr = kbStr; }

    const frenzyHide = p.frenzyTimer <= 0;
    if (ui.frenzyChip && (force || hudCache.frenzyHide !== frenzyHide)) {
      ui.frenzyChip.hidden = frenzyHide;
      hudCache.frenzyHide = frenzyHide;
    }

    if (force || hudCache.kills !== totalKills) { ui.killCount.textContent = String(totalKills); hudCache.kills = totalKills; }

    const bossAlive = bossAliveCached !== undefined ? bossAliveCached : enemies.some((e) => e.type === "boss");
    const timerStr = bossAlive ? "BOSS" : `00:${String(Math.max(0, Math.ceil(waveTimeLeft))).padStart(2, "0")}`;
    if (force || hudCache.timerStr !== timerStr) { ui.waveTimer.textContent = timerStr; hudCache.timerStr = timerStr; }

    const comboHide = combo < 3;
    if (force || hudCache.comboHide !== comboHide) { ui.comboBadge.hidden = comboHide; hudCache.comboHide = comboHide; }
    if (!comboHide && (force || hudCache.combo !== combo)) { ui.comboNum.textContent = `x${combo}`; hudCache.combo = combo; }

    const dPct = Math.round(clamp(p.dashCd / p.dashCdMax, 0, 1) * 100) / 100;
    if (force || hudCache.dPct !== dPct) {
      ui.dashCd.style.transform = `scaleX(${dPct})`;
      if (ui.touchDashCd) ui.touchDashCd.style.transform = `scaleY(${dPct})`;
      hudCache.dPct = dPct;
    }
    const mPct = Math.round(clamp(p.meleeCd / p.meleeCdMax, 0, 1) * 100) / 100;
    if (force || hudCache.mPct !== mPct) {
      ui.meleeCd.style.transform = `scaleX(${mPct})`;
      if (ui.touchMeleeCd) ui.touchMeleeCd.style.transform = `scaleY(${mPct})`;
      hudCache.mPct = mPct;
    }

    const lowHp = gameState === "playing" && p.hp > 0 && p.hp <= 1;
    if (ui.lowHpVignette && (force || hudCache.lowHp !== lowHp)) {
      ui.lowHpVignette.classList.toggle("active", lowHp);
      hudCache.lowHp = lowHp;
    }
  }

  // ====== 场景渲染收尾：动态准星 & 虚拟摇杆 ======
  function drawVirtualStick(stick, ringColor, knobColor) {
    if (!stick.active) return;
    ctx.save();
    ctx.fillStyle = "rgba(18, 12, 10, 0.34)";
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(stick.sx, stick.sy, stick.maxR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = knobColor;
    ctx.strokeStyle = "#120c08";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.x, stick.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 三章节视觉主题氛围叠色（纯 fillRect，零渐变开销、丝滑 60fps！）
    if (endlessMode && wave >= 4) {
      ctx.fillStyle = `rgba(92, 10, 22, ${0.1 + Math.sin(elapsed * 1.4) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 21) {
      // 三章·祭坛：黑曜紫红邪典压迫氛围
      ctx.fillStyle = `rgba(42, 8, 52, ${0.18 + Math.sin(elapsed * 1.8) * 0.04})`;
      ctx.fillRect(0, 0, vw, vh);
    } else if (!endlessMode && wave >= 11) {
      // 二章·血楼：暗绯血雾染顶
      ctx.fillStyle = `rgba(110, 12, 16, ${0.13 + Math.sin(elapsed * 1.5) * 0.03})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function drawCrosshair() {
    if (gameState !== "playing") return;
    if (touchMode) {
      drawVirtualStick(moveStick, "rgba(242, 190, 73, 0.65)", "rgba(242, 234, 216, 0.82)");
      drawVirtualStick(aimStick, "rgba(255, 49, 56, 0.7)", "rgba(255, 82, 86, 0.85)");
      return;
    }
    const x = mouse.x;
    const y = mouse.y;
    const spread = 8 + player.recoilKick * 1.45 + player.pellets * 0.9;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = "round";
    // 深色描边替代高开销 shadowBlur，准星更锐利且零拖帧
    ctx.strokeStyle = "#0b0706";
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-spread - 7, 0); ctx.lineTo(-spread, 0);
    ctx.moveTo(spread, 0); ctx.lineTo(spread + 7, 0);
    ctx.moveTo(0, -spread - 7); ctx.lineTo(0, -spread);
    ctx.moveTo(0, spread); ctx.lineTo(0, spread + 7);
    ctx.stroke();
    ctx.strokeStyle = autoFire ? "#82de48" : "#f2be49";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = "#ff3138";
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ====== 屏幕边缘精英/补给指示箭头 & 战术小地图 ======
  function drawEdgeIndicators() {
    if (gameState !== "playing") return;
    const margin = 34;
    const targets = [];
    for (const e of enemies) {
      if (e.type === "boss" || e.type === "acolyte" || e.type === "bomber") {
        targets.push({ x: e.x, y: e.y, color: e.type === "boss" ? "#ff3138" : e.type === "acolyte" ? "#f2be49" : "#ff6a4a", size: e.type === "boss" ? 12 : 8 });
      }
    }
    for (const sp of supplies) {
      targets.push({ x: sp.x, y: sp.y, color: "#82de48", size: 9 });
    }
    for (const t of targets) {
      const sx = (t.x - cam.x) * camZoom + vw / 2;
      const sy = (t.y - cam.y) * camZoom + vh / 2;
      if (sx > 20 && sx < vw - 20 && sy > 20 && sy < vh - 20) continue;
      const ang = Math.atan2(sy - vh / 2, sx - vw / 2);
      const ex = clamp(sx, margin, vw - margin);
      const ey = clamp(sy, margin + 28, vh - margin);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = "#0e0908";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.size + 4, 0);
      ctx.lineTo(-t.size, -t.size * 0.72);
      ctx.lineTo(-t.size * 0.45, 0);
      ctx.lineTo(-t.size, t.size * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawMinimap() {
    if (!minimapCtx || gameState !== "playing") return;
    if (minimapTimer > 0) return;
    minimapTimer = 0.065; // ~15fps 刷新小地图，视觉丝滑且大幅降低绘图状态切换
    const mc = minimapCtx;
    const mw = ui.minimap.width;
    const mh = ui.minimap.height;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    mc.clearRect(0, 0, mw, mh);
    mc.fillStyle = "rgba(22, 17, 13, 0.85)";
    mc.fillRect(0, 0, mw, mh);

    // 墙边
    mc.strokeStyle = "rgba(242, 190, 73, 0.42)";
    mc.lineWidth = 1.5;
    mc.strokeRect(WALL_PAD * sx, WALL_PAD * sy, (WORLD_W - WALL_PAD * 2) * sx, (WORLD_H - WALL_PAD * 2) * sy);

    // 掩体
    mc.fillStyle = "rgba(130, 112, 92, 0.75)";
    for (const pil of PILLARS) {
      mc.fillRect(pil.x * sx, pil.y * sy, pil.w * sx, pil.h * sy);
    }

    // 补给咖啡
    mc.fillStyle = "#82de48";
    for (const sp of supplies) {
      mc.fillRect(sp.x * sx - 2.5, sp.y * sy - 2.5, 5, 5);
    }

    // 羊群与精英
    for (const e of enemies) {
      if (e.type === "boss") {
        mc.fillStyle = "#ff2b33";
        mc.beginPath();
        mc.arc(e.x * sx, e.y * sy, 5, 0, Math.PI * 2);
        mc.fill();
        mc.strokeStyle = "#f2be49";
        mc.lineWidth = 1;
        mc.stroke();
      } else {
        mc.fillStyle = e.type === "acolyte" ? "#f2be49" : e.type === "bomber" ? "#ff684a" : e.type === "spitter" ? "#82de48" : "#d94146";
        mc.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3, 3);
      }
    }

    // 玩家
    if (player) {
      mc.fillStyle = "#efe6d2";
      mc.beginPath();
      mc.arc(player.x * sx, player.y * sy, 3.2, 0, Math.PI * 2);
      mc.fill();
    }
  }

  // ====== 主循环（finally 保活，绝不因偶发异常彻底卡死） ======
  function loop(ts) {
    try {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.045, (ts - lastTs) / 1000);
      lastTs = ts;
      if (vw < 10 || vh < 10) return;

      if (gameState === "title" || gameState === "loadout" || gameState === "archive" || gameState === "shop") {
        renderTitleScreen(dt);
      } else if (gameState === "playing") {
        updatePlaying(dt);
        renderWorld();
        drawEdgeIndicators();
        drawMinimap();
        drawCrosshair();
      } else {
        renderWorld();
      }
    } catch (err) {
      console.error("[CultSheepLoop]", err);
    } finally {
      rafId = requestAnimationFrame(loop);
    }
  }

  // ====== 事件绑定 ======
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 120));
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "KeyM") {
      Audio.init();
      const muted = Audio.toggleMute();
      ui.muteIcon.textContent = muted ? "✕ 已静音" : "♪ 音效开";
    }
    if (e.code === "KeyF") {
      autoFire = !autoFire;
      ui.autoFireState.textContent = autoFire ? "开" : "关";
      ui.btnAutoFire.classList.toggle("on", autoFire);
    }

    if (gameState === "playing") {
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") performDash();
      if (e.code === "Space") performMelee();
      if (e.code === "Escape") setScreen("pause");
      if (e.code === "KeyR") startNewGame();
    } else if (gameState === "pause") {
      if (e.code === "Escape") setScreen("playing");
    } else if (gameState === "loadout" || gameState === "archive") {
      if (e.code === "Escape") setScreen("title");
    } else if (gameState === "upgrade") {
      if (e.code === "Digit1") selectUpgrade(0);
      if (e.code === "Digit2") selectUpgrade(1);
      if (e.code === "Digit3") selectUpgrade(2);
    } else if (gameState === "gameover" || gameState === "victory") {
      if (e.code === "KeyR") startNewGame();
    }
  });

  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("mousemove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  canvas.addEventListener("mousedown", (e) => {
    Audio.init();
    if (e.button === 0) mouse.down = true;
    if (e.button === 2 && gameState === "playing") performMelee();
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ====== 手机多点触控摇杆与按钮 ======
  window.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") {
      enableTouchMode();
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    }
  }, { passive: true });

  canvas.addEventListener("touchstart", (e) => {
    enableTouchMode();
    Audio.init();
    if (gameState === "title") {
      const t = e.changedTouches[0];
      if (t) { mouse.x = t.clientX; mouse.y = t.clientY; }
      return;
    }
    if (gameState !== "playing") return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const isLeft = t.clientX < vw * 0.52;
      if (isLeft && !moveStick.active) {
        moveStick.active = true;
        moveStick.id = t.identifier;
        moveStick.sx = t.clientX;
        moveStick.sy = t.clientY;
        moveStick.x = t.clientX;
        moveStick.y = t.clientY;
        moveStick.dx = 0;
        moveStick.dy = 0;
      } else if (!isLeft && !aimStick.active) {
        aimStick.active = true;
        aimStick.id = t.identifier;
        aimStick.sx = t.clientX;
        aimStick.sy = t.clientY;
        aimStick.x = t.clientX;
        aimStick.y = t.clientY;
        aimStick.dx = 0;
        aimStick.dy = 0;
      }
    }
  }, { passive: false });

  canvas.addEventListener("touchmove", (e) => {
    if (gameState === "title") {
      const t = e.changedTouches[0];
      if (t) { mouse.x = t.clientX; mouse.y = t.clientY; }
      return;
    }
    if (gameState !== "playing") return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const stick = t.identifier === moveStick.id ? moveStick : t.identifier === aimStick.id ? aimStick : null;
      if (!stick) continue;
      const vx = t.clientX - stick.sx;
      const vy = t.clientY - stick.sy;
      const d = Math.hypot(vx, vy);
      const clamped = Math.min(d, stick.maxR);
      const nx = d > 0.01 ? vx / d : 0;
      const ny = d > 0.01 ? vy / d : 0;
      stick.x = stick.sx + nx * clamped;
      stick.y = stick.sy + ny * clamped;
      stick.dx = nx * (clamped / stick.maxR);
      stick.dy = ny * (clamped / stick.maxR);
    }
  }, { passive: false });

  function endTouches(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === moveStick.id) {
        moveStick.active = false;
        moveStick.id = null;
        moveStick.dx = 0;
        moveStick.dy = 0;
      }
      if (t.identifier === aimStick.id) {
        aimStick.active = false;
        aimStick.id = null;
        aimStick.dx = 0;
        aimStick.dy = 0;
      }
    }
  }
  canvas.addEventListener("touchend", endTouches, { passive: true });
  canvas.addEventListener("touchcancel", endTouches, { passive: true });

  if (ui.touchDash) {
    ui.touchDash.addEventListener("touchstart", (e) => {
      e.preventDefault();
      e.stopPropagation();
      Audio.init();
      ui.touchDash.classList.add("pressed");
      if (gameState === "playing") performDash();
    }, { passive: false });
    ui.touchDash.addEventListener("touchend", () => ui.touchDash.classList.remove("pressed"), { passive: true });
    ui.touchDash.addEventListener("click", (e) => {
      e.stopPropagation();
      if (gameState === "playing") performDash();
    });
  }
  if (ui.touchMelee) {
    ui.touchMelee.addEventListener("touchstart", (e) => {
      e.preventDefault();
      e.stopPropagation();
      Audio.init();
      ui.touchMelee.classList.add("pressed");
      if (gameState === "playing") performMelee();
    }, { passive: false });
    ui.touchMelee.addEventListener("touchend", () => ui.touchMelee.classList.remove("pressed"), { passive: true });
    ui.touchMelee.addEventListener("click", (e) => {
      e.stopPropagation();
      if (gameState === "playing") performMelee();
    });
  }
  if (ui.btnPause) {
    ui.btnPause.addEventListener("click", () => {
      if (gameState === "playing") setScreen("pause");
      else if (gameState === "pause") setScreen("playing");
    });
  }

  function startOrUnlockSelected() {
    const cur = ROLES[selectedRole] || ROLES.clerk;
    if (!isRoleUnlocked(cur.id)) {
      if (meta.coins >= cur.cost) {
        meta.coins -= cur.cost;
        meta.unlocked.push(cur.id);
        saveMeta();
        Audio.init();
        Audio.playLevelUp();
        renderRoleMenu();
      } else {
        Audio.init();
        Audio.playHurt();
      }
      return;
    }
    tryLockLandscape();
    startNewGame();
  }

  ui.btnStart.addEventListener("click", () => {
    if (!isRoleUnlocked(selectedRole)) selectedRole = "clerk";
    tryLockLandscape();
    startNewGame();
  });
  if (ui.btnLoadoutAction) ui.btnLoadoutAction.addEventListener("click", startOrUnlockSelected);
  if (ui.ticketModeBadge) {
    ui.ticketModeBadge.addEventListener("click", (e) => {
      e.stopPropagation();
      const order = ["campaign", "endless"];
      const next = order[(order.indexOf(selectedMode) + 1) % order.length];
      selectedMode = next;
      ui.modeChips.forEach((c) => c.classList.toggle("active", c.dataset.mode === next));
      renderRoleMenu();
      Audio.init();
      Audio.playCardPick();
    });
  }
  if (ui.activeTicket) ui.activeTicket.addEventListener("click", () => { renderRoleMenu(); setScreen("loadout"); });
  if (ui.btnOpenLoadout) ui.btnOpenLoadout.addEventListener("click", () => { renderRoleMenu(); setScreen("loadout"); });
  if (ui.btnCloseLoadout) ui.btnCloseLoadout.addEventListener("click", () => { renderRoleMenu(); setScreen("title"); });
  if (ui.btnOpenArchive) ui.btnOpenArchive.addEventListener("click", () => { renderArchive(); setScreen("archive"); });
  if (ui.btnCloseArchive) ui.btnCloseArchive.addEventListener("click", () => setScreen("title"));
  if (ui.btnOpenShop) ui.btnOpenShop.addEventListener("click", () => { renderShop(); setScreen("shop"); });
  if (ui.btnCloseShop) ui.btnCloseShop.addEventListener("click", () => setScreen("title"));
  if (ui.btnResetTalents) ui.btnResetTalents.addEventListener("click", resetAllTalents);
  if (ui.btnBgmToggle) {
    ui.btnBgmToggle.addEventListener("click", () => {
      Audio.init();
      const off = Audio.toggleMusic();
      if (ui.bgmState) ui.bgmState.textContent = off ? "关" : "开";
    });
  }
  if (ui.btnDmgNumToggle) {
    ui.btnDmgNumToggle.addEventListener("click", () => {
      showDamageNums = !showDamageNums;
      if (ui.dmgNumState) ui.dmgNumState.textContent = showDamageNums ? "开" : "关";
    });
  }
  if (ui.btnZoomToggle) {
    ui.btnZoomToggle.addEventListener("click", () => {
      const order = ["auto", "near", "close", "wide"];
      zoomPref = order[(order.indexOf(zoomPref) + 1) % order.length];
      try { localStorage.setItem(ZOOM_KEY, zoomPref); } catch (_) {}
      syncZoomUI();
    });
  }
  syncZoomUI();
  if (ui.btnShareScore) {
    ui.btnShareScore.addEventListener("click", () => {
      const modeName = (MODES[selectedMode] || MODES.campaign).name;
      const roleName = (ROLES[selectedRole] || ROLES.clerk).name;
      const grade = ui.endGrade ? ui.endGrade.textContent : "B";
      const txt = `【血角考勤 v1.1】评级 ${grade}｜${modeName} · ${roleName}｜抵达第 ${wave} 关 · 击杀 ${totalKills} · 最高连杀 ${maxCombo}！`;
      const done = () => {
        ui.btnShareScore.textContent = "已复制战绩！";
        setTimeout(() => { if (ui.btnShareScore) ui.btnShareScore.textContent = "复制战绩"; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done).catch(() => { prompt("复制战绩发给朋友：", txt); });
      } else {
        prompt("复制战绩发给朋友：", txt);
      }
    });
  }
  ui.btnRestart.addEventListener("click", () => startNewGame());
  ui.btnPauseRestart.addEventListener("click", () => startNewGame());
  if (ui.btnPauseMenu) ui.btnPauseMenu.addEventListener("click", () => returnToMenu());
  if (ui.btnEndMenu) ui.btnEndMenu.addEventListener("click", () => returnToMenu());
  ui.btnResume.addEventListener("click", () => {
    autoPausedForPortrait = false;
    setScreen("playing");
  });
  if (ui.btnShakeToggle) {
    ui.btnShakeToggle.addEventListener("click", () => {
      shakeEnabled = !shakeEnabled;
      if (!shakeEnabled) { shakeTrauma = 0; shakeDirX = 0; shakeDirY = 0; }
      ui.shakeState.textContent = shakeEnabled ? "开" : "关";
    });
  }
  ui.modeChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      selectedMode = chip.dataset.mode || "campaign";
      ui.modeChips.forEach((c) => c.classList.toggle("active", c === chip));
      renderRoleMenu();
      Audio.init();
      Audio.playCardPick();
    });
  });

  // 微信内置浏览器自动解锁音频
  document.addEventListener("WeixinJSBridgeReady", () => {
    Audio.init();
    if (gameState === "title") Audio.setMode("title");
  }, false);
  ui.btnEndless.addEventListener("click", () => {
    endlessMode = true;
    runRewarded = false;
    rerolls += 2;
    openUpgradeDraft("无尽加班配给", "Boss 之后羊群会成倍狂化，挑一件神器");
    waveTimeLeft = 0;
  });
  ui.btnReroll.addEventListener("click", () => {
    if (rerolls <= 0) return;
    rerolls--;
    ui.rerollCount.textContent = String(rerolls);
    ui.btnReroll.disabled = rerolls <= 0;
    Audio.playCardPick();
    activeChoices = rollUpgrades();
    renderUpgradeCards();
  });
  ui.btnMute.addEventListener("click", () => {
    Audio.init();
    const muted = Audio.toggleMute();
    ui.muteIcon.textContent = muted ? "✕ 已静音" : "♪ 音效开";
  });
  ui.btnAutoFire.addEventListener("click", () => {
    autoFire = !autoFire;
    ui.autoFireState.textContent = autoFire ? "开" : "关";
    ui.btnAutoFire.classList.toggle("on", autoFire);
  });

  // ====== 全屏切换 ======
  function syncFullscreenBtn() {
    if (!ui.btnFullscreen) return;
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    ui.btnFullscreen.textContent = isFs ? "退出全屏" : "全屏";
    ui.btnFullscreen.classList.toggle("on", isFs);
  }
  if (ui.btnFullscreen) {
    ui.btnFullscreen.addEventListener("click", () => {
      const docEl = document.documentElement;
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      if (isFs) {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        if (docEl.requestFullscreen) docEl.requestFullscreen().then(tryLockLandscape).catch(() => {});
        else if (docEl.webkitRequestFullscreen) docEl.webkitRequestFullscreen();
      }
    });
    document.addEventListener("fullscreenchange", syncFullscreenBtn);
    document.addEventListener("webkitfullscreenchange", syncFullscreenBtn);
    syncFullscreenBtn();
  }

  // ====== PWA 安装为手机 / 桌面 App ======
  let deferredInstallPrompt = null;
  const isStandaloneApp = (window.matchMedia && (window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches)) || window.navigator.standalone === true;
  const isIosSafari = /iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);

  if (ui.btnInstall && !isStandaloneApp) {
    if (isIosSafari && location.protocol.startsWith("http")) {
      ui.btnInstall.hidden = false;
    }
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      ui.btnInstall.hidden = false;
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      ui.btnInstall.hidden = true;
      if (ui.iosInstallHint) ui.iosInstallHint.hidden = true;
    });
    ui.btnInstall.addEventListener("click", () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.finally(() => { deferredInstallPrompt = null; });
      } else if (ui.iosInstallHint) {
        ui.iosInstallHint.hidden = false;
      }
    });
  }
  if (ui.btnCloseIosHint && ui.iosInstallHint) {
    ui.btnCloseIosHint.addEventListener("click", () => { ui.iosInstallHint.hidden = true; });
  }

  // 仅在 HTTP/HTTPS 托管环境下注册离线缓存 Service Worker（本地双击单文件零报错）
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  // 首次点击任意处唤醒封面低音 Drone
  document.addEventListener("pointerdown", () => {
    if (gameState === "title") {
      Audio.init();
      Audio.setMode("title");
    }
  }, { once: true });

  // ====== 启动 ======
  resize();
  applyModeArena(selectedMode);
  initTitleScene();
  renderRoleMenu();
  saveBest();
  if (touchMode) {
    autoFire = true;
    ui.autoFireState.textContent = "开";
    ui.btnAutoFire.classList.add("on");
  }
  setScreen("title");
  rafId = requestAnimationFrame(loop);
})();
