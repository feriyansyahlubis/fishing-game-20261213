// LANTERN TIDE — game state, input, fishing loop and HUD.
// Loop: aim -> cast -> sink/jig -> bite -> reel (tension) -> catch card -> shop.
'use strict';
(function () {
  const A = LT.Art, W = A.W, H = A.H, SURFACE = A.SURFACE;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  /* Seeded RNG (mulberry32): same seed = same sea, reproducible screenshots. */
  let seed = 20261213;
  function rng() {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rand(lo, hi) { return lo + rng() * (hi - lo); }
  function pickWeighted(items, weightOf) {
    let total = 0;
    for (const it of items) total += weightOf(it);
    let roll = rng() * total;
    for (const it of items) { roll -= weightOf(it); if (roll <= 0) return it; }
    return items[items.length - 1];
  }

  const SAVE_KEY = 'lantern-tide-save-v1';
  const G = {
    mode: 'aim',            // aim | cast | sink | bite | reel | catch | shop
    t: 0, frozen: false, paused: false, help: false,
    day: 1, phaseIdx: 0, weather: LT.WEATHER[0], castsLeft: 8, castsUsed: 0,
    coins: 60, score: 0, bestScore: 0,
    fishCount: 0, totalFish: 0, dayValue: 0, bestCatch: null,
    upgrades: [0, 0, 0, 0], // rod, reel, lure, line levels
    quest: null, questDone: false,
    angle: 0.74, power: 0, charging: false, chargeDir: 1,
    lure: { x: 420, y: SURFACE, vx: 0, vy: 0 },
    fishes: [], biter: null, biteTimer: 0, sinkTimer: 0, jigging: 0,
    reel: { distance: 0, maxDistance: 1, tension: 0, snapTimer: 0, surgeT: 0, holding: false, species: null },
    lastCatch: null, log: [],
    particles: [], floaters: [], banner: null, bannerT: 0, cardT: 0,
    trauma: 0, hitStop: 0, rodTip: { tipX: 380, tipY: 30 },
    keys: {}, pointer: { x: 800, y: 120, down: false },
    gullTimer: 9, reelClickT: 0, creakT: 0, message: '', messageT: 0,
  };

  function phase() { return LT.PHASES[G.phaseIdx % LT.PHASES.length]; }
  function fmt(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutBack(x) { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

  /* ---------- persistence ---------- */
  function saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        bestScore: G.bestScore, coins: G.coins, upgrades: G.upgrades,
        day: G.day, totalFish: G.totalFish, score: G.score,
      }));
    } catch (e) { /* private mode: play on without saving */ }
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.bestScore === 'number') G.bestScore = s.bestScore;
      if (typeof s.coins === 'number') G.coins = s.coins;
      if (Array.isArray(s.upgrades) && s.upgrades.length === 4) G.upgrades = s.upgrades.map(v => A.clamp(v | 0, 0, 4));
      if (typeof s.day === 'number' && s.day >= 1) G.day = s.day | 0;
      if (typeof s.totalFish === 'number') G.totalFish = s.totalFish;
      if (typeof s.score === 'number') G.score = s.score;
    } catch (e) { /* corrupted save: start fresh */ }
  }

  /* ---------- day setup ---------- */
  function rollQuest() {
    const q = LT.QUESTS[Math.floor(rng() * LT.QUESTS.length)];
    const scale = 1 + (G.day - 1) * 0.18;
    G.quest = { id: q.id, target: Math.max(1, Math.round(q.target * scale)),
      text: q.text.replace('{n}', Math.max(1, Math.round(q.target * scale))) };
    G.questDone = false;
  }
  function questProgress() {
    if (!G.quest) return 0;
    if (G.quest.id === 'value') return G.dayValue;
    if (G.quest.id === 'count') return G.fishCount;
    if (G.quest.id === 'deep') return G.log.filter(e => e.zone === 'deep' || e.zone === 'abyss').length;
    if (G.quest.id === 'heavy') return G.log.reduce((m, e) => Math.max(m, e.kg), 0);
    if (G.quest.id === 'rare') return G.log.filter(e => e.rarity >= 2).length;
    return 0;
  }

  function spawnFish() {
    G.fishes = [];
    const lureLvl = G.upgrades[2];
    for (let i = 0; i < 12; i++) {
      const sp = pickWeighted(LT.SPECIES, s => {
        let w = [26, 16, 9, 4.5, 1.1][s.rarity];
        if (s.active.includes(phase().id)) w *= 2.1; else w *= 0.32;
        w *= 1 + lureLvl * 0.22 * s.rarity;
        return w;
      });
      const zone = LT.zoneById(sp.zone);
      G.fishes.push({
        sp, x: rand(400, 1230), homeY: rand(zone.y0 + 26, zone.y1 - 22),
        y: 0, dir: rng() > 0.5 ? 1 : -1, speed: rand(14, 34) * (sp.legend ? 0.6 : 1),
        phase: rand(0, Math.PI * 2), interest: 0, flee: 0, scale: rand(0.8, 1.12),
      });
      const f = G.fishes[G.fishes.length - 1];
      f.y = f.homeY;
    }
  }

  function newDay(day, keepBanner) {
    G.day = day; G.phaseIdx = 0; G.castsLeft = 8; G.castsUsed = 0;
    G.fishCount = 0; G.dayValue = 0; G.log = []; G.bestCatch = null;
    G.weather = LT.WEATHER[Math.floor(rng() * LT.WEATHER.length)];
    rollQuest(); spawnFish();
    G.mode = 'aim'; G.power = 0; G.charging = false; G.biter = null;
    if (!keepBanner) showBanner('DAY ' + day + ' — ' + phase().name, G.weather.name + ' • ' + G.quest.text);
    saveGame();
  }

  function showBanner(text, sub) {
    G.banner = { text, sub: sub || '' }; G.bannerT = 0;
  }
  function showMessage(text) { G.message = text; G.messageT = 0; }

  /* ---------- particles & juice ---------- */
  function spawnParticles(x, y, count, opts) {
    opts = opts || {};
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2), spd = rand(30, opts.speed || 190);
      G.particles.push({
        x, y, vx: Math.cos(ang) * spd * (opts.spreadX || 1),
        vy: Math.sin(ang) * spd - (opts.lift || 90),
        life: 0, maxLife: rand(0.45, opts.life || 1.05),
        size: rand(2, opts.size || 5.5), color: (opts.colors || ['#dff6ff', '#9fdcff', '#ffffff'])[i % 3],
        gravity: opts.gravity == null ? 520 : opts.gravity, shape: opts.shape || 'drop',
      });
    }
    if (G.particles.length > 420) G.particles.splice(0, G.particles.length - 420);
  }
  function splash(x, big) {
    spawnParticles(x, SURFACE, big ? 64 : 30,
      { speed: big ? 300 : 200, lift: big ? 240 : 150, size: big ? 7 : 5 });
    spawnParticles(x, SURFACE + 4, big ? 22 : 12,
      { colors: ['rgba(200,240,255,0.8)', '#ffffff', '#9fdcff'], speed: 90, lift: 20, gravity: 60, life: 1.4 });
    LT.Audio.splash(big);
  }
  function sparkle(x, y, colors) {
    spawnParticles(x, y, 42, { colors: colors || ['#ffd23e', '#fff3c4', '#ffc456'],
      speed: 230, lift: 130, gravity: 300, shape: 'star', life: 1.25, size: 6 });
  }
  function addFloater(x, y, text, color, size) {
    G.floaters.push({ x, y, text, color: color || '#ffd23e', size: size || 30, life: 0 });
  }
  function addShake(amount) { G.trauma = Math.min(1, G.trauma + amount); }

  /* ---------- fishing actions ---------- */
  function rodMaxDepth() { return 398 + G.upgrades[0] * 17; }
  function tensionLimit() { return 0.82 + G.upgrades[3] * 0.09; }

  function startCharge() {
    if (G.mode !== 'aim') return;
    G.charging = true; G.power = 0; G.chargeDir = 1;
  }
  function releaseCast() {
    if (G.mode !== 'aim' || !G.charging) return;
    G.charging = false;
    const speed = (380 + G.power * 4.2) * (1 + G.upgrades[0] * 0.07);
    G.lure.x = G.rodTip.tipX; G.lure.y = G.rodTip.tipY;
    G.lure.vx = Math.cos(G.angle) * speed;
    G.lure.vy = -Math.sin(G.angle) * speed;
    G.mode = 'cast'; G.castsLeft--; G.castsUsed++;
    LT.Audio.castWhoosh();
  }
  function retrieveLure(reason) {
    if (reason) showMessage(reason);
    G.biter = null;
    if (G.castsLeft <= 0) openShop();
    else { G.mode = 'aim'; G.power = 0; }
  }
  function hookFish() {
    const f = G.biter;
    if (!f) return;
    G.mode = 'reel';
    G.reel.species = f.sp;
    G.reel.distance = Math.max(120, f.x - 330);
    G.reel.maxDistance = G.reel.distance + 260;
    G.reel.tension = 0.34; G.reel.snapTimer = 0; G.reel.surgeT = rand(0.6, 1.4);
    G.reel.holding = false;
    G.hitStop = 0.07; addShake(0.32);
    splash(f.x, true);
    LT.Audio.hookSet();
    showBanner(f.sp.legend ? 'LEGENDARY ON THE LINE!' : 'HOOKED!',
      f.sp.name + ' — hold to reel, release on the surge');
  }
  function landCatch() {
    const sp = G.reel.species;
    const roll = Math.pow(rng(), 1.6);
    const kg = sp.kg[0] + roll * (sp.kg[1] - sp.kg[0]);
    const value = Math.max(4, Math.round(sp.coins * (0.55 + roll * 1.15) / 2) * 2);
    const entry = { name: sp.name, kg: Math.round(kg * 10) / 10, value, rarity: sp.rarity, zone: sp.zone };
    G.lastCatch = { sp, kg: entry.kg, value };
    G.log.push(entry);
    G.fishCount++; G.totalFish++; G.dayValue += value; G.coins += value; G.score += value;
    if (G.score > G.bestScore) G.bestScore = G.score;
    if (!G.bestCatch || value > G.bestCatch.value) G.bestCatch = entry;
    G.mode = 'catch'; G.cardT = 0; G.biter = null;
    G.hitStop = 0.09; addShake(0.22);
    splash(360, true); sparkle(360, 120);
    addFloater(400, 96, '+' + fmt(value) + ' coins', '#ffd23e', 34);
    LT.Audio.catchFanfare(sp.rarity); LT.Audio.coin();
    if (!G.questDone && questProgress() >= G.quest.target) {
      G.questDone = true;
      const bonus = 90 + G.day * 15;
      G.coins += bonus; G.score += bonus;
      showBanner('QUEST COMPLETE!', '+' + bonus + ' bonus coins — you win the day');
      LT.Audio.questDone();
      sparkle(640, 150, ['#7fe7a0', '#ffd23e', '#ffffff']);
    }
    saveGame();
  }
  function loseFish(reason) {
    showMessage(reason);
    G.biter = null; addShake(0.4);
    if (G.castsLeft <= 0) openShop();
    else { G.mode = 'aim'; G.power = 0; }
  }
  function afterCatch() {
    LT.Audio.uiPop();
    if (G.castsLeft <= 0) { openShop(); return; }
    if (G.castsUsed % 2 === 0) {
      G.phaseIdx = (G.phaseIdx + 1) % LT.PHASES.length;
      showBanner(phase().name + ' FALLS ON THE PIER', 'Different fish are biting now');
    }
    spawnFish();
    G.mode = 'aim'; G.power = 0;
  }
  function openShop() {
    G.mode = 'shop'; G.cardT = 0; G.biter = null;
    saveGame();
  }
  function buyUpgrade(idx) {
    const up = LT.UPGRADES[idx], lvl = G.upgrades[idx];
    if (lvl >= 4) { LT.Audio.denied(); showMessage(up.name + ' is already top level'); return; }
    const price = up.prices[lvl + 1];
    if (G.coins < price) { LT.Audio.denied(); showMessage('Not enough coins for ' + up.name + ' (' + fmt(price) + ')'); return; }
    G.coins -= price; G.upgrades[idx]++;
    LT.Audio.coin(); sparkle(300 + idx * 230, 250);
    showMessage(up.name + ' upgraded to ' + up.levels[G.upgrades[idx]] + '!');
    saveGame();
  }

  /* ---------- update ---------- */
  function updateFish(dt) {
    for (const f of G.fishes) {
      if (f === G.biter && (G.mode === 'bite' || G.mode === 'reel')) continue;
      const speed = f.speed * (f.flee > 0 ? 5.2 : 1);
      f.x += f.dir * speed * dt;
      if (f.flee > 0) f.flee -= dt;
      if (f.x > 1252) { f.x = 1252; f.dir = -1; }
      if (f.x < 356) { f.x = 356; f.dir = 1; }
      const targetY = f.homeY + Math.sin(G.t * 0.9 + f.phase) * 9;
      f.y += (targetY - f.y) * Math.min(1, dt * 2.2);
    }
  }

  function updateSink(dt) {
    G.sinkTimer += dt;
    const up = G.keys.KeyW || G.keys.ArrowUp, down = G.keys.KeyS || G.keys.ArrowDown;
    const left = G.keys.KeyA || G.keys.ArrowLeft, right = G.keys.KeyD || G.keys.ArrowRight;
    G.jigging = Math.max(0, G.jigging - dt * 1.6);
    if (up) { G.lure.y -= 118 * dt; G.jigging = 1; }
    if (down) { G.lure.y += 118 * dt; G.jigging = Math.max(G.jigging, 0.55); }
    if (left) G.lure.x -= 105 * dt;
    if (right) G.lure.x += 105 * dt;
    if (!up && !down) G.lure.y += 17 * dt; // slow natural sink
    G.lure.x = A.clamp(G.lure.x, 356, 1246);
    G.lure.y = A.clamp(G.lure.y, SURFACE + 14, rodMaxDepth());
    if (rng() < dt * 2.4) spawnParticles(G.lure.x, G.lure.y, 1,
      { colors: ['rgba(200,240,255,0.75)'], speed: 12, lift: -34, gravity: -60, life: 1.1, size: 3 });

    /* Interest: fish in the lure's depth zone drift over and inspect it. */
    let best = null;
    for (const f of G.fishes) {
      if (f.flee > 0) continue;
      const dx = f.x - G.lure.x, dy = f.y - G.lure.y;
      const dist = Math.hypot(dx, dy);
      const zoneMatch = Math.abs(dy) < 78;
      if (dist < 300 && zoneMatch) {
        f.x += Math.sign(G.lure.x - f.x) * Math.min(Math.abs(dx), 34 * dt);
        f.dir = G.lure.x >= f.x ? 1 : -1;
        f.y += (G.lure.y - f.y) * dt * 0.7;
      }
      if (dist < 150 && zoneMatch) {
        const active = f.sp.active.includes(phase().id) ? 1.5 : 0.55;
        f.interest += dt * 0.34 * active * G.weather.bite *
          (1 + G.jigging * 0.9) * (1 + G.upgrades[2] * 0.24) * (1.25 - dist / 220);
        if (!best || f.interest > best.interest) best = f;
      } else {
        f.interest = Math.max(0, f.interest - dt * 0.12);
      }
    }
    if (best && best.interest >= 1) {
      G.biter = best; G.mode = 'bite';
      G.biteTimer = 1.02 - best.sp.rarity * 0.07;
      best.x = G.lure.x - best.dir * best.sp.len * 0.42;
      best.y = G.lure.y;
      splash(G.lure.x, false);
      LT.Audio.biteDing();
    }
    if (G.sinkTimer > 30) retrieveLure('The lure came back empty — cast again');
  }

  function updateReel(dt) {
    const r = G.reel, f = G.biter, sp = r.species;
    r.surgeT -= dt;
    const cycle = 2.6 / (0.75 + sp.fight * 0.28);
    const surgePhase = ((G.t % cycle) / cycle);
    const surging = surgePhase > 0.62 && surgePhase < 0.94;
    r.surging = surging;
    r.surgeWarn = surgePhase > 0.48 && surgePhase <= 0.62;

    const reelPower = 118 + G.upgrades[1] * 30;
    if (r.holding) {
      r.tension += dt * (surging ? 0.62 : 0.3) * sp.fight * G.weather.surge / (1 + G.upgrades[1] * 0.16);
      r.distance -= dt * reelPower * (surging ? 0.25 : 1);
      G.reelClickT -= dt;
      if (G.reelClickT <= 0) { LT.Audio.reelClick(); G.reelClickT = 0.09; }
    } else {
      r.tension -= dt * 0.52;
      r.distance += dt * (surging ? 74 * sp.fight : 16);
    }
    if (surging && r.holding) r.distance += dt * 46 * sp.fight;
    r.tension = A.clamp(r.tension, 0, 1.25);

    if (r.tension > tensionLimit() * 0.86) {
      G.creakT -= dt;
      if (G.creakT <= 0) { LT.Audio.tensionCreak(); G.creakT = 0.34; }
    }
    if (r.tension >= tensionLimit()) {
      r.snapTimer += dt;
      addShake(dt * 1.4);
      if (r.snapTimer > 0.38) {
        LT.Audio.lineSnap(); splash(f.x, true);
        loseFish('SNAP! The line broke — ease off during the surge');
        return;
      }
    } else r.snapTimer = Math.max(0, r.snapTimer - dt * 2);

    /* Fish fights across the water, leaping when it nears the surface. */
    const fx = 340 + r.distance;
    const fy = SURFACE + 66 + Math.sin(G.t * 2.6) * 34 + (surging ? -26 : 0);
    f.x += (fx - f.x) * Math.min(1, dt * 5);
    f.y += (fy - f.y) * Math.min(1, dt * 5);
    f.dir = -1;
    G.lure.x = f.x - f.sp.len * f.scale * 0.5;
    G.lure.y = f.y;
    if (f.y < SURFACE + 26 && rng() < dt * 7) splash(f.x, false);

    if (r.distance <= 6) landCatch();
    else if (r.distance > r.maxDistance) {
      LT.Audio.escape(); splash(f.x, true);
      loseFish('It shook the hook and vanished into the deep');
    }
  }

  function update(dt) {
    if (G.hitStop > 0) { G.hitStop -= dt; return; }
    G.t += dt;
    G.bannerT += dt; G.messageT += dt; G.cardT = Math.min(1, G.cardT + dt * 2.6);
    G.trauma = Math.max(0, G.trauma - dt * 1.7);
    G.gullTimer -= dt;
    if (G.gullTimer <= 0) { LT.Audio.gull(); G.gullTimer = rand(11, 24); }

    for (const p of G.particles) {
      p.life += dt; p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > SURFACE + 6 && p.gravity > 0) { p.y = SURFACE + 6; p.vy *= -0.25; p.vx *= 0.7; }
    }
    G.particles = G.particles.filter(p => p.life < p.maxLife);
    for (const fl of G.floaters) { fl.life += dt; fl.y -= dt * 42; }
    G.floaters = G.floaters.filter(fl => fl.life < 1.7);

    updateFish(dt);

    if (G.mode === 'aim') {
      if (G.keys.ArrowLeft || G.keys.KeyA) G.angle = A.clamp(G.angle + dt * 0.85, 0.16, 1.32);
      if (G.keys.ArrowRight || G.keys.KeyD) G.angle = A.clamp(G.angle - dt * 0.85, 0.16, 1.32);
      if (G.charging) {
        G.power += G.chargeDir * dt * 92;
        if (G.power >= 100) { G.power = 100; G.chargeDir = -1; }
        if (G.power <= 0) { G.power = 0; G.chargeDir = 1; }
      }
    } else if (G.mode === 'cast') {
      G.lure.vy += 900 * dt;
      G.lure.x += G.lure.vx * dt; G.lure.y += G.lure.vy * dt;
      if (G.lure.x > 1246) { G.lure.x = 1246; G.lure.vx *= -0.3; }
      if (G.lure.y >= SURFACE + 4 && G.lure.vy > 0) {
        G.lure.y = SURFACE + 16; G.mode = 'sink'; G.sinkTimer = 0;
        splash(G.lure.x, false); LT.Audio.plip();
        for (const f of G.fishes) f.interest = 0;
      }
    } else if (G.mode === 'sink') {
      updateSink(dt);
    } else if (G.mode === 'bite') {
      G.biteTimer -= dt;
      G.lure.y = G.biter.y + Math.sin(G.t * 26) * 3;
      if (G.biteTimer <= 0) {
        G.biter.flee = 2.4; G.biter.interest = 0; G.biter = null;
        G.mode = 'sink'; G.sinkTimer = Math.min(G.sinkTimer, 18);
        showMessage('Too slow — it spat the lure out. Jig to tempt another');
        LT.Audio.escape();
      }
    } else if (G.mode === 'reel') {
      updateReel(dt);
    }
  }

  /* ---------- drawing: HUD & panels ---------- */
  function chip(x, y, w, label, value, color) {
    A.roundRect(ctx, x, y, w, 40, 10);
    ctx.fillStyle = 'rgba(8,14,36,0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    A.bigText(ctx, label, x + 12, y + 20, 14, '#9fd4f5', 'left', 700);
    A.bigText(ctx, value, x + w - 12, y + 20, 21, color || '#ffffff', 'right');
  }

  function drawHUD() {
    A.roundRect(ctx, 10, 7, 404, 50, 12);
    ctx.fillStyle = 'rgba(6,10,30,0.62)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    A.bigText(ctx, 'LANTERN TIDE', 24, 33, 37, '#ffd23e', 'left');
    chip(430, 9, 196, 'DAY ' + G.day, phase().name, '#ffb347');
    chip(636, 9, 168, 'FISH', String(G.fishCount), '#7fe7dc');
    chip(814, 9, 216, 'DAY VALUE', fmt(G.dayValue), '#7fe7a0');
    chip(1040, 9, 222, 'COINS', fmt(G.coins), '#ffd23e');

    /* Quest + weather strip under the bar. */
    A.roundRect(ctx, 430, 66, 470, 34, 9);
    ctx.fillStyle = 'rgba(8,14,36,0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(127,231,220,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    const qp = G.quest ? Math.min(questProgress(), G.quest.target) : 0;
    A.bigText(ctx, 'QUEST ' + (G.questDone ? '✓ ' : '') + (G.quest ? G.quest.text : '') +
      '  ' + (typeof qp === 'number' ? Math.round(qp * 10) / 10 : qp) + '/' + (G.quest ? G.quest.target : 0),
      444, 84, 16.5, G.questDone ? '#7fe7a0' : '#dff6ff', 'left', 700);
    A.bigText(ctx, G.weather.name + ' • casts left ' + G.castsLeft, 1266, 84, 16.5, '#dff6ff', 'right', 700);
  }

  function drawHint(text) {
    ctx.save();
    ctx.font = '700 18px Verdana, sans-serif';
    const w = ctx.measureText(text).width + 44;
    A.roundRect(ctx, 500 - w / 2, H - 42, w, 34, 17);
    ctx.fillStyle = 'rgba(6,10,30,0.82)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,86,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    A.bigText(ctx, text, 500, H - 25, 18, '#ffe9bd', 'center', 700);
  }

  function meterBar(x, y, w, h, frac, fill, label, valueText) {
    A.bigText(ctx, label, x, y - 14, 17, '#dff6ff', 'left');
    if (valueText) A.bigText(ctx, valueText, x + w, y - 14, 17, '#ffd23e', 'right');
    A.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(6,10,30,0.8)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
    const fw = Math.max(0, Math.min(1, frac)) * (w - 6);
    if (fw > 4) {
      A.roundRect(ctx, x + 3, y + 3, fw, h - 6, (h - 6) / 2);
      ctx.fillStyle = fill; ctx.fill();
    }
  }

  function drawAimUI() {
    /* Trajectory preview dots. */
    const speed = (380 + (G.charging ? G.power : 62) * 4.2) * (1 + G.upgrades[0] * 0.07);
    let px = G.rodTip.tipX, py = G.rodTip.tipY;
    let vx = Math.cos(G.angle) * speed, vy = -Math.sin(G.angle) * speed;
    ctx.save();
    for (let i = 0; i < 34; i++) {
      const step = 0.055;
      vy += 900 * step; px += vx * step; py += vy * step;
      if (py > SURFACE) break;
      ctx.globalAlpha = 0.95 - i * 0.024;
      ctx.beginPath(); ctx.arc(px, py, 4.6 - i * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = 'rgba(8,10,30,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.restore();
    /* Landing ripple marker. */
    ctx.save(); ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, SURFACE + 3, 26 + Math.sin(G.t * 5) * 5, 7, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    /* Depth-zone labels down the right edge. */
    for (const z of LT.ZONES) {
      const zy = Math.min((z.y0 + z.y1) / 2, 426);
      A.roundRect(ctx, 1128, zy - 17, 138, 34, 9);
      ctx.fillStyle = 'rgba(6,12,34,0.78)'; ctx.fill();
      ctx.strokeStyle = 'rgba(159,212,245,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
      A.bigText(ctx, z.name, 1197, zy + 1, 19, '#dff6ff', 'center');
    }

    /* Angle + power meters, bottom left. */
    A.panel(ctx, 18, 338, 404, 100, 0.86);
    meterBar(40, 380, 360, 20, G.angle / 1.32, '#57b6ff', 'ANGLE', Math.round(G.angle * 57.3) + '°');
    const pFill = G.power > 86 ? '#ff5a4e' : G.power > 58 ? '#ffb347' : '#7fe7a0';
    meterBar(40, 422, 360, 20, G.power / 100, pFill, 'POWER', G.charging ? Math.round(G.power) + '%' : 'HOLD SPACE');
    drawHint('Aim: mouse or ← →   •   Hold SPACE / mouse to charge, release to cast');
  }

  function drawSinkUI() {
    const zone = LT.ZONES.find(z => G.lure.y >= z.y0 && G.lure.y < z.y1) || LT.ZONES[3];
    A.roundRect(ctx, 18, 338, 360, 100, 14);
    ctx.fillStyle = 'rgba(8,14,36,0.85)'; ctx.fill();
    ctx.strokeStyle = '#ffc456'; ctx.lineWidth = 2.4; ctx.stroke();
    A.bigText(ctx, 'LURE DEPTH', 40, 366, 18, '#9fd4f5', 'left', 700);
    A.bigText(ctx, zone.name, 356, 366, 24, '#ffd23e', 'right');
    meterBar(40, 402, 316, 18, (G.lure.y - SURFACE) / (rodMaxDepth() - SURFACE), '#57b6ff', '', '');
    A.bigText(ctx, G.jigging > 0.25 ? 'JIGGING — fish are curious!' : 'W/S jig • A/D drift',
      40, 430, 17, G.jigging > 0.25 ? '#7fe7a0' : '#dff6ff', 'left', 700);
    /* Interest hearts over the most curious fish. */
    let best = null;
    for (const f of G.fishes) if (!best || f.interest > best.interest) best = f;
    if (best && best.interest > 0.12) {
      meterBar(best.x - 52, best.y - best.sp.len * 0.42, 104, 13, best.interest, '#ff8fb2', '', '');
      A.bigText(ctx, best.sp.name, best.x, best.y - best.sp.len * 0.42 - 20, 16, '#ffffff', 'center', 700);
    }
    drawHint('Jig with W/S near a fish — press SPACE the instant it bites!');
  }

  function drawReelUI() {
    const r = G.reel;
    A.panel(ctx, 300, 350, 680, 90, 0.88);
    const limit = tensionLimit();
    meterBar(330, 392, 620, 22, Math.min(1, r.tension / 1.1),
      r.tension >= limit ? '#ff3b30' : r.tension > limit * 0.72 ? '#ffb347' : '#7fe7a0',
      'LINE TENSION', r.surging ? 'SURGE! RELEASE!' : r.surgeWarn ? 'surge coming…' : 'hold to reel');
    /* Snap threshold tick. */
    const tx = 330 + (limit / 1.1) * 620;
    ctx.fillStyle = '#ff3b30'; ctx.fillRect(tx - 2, 386, 4, 34);
    A.bigText(ctx, 'SNAP', tx, 430, 14, '#ff8a80', 'center');
    meterBar(330, 420, 470, 14, 1 - r.distance / r.maxDistance, '#57b6ff', '', '');
    A.bigText(ctx, r.species.name, 950, 427, 18, '#ffd23e', 'right');
    drawHint('HOLD SPACE / mouse to reel — RELEASE when it surges or the line snaps');
  }

  function drawCatchUI() {
    const c = G.lastCatch; if (!c) return;
    const pop = easeOutBack(Math.min(1, G.cardT));
    /* Day log panel, left. */
    ctx.save(); ctx.translate(238, 252); ctx.scale(pop, pop); ctx.translate(-238, -252);
    A.panel(ctx, 24, 116, 428, 272, 0.93);
    A.bigText(ctx, 'DAY ' + G.day + ' LOG', 48, 146, 27, '#ffd23e', 'left');
    A.bigText(ctx, G.fishCount + ' fish', 428, 146, 20, '#7fe7dc', 'right');
    const rows = G.log.slice(-6);
    rows.forEach((e, i) => {
      const y = 182 + i * 29;
      ctx.fillStyle = LT.RARITY_COLORS[e.rarity];
      ctx.beginPath(); ctx.arc(58, y, 7, 0, Math.PI * 2); ctx.fill();
      A.bigText(ctx, e.name, 76, y + 1, 19, '#ffffff', 'left', 700);
      A.bigText(ctx, e.kg.toFixed(1) + ' kg', 330, y + 1, 18, '#9fd4f5', 'right', 700);
      A.bigText(ctx, fmt(e.value), 428, y + 1, 19, '#7fe7a0', 'right');
    });
    ctx.fillStyle = 'rgba(255,196,86,0.5)'; ctx.fillRect(48, 376 - 26, 380, 2);
    A.bigText(ctx, 'DAY VALUE', 48, 366, 19, '#9fd4f5', 'left', 700);
    A.bigText(ctx, fmt(G.dayValue) + ' coins', 428, 366, 24, '#ffd23e', 'right');
    ctx.restore();

    /* Catch card, right. */
    ctx.save(); ctx.translate(860, 252); ctx.scale(pop, pop); ctx.translate(-860, -252);
    A.panel(ctx, 486, 116, 752, 272, 0.95);
    A.lanternGlow(ctx, 680, 238, 190, 0.85, G.t);
    A.drawFish(ctx, c.sp, 682, 240, 1, 1.55, G.t, 1.3, { glow: c.sp.rarity >= 3 });
    A.bigText(ctx, 'CAUGHT!', 862, 152, 30, '#7fe7a0', 'left');
    A.bigText(ctx, c.sp.name.toUpperCase(), 862, 196, c.sp.name.length > 15 ? 34 : 40, '#ffffff', 'left');
    A.roundRect(ctx, 862, 222, 190, 36, 18);
    ctx.fillStyle = LT.RARITY_COLORS[c.sp.rarity]; ctx.fill();
    A.bigText(ctx, LT.RARITY_NAMES[c.sp.rarity], 957, 241, 20, '#14202e', 'center');
    A.bigText(ctx, c.kg.toFixed(1) + ' kg', 862, 296, 44, '#9fd4f5', 'left');
    A.bigText(ctx, '+' + fmt(c.value) + ' coins', 862, 348, 40, '#ffd23e', 'left');
    ctx.restore();
    drawHint(G.castsLeft > 0
      ? 'SPACE / click to cast again — ' + G.castsLeft + ' casts left today'
      : 'SPACE / click for the tackle shop');
  }

  function drawShopUI() {
    const pop = easeOutCubic(Math.min(1, G.cardT));
    ctx.save(); ctx.globalAlpha = 0.25 + pop * 0.75;
    A.panel(ctx, 96, 76, 1088, 332, 0.94);
    A.bigText(ctx, 'DAY ' + G.day + ' COMPLETE — TACKLE SHOP', 640, 112, 36, '#ffd23e', 'center');
    const verdict = G.questDone ? 'QUEST COMPLETE — YOU WIN THE DAY!' : 'Quest missed — tomorrow is another tide';
    A.bigText(ctx, verdict, 640, 146, 21, G.questDone ? '#7fe7a0' : '#ffb3a8', 'center', 700);
    /* Day summary strip. */
    const best = G.bestCatch;
    const summary = 'Fish ' + G.fishCount + '   •   Day value ' + fmt(G.dayValue) + ' coins' +
      (best ? '   •   Best: ' + best.name + ' ' + best.kg.toFixed(1) + ' kg (' + fmt(best.value) + ')' : '') +
      '   •   Score ' + fmt(G.score) + ' (best ' + fmt(G.bestScore) + ')';
    A.bigText(ctx, summary, 640, 178, 20, '#dff6ff', 'center', 700);

    LT.UPGRADES.forEach((up, i) => {
      const x = 128 + i * 264, y = 202, w = 244, h = 158;
      const lvl = G.upgrades[i];
      const price = lvl >= 4 ? null : up.prices[lvl + 1];
      const afford = price != null && G.coins >= price;
      A.roundRect(ctx, x, y, w, h, 14);
      ctx.fillStyle = afford ? 'rgba(20,52,92,0.95)' : 'rgba(16,26,54,0.92)'; ctx.fill();
      ctx.strokeStyle = afford ? '#7fe7a0' : 'rgba(255,196,86,0.55)'; ctx.lineWidth = 2.6; ctx.stroke();
      A.bigText(ctx, (i + 1) + '  ' + up.name, x + w / 2, y + 30, 27, '#ffd23e', 'center');
      A.bigText(ctx, up.levels[lvl], x + w / 2, y + 62, 19, '#ffffff', 'center', 700);
      /* Level pips. */
      for (let p = 0; p < 5; p++) {
        ctx.beginPath(); ctx.arc(x + w / 2 - 52 + p * 26, y + 90, 8, 0, Math.PI * 2);
        ctx.fillStyle = p <= lvl ? '#ffc456' : 'rgba(255,255,255,0.22)'; ctx.fill();
      }
      A.bigText(ctx, up.blurb, x + w / 2, y + 116, 14.5, '#9fd4f5', 'center', 700);
      A.bigText(ctx, price == null ? 'MAX LEVEL' : fmt(price) + ' coins',
        x + w / 2, y + 140, 21, price == null ? '#7fe7a0' : afford ? '#ffd23e' : '#ff8a80', 'center');
    });
    ctx.restore();
    drawHint('Click a card or press 1–4 to upgrade — ENTER starts Day ' + (G.day + 1));
  }

  function drawBanner() {
    if (!G.banner || G.bannerT > 3.4) return;
    const a = G.bannerT < 0.25 ? G.bannerT / 0.25 : G.bannerT > 2.8 ? (3.4 - G.bannerT) / 0.6 : 1;
    const scale = 0.8 + 0.2 * easeOutBack(Math.min(1, G.bannerT * 2.6));
    ctx.save(); ctx.globalAlpha = A.clamp(a, 0, 1);
    ctx.translate(545, 126); ctx.scale(scale, scale);
    A.bigText(ctx, G.banner.text, 0, 0, 44, '#ffd23e', 'center');
    if (G.banner.sub) A.bigText(ctx, G.banner.sub, 0, 40, 21, '#ffffff', 'center', 700);
    ctx.restore();
  }

  function drawHelp() {
    A.panel(ctx, 240, 66, 800, 356, 0.96);
    A.bigText(ctx, 'HOW TO PLAY', 640, 104, 38, '#ffd23e', 'center');
    const lines = [
      'AIM — mouse or ← → sets the rod angle; dotted line previews the cast.',
      'CAST — hold SPACE / mouse to charge POWER, release to let it fly.',
      'JIG — W/S raises and drops the lure, A/D drifts it. Match the fish depth zone!',
      'BITE — when “!” flashes, press SPACE instantly to set the hook.',
      'REEL — hold to reel in, RELEASE during the surge or the line snaps.',
      'SHOP — after 8 casts, spend coins on rod, reel, lure and line (keys 1–4).',
      'Fish bite best in their favourite phase: dusk, night, dawn, then day.',
      'The golden Moon Lantern Koi haunts the ABYSS at dusk and night…',
      'P pause • M mute • R restart • H help • N end day early',
    ];
    lines.forEach((line, i) =>
      A.bigText(ctx, line, 640, 152 + i * 31, 19.5, i === 7 ? '#ffd23e' : '#eaf6ff', 'center', 700));
    drawHint('Click or press H to return to the pier');
  }

  /* ---------- main draw ---------- */
  function draw() {
    ctx.save();
    if (G.trauma > 0 && !G.frozen) {
      const s = G.trauma * G.trauma * 15;
      ctx.translate((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s * 0.7);
    }
    A.drawSky(ctx, phase().id, G.t, G.weather);
    A.drawSea(ctx, phase().id, G.t);

    /* Fish school (abyss fish are shadowy until the lure finds them). */
    for (const f of G.fishes) {
      if (f === G.biter && G.mode === 'reel') continue;
      const deep = f.sp.zone === 'abyss' && G.mode !== 'aim';
      A.drawFish(ctx, f.sp, f.x, f.y, f.dir, f.scale, G.t, f.phase,
        { alpha: f.sp.zone === 'abyss' ? 0.82 : 0.96, silhouette: deep && !f.sp.legend });
      if (G.mode === 'aim') {
        A.bigText(ctx, f.sp.name, f.x, f.y - f.sp.len * f.scale * 0.34 - 12, 14.5,
          'rgba(230,246,255,0.92)', 'center', 700);
      }
    }

    A.drawPier(ctx, phase().id, G.t);
    const bend = G.mode === 'reel' ? 0.35 + G.reel.tension * 0.55
      : G.mode === 'bite' ? 0.55 : G.charging ? 0.18 + G.power / 320 : 0.06;
    const rodAngle = G.mode === 'aim' ? Math.min(G.angle, 0.42) : 0.5;
    G.rodTip = A.drawAngler(ctx, G.t, rodAngle, bend, phase().id);

    /* Line + lure / hooked fish. */
    if (G.mode === 'cast' || G.mode === 'sink' || G.mode === 'bite') {
      A.drawLine(ctx, G.rodTip, G.lure.x, G.lure.y, G.mode === 'bite' ? 0.8 : 0.15);
      A.drawLure(ctx, G.lure.x, G.lure.y, G.t, G.upgrades[2], G.mode === 'bite');
      if (G.mode === 'bite') {
        A.bigText(ctx, 'BITE! PRESS SPACE!', 820, 118, 44, '#ffd23e', 'center');
      }
    } else if (G.mode === 'reel' && G.biter) {
      const f = G.biter;
      const leaping = f.y < SURFACE + 8;
      A.drawFish(ctx, f.sp, f.x, f.y, -1, f.scale * 1.12, G.t, f.phase,
        { tilt: leaping ? -0.42 : 0.12, glow: f.sp.rarity >= 3 });
      A.drawLine(ctx, G.rodTip, f.x - f.sp.len * f.scale * 0.55, f.y - 4,
        Math.min(1, G.reel.tension));
    }

    /* Particles + floating score text. */
    for (const p of G.particles) {
      ctx.save();
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        ctx.translate(p.x, p.y); ctx.rotate(p.life * 6);
        ctx.fillRect(-p.size / 2, -1.6, p.size, 3.2);
        ctx.fillRect(-1.6, -p.size / 2, 3.2, p.size);
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.life / p.maxLife * 0.5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    for (const fl of G.floaters) {
      ctx.save(); ctx.globalAlpha = 1 - fl.life / 1.7;
      A.bigText(ctx, fl.text, fl.x, fl.y, fl.size, fl.color, 'center');
      ctx.restore();
    }

    A.vignette(ctx);
    drawHUD();
    if (G.mode === 'aim') drawAimUI();
    else if (G.mode === 'sink' || G.mode === 'cast') { if (G.mode === 'sink') drawSinkUI(); }
    else if (G.mode === 'reel') drawReelUI();
    else if (G.mode === 'catch') drawCatchUI();
    else if (G.mode === 'shop') drawShopUI();
    drawBanner();
    if (G.message && G.messageT < 3.6 && G.mode !== 'catch' && G.mode !== 'shop') {
      ctx.save(); ctx.globalAlpha = G.messageT > 3 ? (3.6 - G.messageT) / 0.6 : 1;
      A.bigText(ctx, G.message, 820, 128, 27, '#ffffff', 'center');
      ctx.restore();
    }
    if (G.help) drawHelp();
    if (G.paused) {
      ctx.fillStyle = 'rgba(4,8,24,0.62)'; ctx.fillRect(0, 0, W, H);
      A.bigText(ctx, 'PAUSED', 640, 216, 64, '#ffd23e', 'center');
      A.bigText(ctx, 'Press P or click to keep fishing', 640, 272, 24, '#ffffff', 'center', 700);
    }
    ctx.restore();
  }

  /* ---------- input ---------- */
  function actionDown() {
    LT.Audio.unlock();
    if (G.help) { G.help = false; return; }
    if (G.paused) { G.paused = false; syncButtons(); return; }
    if (G.mode === 'aim') startCharge();
    else if (G.mode === 'bite') hookFish();
    else if (G.mode === 'reel') G.reel.holding = true;
    else if (G.mode === 'catch') afterCatch();
  }
  function actionUp() {
    if (G.mode === 'aim') releaseCast();
    else if (G.mode === 'reel') G.reel.holding = false;
  }
  function canvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: (ev.clientX - rect.left) * W / rect.width, y: (ev.clientY - rect.top) * H / rect.height };
  }
  canvas.addEventListener('pointermove', ev => {
    const p = canvasPos(ev); G.pointer.x = p.x; G.pointer.y = p.y;
    if (G.mode === 'aim' && !G.charging) {
      G.angle = A.clamp(Math.atan2(76 - p.y, Math.max(60, p.x - 230)), 0.16, 1.32);
    }
  });
  canvas.addEventListener('pointerdown', ev => {
    ev.preventDefault();
    const p = canvasPos(ev); G.pointer.down = true;
    if (G.mode === 'shop' && !G.help && !G.paused) {
      LT.Audio.unlock();
      for (let i = 0; i < 4; i++) {
        const x = 128 + i * 264;
        if (p.x >= x && p.x <= x + 244 && p.y >= 202 && p.y <= 360) { buyUpgrade(i); return; }
      }
      return;
    }
    actionDown();
  });
  window.addEventListener('pointerup', () => { G.pointer.down = false; actionUp(); });
  canvas.addEventListener('touchstart', ev => ev.preventDefault(), { passive: false });

  window.addEventListener('keydown', ev => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) ev.preventDefault();
    G.keys[ev.code] = true;
    if (ev.repeat) return;
    LT.Audio.unlock();
    if (ev.code === 'KeyM') { toggleMute(); return; }
    if (ev.code === 'KeyH') { G.help = !G.help; return; }
    if (ev.code === 'KeyP' || ev.code === 'Escape') { G.paused = !G.paused; syncButtons(); return; }
    if (G.paused) { G.paused = false; syncButtons(); return; }
    if (G.help) { G.help = false; return; }
    if (ev.code === 'KeyR') { restartRun(); return; }
    if (ev.code === 'Space') actionDown();
    else if (ev.code === 'Enter') {
      if (G.mode === 'shop') newDay(G.day + 1);
      else if (G.mode === 'catch') afterCatch();
      else if (G.mode === 'sink') retrieveLure('Reeled the lure back in');
      else actionDown();
    } else if (ev.code === 'KeyN' && (G.mode === 'aim' || G.mode === 'sink')) {
      openShop();
    } else if (G.mode === 'shop' && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(ev.code)) {
      buyUpgrade(Number(ev.code.slice(-1)) - 1);
    }
  });
  window.addEventListener('keyup', ev => {
    G.keys[ev.code] = false;
    if (ev.code === 'Space') actionUp();
  });

  function restartRun() {
    seed = 20261213 + Math.floor(Math.random() * 100000);
    G.coins = 60; G.score = 0; G.upgrades = [0, 0, 0, 0]; G.totalFish = 0;
    G.particles = []; G.floaters = [];
    newDay(1);
    showBanner('NEW RUN — DAY 1', 'Eight casts. Make the lanterns proud.');
    LT.Audio.uiPop();
  }
  function toggleMute() {
    const muted = LT.Audio.setMuted(!LT.Audio.isMuted());
    syncButtons();
    showMessage(muted ? 'Sound off' : 'Sound on');
  }
  function syncButtons() {
    document.getElementById('btn-mute').textContent = LT.Audio.isMuted() ? '♪ SOUND OFF' : '♪ SOUND ON';
    document.getElementById('btn-pause').textContent = G.paused ? '▶ RESUME' : '❚❚ PAUSE';
  }
  document.getElementById('btn-help').addEventListener('click', () => { LT.Audio.unlock(); G.help = !G.help; });
  document.getElementById('btn-pause').addEventListener('click', () => { G.paused = !G.paused; syncButtons(); });
  document.getElementById('btn-mute').addEventListener('click', () => { LT.Audio.unlock(); toggleMute(); });
  document.getElementById('btn-restart').addEventListener('click', () => { LT.Audio.unlock(); restartRun(); });

  /* ---------- deterministic screenshot states (#shot1..#shot4) ----------
     Real game states with a fixed seed and frozen clock, so the four
     screenshots are exact renders of this code. */
  function demoFish(spId, x, y, dir, scale) {
    const sp = LT.speciesById(spId);
    return { sp, x, y, homeY: y, dir, speed: 0, phase: x * 0.01, interest: 0, flee: 0, scale: scale || 1 };
  }
  function setupShot(n) {
    seed = 424242;
    G.frozen = true; G.t = 12.34; G.day = 3; G.phaseIdx = 0;
    G.weather = LT.WEATHER[1]; G.coins = 860; G.score = 2410; G.bestScore = 3120;
    G.upgrades = [2, 1, 2, 1]; G.banner = null; G.message = '';
    G.quest = { id: 'value', target: 500, text: 'Earn 500 coins of fish today' };
    G.questDone = n >= 3;
    G.fishes = [
      demoFish('sprat', 560, 228, 1, 1), demoFish('darter', 940, 240, -1, 1),
      demoFish('perch', 660, 304, 1, 1), demoFish('mullet', 1085, 308, -1, 1),
      demoFish('pike', 840, 294, 1, 0.92), demoFish('ray', 645, 386, 1, 1),
      demoFish('grouper', 960, 390, -1, 0.95), demoFish('eel', 555, 434, 1, 0.9),
      demoFish('koi', 875, 440, -1, 0.75),
    ];
    if (n === 1) {
      G.mode = 'reel'; G.fishCount = 7; G.dayValue = 1240; G.castsLeft = 1; G.castsUsed = 7;
      const koi = demoFish('koi', 925, 134, -1, 1.02);
      G.fishes.push(koi); G.biter = koi;
      G.reel = { distance: 522, maxDistance: 782, tension: 0.68, snapTimer: 0,
        surgeT: 1, holding: true, species: koi.sp, surging: false, surgeWarn: true };
      G.banner = { text: 'LEGENDARY ON THE LINE!', sub: 'Moon Lantern Koi — hold to reel, release on the surge' };
      G.bannerT = 0.6;
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2;
        G.particles.push({ x: 925 + Math.cos(a) * (30 + (i % 7) * 13), y: SURFACE - Math.abs(Math.sin(a)) * (26 + (i % 5) * 17),
          vx: 0, vy: 0, life: 0.2, maxLife: 1, size: 3 + (i % 4), color: i % 3 ? '#dff6ff' : '#ffd23e',
          gravity: 0, shape: i % 5 ? 'drop' : 'star' });
      }
    } else if (n === 2) {
      G.mode = 'aim'; G.fishCount = 3; G.dayValue = 386; G.castsLeft = 5; G.castsUsed = 3;
      G.angle = 0.49; G.charging = true; G.power = 44;
    } else if (n === 3) {
      G.mode = 'catch'; G.fishCount = 6; G.dayValue = 1240; G.castsLeft = 2; G.castsUsed = 6;
      G.log = [
        { name: 'Ember Sprat', kg: 0.7, value: 18, rarity: 0, zone: 'shallows' },
        { name: 'Copper Perch', kg: 2.4, value: 64, rarity: 0, zone: 'midwater' },
        { name: 'Velvet Mullet', kg: 3.1, value: 96, rarity: 1, zone: 'midwater' },
        { name: 'Dusk Ray', kg: 7.8, value: 268, rarity: 2, zone: 'deep' },
        { name: 'Glass Darter', kg: 1.2, value: 44, rarity: 1, zone: 'shallows' },
        { name: 'Lantern Pike', kg: 5.8, value: 286, rarity: 2, zone: 'midwater' },
      ];
      G.lastCatch = { sp: LT.speciesById('pike'), kg: 5.8, value: 286 };
      G.bestCatch = G.log[5]; G.cardT = 1;
    } else if (n === 4) {
      G.mode = 'shop'; G.fishCount = 7; G.dayValue = 1240; G.castsLeft = 0; G.castsUsed = 8;
      G.coins = 1460; G.cardT = 1;
      G.log = [{ name: 'Moon Lantern Koi', kg: 12.4, value: 1480, rarity: 4, zone: 'abyss' }];
      G.bestCatch = G.log[0];
    }
  }

  /* ---------- boot & main loop ---------- */
  const shotMatch = /#shot([1-4])/.exec(location.hash || '');
  if (shotMatch) {
    setupShot(Number(shotMatch[1]));
  } else {
    loadGame();
    newDay(G.day, true);
    showBanner('LANTERN TIDE', 'How to play: hold SPACE to cast — press H for help');
  }
  syncButtons();
  window.LANTERN_TIDE = { state: G, version: '1.0.0' };

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (!G.paused && !G.frozen) update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
