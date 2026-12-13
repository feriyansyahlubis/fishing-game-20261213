// LANTERN TIDE — canvas art: sky palettes, pier, angler, fish and sea.
// Everything is drawn with paths and gradients; there are no image assets.
'use strict';
window.LT = window.LT || {};

LT.Art = (function () {
  const W = 1280, H = 480, SURFACE = 192;

  const PALETTES = {
    dusk:  { sky: ['#2b1b4d', '#7a2e5e', '#e2603f', '#ffb347'], sea: ['#14608a', '#0b3d63', '#062544'],
             sun: '#ffd23e', sunY: 150, stars: 0.25, lantern: 1, cloud: 'rgba(255,170,120,0.5)' },
    night: { sky: ['#050a24', '#0d1b45', '#1c3268', '#2c4a7c'], sea: ['#0a3d63', '#072a4a', '#041a33'],
             sun: '#f4f1d8', sunY: 74, stars: 1, lantern: 1.25, cloud: 'rgba(140,170,230,0.28)' },
    dawn:  { sky: ['#3a4a8c', '#b45a7c', '#ff9a62', '#ffd98a'], sea: ['#17779b', '#0d527a', '#083a5e'],
             sun: '#fff0b0', sunY: 146, stars: 0.1, lantern: 0.8, cloud: 'rgba(255,205,170,0.55)' },
    day:   { sky: ['#2f7fd0', '#57a8e8', '#9fd4f5', '#d8f2ff'], sea: ['#1b93b8', '#11719c', '#0a4d75'],
             sun: '#fff7c0', sunY: 66, stars: 0, lantern: 0.25, cloud: 'rgba(255,255,255,0.75)' },
  };

  function palette(phaseId) { return PALETTES[phaseId] || PALETTES.dusk; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Bold outlined text: readable even on a small contact-sheet thumbnail. */
  function bigText(ctx, text, x, y, size, fill, align, weight) {
    ctx.save();
    ctx.font = (weight || 900) + ' ' + size + 'px Verdana, Geneva, sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8,10,30,0.88)'; ctx.lineWidth = Math.max(3, size / 6);
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill || '#ffffff'; ctx.fillText(text, x, y);
    ctx.restore();
  }

  function panel(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(9,16,40,' + (alpha == null ? 0.92 : alpha) + ')'; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#ffc456'; ctx.lineWidth = 3; ctx.stroke();
    roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 11);
    ctx.strokeStyle = 'rgba(255,196,86,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  function drawSky(ctx, phaseId, t, weather) {
    const p = palette(phaseId);
    const g = ctx.createLinearGradient(0, 0, 0, SURFACE + 6);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.45, p.sky[1]);
    g.addColorStop(0.78, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, SURFACE + 6);

    if (p.stars > 0) {
      ctx.save();
      for (let i = 0; i < 110; i++) {
        const sx = hash(i) * W, sy = hash(i + 500) * 150;
        ctx.globalAlpha = p.stars * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i)));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, hash(i + 9) > 0.85 ? 2.6 : 1.6, 1.6);
      }
      ctx.restore();
    }

    /* Sun or moon with a soft halo, low over the water at dusk/dawn. */
    const sunX = phaseId === 'day' ? 1050 : 905;
    const halo = ctx.createRadialGradient(sunX, p.sunY, 4, sunX, p.sunY, 130);
    halo.addColorStop(0, 'rgba(255,220,130,0.75)'); halo.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = halo; ctx.fillRect(sunX - 140, p.sunY - 140, 280, 280);
    ctx.beginPath(); ctx.arc(sunX, p.sunY, phaseId === 'night' ? 26 : 34, 0, Math.PI * 2);
    ctx.fillStyle = p.sun; ctx.fill();
    if (phaseId === 'night') {
      ctx.beginPath(); ctx.arc(sunX - 13, p.sunY - 7, 22, 0, Math.PI * 2);
      ctx.fillStyle = p.sky[1]; ctx.fill();
    }

    /* Drifting clouds: three-lobed puffs. */
    ctx.fillStyle = p.cloud;
    for (let i = 0; i < 6; i++) {
      const cx = ((hash(i + 40) * 1500 + t * (6 + i * 2)) % 1500) - 110;
      const cy = 30 + hash(i + 80) * 82, s = 0.7 + hash(i + 3) * 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 38 * s, cy + 5 * s, 40 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 42 * s, cy + 4 * s, 44 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Distant headland + lighthouse on the right horizon. */
    ctx.fillStyle = 'rgba(24,26,64,0.85)';
    ctx.beginPath();
    ctx.moveTo(1010, SURFACE); ctx.quadraticCurveTo(1120, 118, 1210, 140);
    ctx.quadraticCurveTo(1260, 152, 1280, 146); ctx.lineTo(1280, SURFACE); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e2d0'; ctx.fillRect(1168, 92, 17, 52);
    ctx.fillStyle = '#c73e3a'; ctx.fillRect(1168, 104, 17, 9); ctx.fillRect(1168, 124, 17, 9);
    ctx.fillStyle = '#2b2440'; ctx.beginPath();
    ctx.moveTo(1163, 92); ctx.lineTo(1176, 76); ctx.lineTo(1190, 92); ctx.closePath(); ctx.fill();
    if (p.lantern > 0.5) {
      const sweep = 0.5 + 0.5 * Math.sin(t * 0.55);
      const beam = ctx.createLinearGradient(1176, 88, 880, 130);
      beam.addColorStop(0, 'rgba(255,240,170,' + (0.35 * sweep) + ')');
      beam.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(1176, 84); ctx.lineTo(880, 112); ctx.lineTo(880, 158); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(1176, 88, 6, 0, Math.PI * 2); ctx.fillStyle = '#ffe98a'; ctx.fill();
    }

    /* Gulls: little two-arc birds. */
    ctx.strokeStyle = 'rgba(20,20,50,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const gx = ((hash(i + 200) * 1400 + t * (16 + i * 5)) % 1450) - 80;
      const gy = 52 + hash(i + 210) * 60 + Math.sin(t * 2 + i * 2) * 5;
      const flap = Math.sin(t * 7 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(gx - 13, gy + flap); ctx.quadraticCurveTo(gx - 4, gy - 6, gx, gy);
      ctx.quadraticCurveTo(gx + 4, gy - 6, gx + 13, gy + flap); ctx.stroke();
    }

    if (weather && weather.rain) drawRain(ctx, t);
  }

  function drawRain(ctx, t) {
    ctx.save();
    ctx.strokeStyle = 'rgba(190,225,255,0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = (hash(i + 900) * 1400 + t * 190) % 1400 - 60;
      const ry = (hash(i + 950) * 520 + t * 620) % 520 - 20;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke(); ctx.restore();
  }

  function drawSea(ctx, phaseId, t) {
    const p = palette(phaseId);
    const g = ctx.createLinearGradient(0, SURFACE, 0, H);
    g.addColorStop(0, p.sea[0]); g.addColorStop(0.5, p.sea[1]); g.addColorStop(1, p.sea[2]);
    ctx.fillStyle = g; ctx.fillRect(0, SURFACE, W, H - SURFACE);

    /* Depth-zone tints and dashed boundaries. */
    for (const z of LT.ZONES) {
      ctx.fillStyle = z.tint; ctx.fillRect(0, z.y0, W, z.y1 - z.y0);
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(190,235,255,0.4)'; ctx.lineWidth = 1.6; ctx.setLineDash([9, 8]);
    for (let i = 1; i < LT.ZONES.length; i++) {
      ctx.beginPath(); ctx.moveTo(330, LT.ZONES[i].y0); ctx.lineTo(W, LT.ZONES[i].y0); ctx.stroke();
    }
    ctx.restore();

    /* God-rays slanting down from the surface. */
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const rx = 430 + i * 190 + Math.sin(t * 0.4 + i) * 16;
      const grad = ctx.createLinearGradient(rx, SURFACE, rx - 90, H);
      grad.addColorStop(0, 'rgba(160,225,255,0.13)'); grad.addColorStop(1, 'rgba(160,225,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rx, SURFACE); ctx.lineTo(rx + 54, SURFACE);
      ctx.lineTo(rx - 40, H); ctx.lineTo(rx - 130, H); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    /* Sun glitter path on the surface. */
    ctx.save();
    for (let i = 0; i < 46; i++) {
      const gx = 790 + hash(i + 300) * 260 + Math.sin(t * 2.2 + i * 1.3) * 9;
      const gy = SURFACE + 4 + hash(i + 340) * 26;
      ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 3 + i * 2.1));
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(gx, gy, 9 + hash(i) * 16, 2.4);
    }
    ctx.restore();

    /* Seabed, rocks, seaweed and coral. */
    ctx.fillStyle = '#0a2e4a';
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 64) ctx.lineTo(x, 462 + Math.sin(x * 0.011) * 7 + hash(x) * 5);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const rx = 380 + hash(i + 60) * 860, ry = 464 + hash(i + 70) * 8, rs = 16 + hash(i + 71) * 30;
      ctx.fillStyle = i % 2 ? '#123c5c' : '#0e3352';
      ctx.beginPath(); ctx.ellipse(rx, ry, rs, rs * 0.45, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const wx = 350 + hash(i + 120) * 900, wh = 34 + hash(i + 130) * 52;
      ctx.strokeStyle = i % 3 ? 'rgba(46,190,140,0.8)' : 'rgba(255,120,140,0.75)';
      ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(wx, 472);
      ctx.quadraticCurveTo(wx + Math.sin(t * 1.6 + i) * 9, 472 - wh * 0.6,
        wx + Math.sin(t * 1.6 + i + 0.8) * 14, 472 - wh);
      ctx.stroke();
    }

    /* Ambient rising bubbles. */
    ctx.save(); ctx.strokeStyle = 'rgba(200,240,255,0.55)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 26; i++) {
      const bx = 360 + hash(i + 400) * 900;
      const by = H - ((hash(i + 440) * 320 + t * (14 + hash(i) * 20)) % 310);
      ctx.beginPath(); ctx.arc(bx + Math.sin(t * 2 + i) * 3, by, 1.8 + hash(i + 4) * 2.6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    /* Animated surface wave line with foam caps. */
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = SURFACE + Math.sin(x * 0.02 + t * 2.4) * 3 + Math.sin(x * 0.045 - t * 3.4) * 1.8;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(220,250,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.lineTo(W, SURFACE + 14); ctx.lineTo(0, SURFACE + 14); ctx.closePath();
    ctx.fillStyle = 'rgba(160,230,255,0.20)'; ctx.fill();
  }

  function lanternGlow(ctx, x, y, radius, strength, t) {
    if (strength <= 0.03) return;
    const flicker = 0.92 + 0.08 * Math.sin(t * 11 + x);
    const g = ctx.createRadialGradient(x, y, 2, x, y, radius * flicker);
    g.addColorStop(0, 'rgba(255,205,90,' + (0.55 * strength) + ')');
    g.addColorStop(0.4, 'rgba(255,160,60,' + (0.22 * strength) + ')');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /* Pier deck, posts, crates, bucket and two lantern posts. Deck top y=172. */
  function drawPier(ctx, phaseId, t) {
    const p = palette(phaseId);
    ctx.fillStyle = '#4a2f1d';
    for (const px of [26, 118, 210, 302]) ctx.fillRect(px, 184, 17, 296);
    ctx.fillStyle = 'rgba(20,60,90,0.55)';
    for (const px of [26, 118, 210, 302]) ctx.fillRect(px, SURFACE, 17, 302);
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, 276); ctx.lineTo(310, 356); ctx.moveTo(310, 276); ctx.lineTo(30, 356); ctx.stroke();
    ctx.restore();

    /* Deck planks with warm top light. */
    for (let x = 0; x < 338; x += 34) {
      ctx.fillStyle = (x / 34) % 2 ? '#7a4b28' : '#8a5730';
      ctx.fillRect(x, 172, 32, 14);
      ctx.fillStyle = 'rgba(255,205,140,0.5)'; ctx.fillRect(x, 172, 32, 3);
    }
    ctx.fillStyle = '#5d3a1f'; ctx.fillRect(0, 186, 338, 7);

    /* Crates + bucket of bait. */
    ctx.fillStyle = '#96683a'; ctx.fillRect(24, 134, 42, 38); ctx.fillRect(34, 102, 36, 34);
    ctx.strokeStyle = '#5d3a1f'; ctx.lineWidth = 3;
    ctx.strokeRect(24, 134, 42, 38); ctx.strokeRect(34, 102, 36, 34);
    ctx.beginPath(); ctx.moveTo(24, 134); ctx.lineTo(66, 172); ctx.moveTo(66, 134); ctx.lineTo(24, 172); ctx.stroke();
    ctx.fillStyle = '#38618c';
    ctx.beginPath(); ctx.moveTo(268, 148); ctx.lineTo(300, 148); ctx.lineTo(295, 172); ctx.lineTo(273, 172); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bfe9ff'; ctx.beginPath(); ctx.ellipse(284, 148, 16, 4, 0, 0, Math.PI * 2); ctx.fill();

    /* Lantern posts with hanging paper lanterns. */
    for (const lx of [92, 322]) {
      ctx.fillStyle = '#3a2413'; ctx.fillRect(lx - 4, 78, 8, 94);
      ctx.fillRect(lx - 4, 78, lx === 92 ? 30 : -26, 6);
      const hx = lx + (lx === 92 ? 24 : -22), hy = 102;
      ctx.strokeStyle = '#2b1a0c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, 82); ctx.lineTo(hx, hy - 15); ctx.stroke();
      lanternGlow(ctx, hx, hy, 86, p.lantern, t);
      ctx.beginPath(); ctx.ellipse(hx, hy, 15, 17, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.lantern > 0.4 ? '#ffca6a' : '#e8dcc0'; ctx.fill();
      ctx.strokeStyle = '#c73e3a'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx - 15, hy - 6); ctx.lineTo(hx + 15, hy - 6);
      ctx.moveTo(hx - 15, hy + 6); ctx.lineTo(hx + 15, hy + 6); ctx.stroke();
      ctx.fillStyle = '#c73e3a'; ctx.fillRect(hx - 5, hy - 20, 10, 5); ctx.fillRect(hx - 5, hy + 15, 10, 5);
    }
  }

  /* The angler: oilskin coat, wide hat, bent rod. Returns rod tip + hands.
     rodAngle in radians above horizontal, bend 0..1 pulls the tip down/back. */
  function drawAngler(ctx, t, rodAngle, bend, phaseId) {
    const feetX = 196, deckY = 172;
    const bob = Math.sin(t * 1.8) * 1.6;
    const hipY = deckY - 46 + bob, shoulderY = deckY - 82 + bob, headY = deckY - 100 + bob;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(feetX + 6, deckY + 3, 40, 6, 0, 0, Math.PI * 2); ctx.fill();

    /* Legs + boots. */
    ctx.strokeStyle = '#26324e'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(feetX, hipY); ctx.lineTo(feetX - 16, deckY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(feetX + 4, hipY); ctx.lineTo(feetX + 24, deckY - 8); ctx.stroke();
    ctx.fillStyle = '#191919';
    ctx.fillRect(feetX - 28, deckY - 9, 24, 9); ctx.fillRect(feetX + 14, deckY - 9, 26, 9);

    /* Coat: teal oilskin with a warm scarf. */
    ctx.fillStyle = '#14635e';
    ctx.beginPath();
    ctx.moveTo(feetX - 17, hipY + 16); ctx.quadraticCurveTo(feetX - 20, shoulderY, feetX - 8, shoulderY - 8);
    ctx.lineTo(feetX + 16, shoulderY - 6); ctx.quadraticCurveTo(feetX + 24, hipY, feetX + 19, hipY + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0d4a46'; ctx.fillRect(feetX - 17, hipY + 8, 37, 7);
    ctx.fillStyle = '#ffc456'; ctx.fillRect(feetX - 3, hipY + 7, 9, 9);
    ctx.strokeStyle = '#e2603f'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(feetX - 8, shoulderY - 4); ctx.quadraticCurveTo(feetX + 6, shoulderY + 6, feetX + 14, shoulderY - 3); ctx.stroke();

    /* Head + wide-brim hat. */
    ctx.beginPath(); ctx.arc(feetX + 4, headY, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#f2b98a'; ctx.fill();
    ctx.fillStyle = '#5d3a1f';
    ctx.beginPath(); ctx.ellipse(feetX + 4, headY - 9, 27, 6.5, -0.06, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(feetX + 3, headY - 15, 15, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c73e3a'; ctx.fillRect(feetX - 12, headY - 16, 30, 5);
    ctx.fillStyle = '#20242e';
    ctx.beginPath(); ctx.arc(feetX + 13, headY + 1, 2.2, 0, Math.PI * 2); ctx.fill();

    /* Arms reaching to the rod handle, then the rod itself (quadratic bend). */
    const handX = feetX + 34, handY = shoulderY + 22;
    ctx.strokeStyle = '#14635e'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(feetX + 10, shoulderY + 6); ctx.quadraticCurveTo(feetX + 30, shoulderY + 20, handX, handY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(feetX + 2, shoulderY + 12); ctx.quadraticCurveTo(feetX + 22, shoulderY + 34, handX - 12, handY + 12); ctx.stroke();
    ctx.fillStyle = '#f2b98a';
    ctx.beginPath(); ctx.arc(handX, handY, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(handX - 12, handY + 12, 6, 0, Math.PI * 2); ctx.fill();

    const rodLen = 168;
    const tipX = handX + Math.cos(rodAngle) * rodLen - bend * 34;
    const tipY = handY - Math.sin(rodAngle) * rodLen + bend * 40;
    const midX = handX + Math.cos(rodAngle) * rodLen * 0.55;
    const midY = handY - Math.sin(rodAngle) * rodLen * 0.55 + bend * 12;
    ctx.strokeStyle = '#7a4b28'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(handX - 26, handY + 20); ctx.lineTo(handX + 8, handY - 3); ctx.stroke();
    ctx.strokeStyle = '#a86a34'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(handX, handY); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
    /* Reel drum. */
    ctx.beginPath(); ctx.arc(handX - 4, handY + 13, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#c9a227'; ctx.fill(); ctx.strokeStyle = '#6e5510'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    return { tipX, tipY, handX, handY };
  }

  /* One fish. dir = +1 faces right. scale multiplies the species length.
     opts: {alpha, silhouette, glow, hookMouth} */
  function drawFish(ctx, sp, x, y, dir, scale, t, seedPhase, opts) {
    opts = opts || {};
    const len = sp.len * (scale || 1);
    const wag = Math.sin(t * 7 + (seedPhase || 0)) * 0.16;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(wag * 0.35 + (opts.tilt || 0));
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    const sil = opts.silhouetteColor || 'rgba(8,26,52,0.88)';
    const body = opts.silhouette ? sil : sp.body;
    const belly = opts.silhouette ? sil : sp.belly;
    const fin = opts.silhouette ? sil : sp.fin;

    if (opts.glow || sp.legend) lanternGlow(ctx, 0, 0, len * 0.95, 0.8, t);

    if (sp.eel) {
      ctx.strokeStyle = body; ctx.lineCap = 'round';
      for (let i = 9; i >= 0; i--) {
        const ex = -len * 0.5 + (i / 9) * len;
        const ey = Math.sin(t * 5 + (seedPhase || 0) - i * 0.85) * len * 0.085;
        ctx.lineWidth = len * 0.16 * (0.35 + 0.65 * Math.sin(Math.PI * (i + 1) / 11));
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + len * 0.12, ey); ctx.stroke();
      }
      ctx.fillStyle = '#bfe9ff';
      for (let i = 0; i < 6; i++) {
        const ex = -len * 0.38 + i * len * 0.15;
        const ey = Math.sin(t * 5 + (seedPhase || 0) - (i + 2) * 0.85) * len * 0.085;
        ctx.beginPath(); ctx.arc(ex, ey, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    } else if (sp.flat) {
      const flap = Math.sin(t * 4.4 + (seedPhase || 0)) * len * 0.13;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, 0);
      ctx.quadraticCurveTo(len * 0.05, -len * 0.34 - flap, -len * 0.42, -len * 0.1);
      ctx.quadraticCurveTo(-len * 0.1, len * 0.06, len * 0.1, len * 0.1);
      ctx.quadraticCurveTo(len * 0.34, len * 0.16, len * 0.52, 0);
      ctx.fill();
      ctx.strokeStyle = fin; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-len * 0.4, 0);
      ctx.quadraticCurveTo(-len * 0.75, wag * len * 0.5, -len * 1.0, wag * len); ctx.stroke();
      if (!opts.silhouette) {
        ctx.fillStyle = belly;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          ctx.arc(-len * 0.25 + hash(i + 7) * len * 0.55, -len * 0.1 + hash(i + 17) * len * 0.16, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      const hgt = len * 0.34;
      /* Tail fin, wagging. */
      ctx.fillStyle = fin;
      ctx.save(); ctx.translate(-len * 0.44, 0); ctx.rotate(wag * 1.7);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-len * 0.3, -hgt * 0.72); ctx.lineTo(-len * 0.22, 0);
      ctx.lineTo(-len * 0.3, hgt * 0.72); ctx.closePath(); ctx.fill();
      ctx.restore();
      /* Dorsal + pectoral fins. */
      ctx.beginPath();
      ctx.moveTo(-len * 0.12, -hgt * 0.42); ctx.quadraticCurveTo(len * 0.05, -hgt * 0.95, len * 0.24, -hgt * 0.4);
      ctx.closePath(); ctx.fill();
      /* Body. */
      const grad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
      grad.addColorStop(0, body); grad.addColorStop(0.62, body); grad.addColorStop(1, belly);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(len * 0.52, 0);
      ctx.quadraticCurveTo(len * 0.28, -hgt * 0.58, -len * 0.08, -hgt * 0.5);
      ctx.quadraticCurveTo(-len * 0.42, -hgt * 0.34, -len * 0.48, 0);
      ctx.quadraticCurveTo(-len * 0.42, hgt * 0.34, -len * 0.08, hgt * 0.5);
      ctx.quadraticCurveTo(len * 0.28, hgt * 0.58, len * 0.52, 0);
      ctx.fill();
      /* Pattern, clipped to the body. */
      if (!opts.silhouette && sp.pattern !== 'none') {
        ctx.save(); ctx.clip();
        if (sp.pattern === 'stripe') {
          ctx.fillStyle = fin; ctx.globalAlpha *= 0.85;
          ctx.fillRect(-len * 0.5, -hgt * 0.13, len, hgt * 0.26);
        } else if (sp.pattern === 'bars') {
          ctx.fillStyle = fin; ctx.globalAlpha *= 0.8;
          for (let i = 0; i < 4; i++) ctx.fillRect(-len * 0.34 + i * len * 0.19, -hgt * 0.6, len * 0.085, hgt * 1.2);
        } else if (sp.pattern === 'spots' || sp.pattern === 'blotch') {
          ctx.fillStyle = sp.pattern === 'spots' ? belly : fin; ctx.globalAlpha *= 0.85;
          const n = sp.pattern === 'spots' ? 12 : 7;
          for (let i = 0; i < n; i++) {
            ctx.beginPath();
            ctx.arc(-len * 0.4 + hash(i * 3 + len) * len * 0.78,
              -hgt * 0.36 + hash(i * 5 + len) * hgt * 0.66,
              (sp.pattern === 'spots' ? 3.2 : 7) * (scale || 1), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (sp.pattern === 'glow') {
          ctx.fillStyle = '#fff6c8';
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.arc(-len * 0.36 + i * len * 0.15, Math.sin(i * 1.9) * hgt * 0.18, 3.6 * (scale || 1), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      /* Pectoral fin + gill curve. */
      ctx.fillStyle = fin;
      ctx.save(); ctx.translate(len * 0.14, hgt * 0.16); ctx.rotate(0.6 + wag);
      ctx.beginPath(); ctx.ellipse(0, len * 0.07, len * 0.05, len * 0.11, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(len * 0.3, 0, hgt * 0.42, -1.1, 1.1); ctx.stroke();
    }

    /* Eye + mouth (the hook point is the mouth). */
    if (!opts.silhouette) {
      ctx.beginPath(); ctx.arc(len * 0.36, -len * 0.055, Math.max(3, len * 0.045), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.beginPath(); ctx.arc(len * 0.375, -len * 0.055, Math.max(1.8, len * 0.026), 0, Math.PI * 2);
      ctx.fillStyle = '#14202e'; ctx.fill();
    }
    ctx.restore();
    return { mouthX: x + dir * len * 0.52, mouthY: y };
  }

  function drawLure(ctx, x, y, t, lureLevel, hooked) {
    lanternGlow(ctx, x, y, 26 + lureLevel * 7, 0.55 + lureLevel * 0.1, t);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 3.2) * 0.35);
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = ['#e8dcc0', '#aef29a', '#ffd23e', '#c77dff', '#fff3c4'][clamp(lureLevel, 0, 4)];
    ctx.fill(); ctx.strokeStyle = '#7a4b28'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(4, -1.5, 2, 0, Math.PI * 2); ctx.fillStyle = '#14202e'; ctx.fill();
    ctx.strokeStyle = '#d7dee8'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 3); ctx.quadraticCurveTo(-15, 12, -7, 15); ctx.stroke();
    ctx.restore();
    if (hooked) bigText(ctx, '!', x, y - 34, 44, '#ffd23e', 'center');
  }

  /* Sagging fishing line from rod tip to a point; tension straightens it.
     Drawn twice — a dark outline under a bright core — so the line stays
     readable against sky, sun glitter and a golden legendary alike. At
     high tension the whole line hums with a visible vibration. */
  function drawLine(ctx, tip, x, y, tension, t) {
    const sag = lerp(46, 4, clamp(tension || 0, 0, 1));
    const hum = tension > 0.55 ? Math.sin((t || 0) * 46) * (tension - 0.55) * 7 : 0;
    const midX = (tip.tipX + x) / 2, midY = Math.max(tip.tipY, y) + sag * 0.4 + hum;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(10,16,40,0.75)'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo(midX, midY, x, y); ctx.stroke();
    ctx.strokeStyle = tension > 0.72 ? '#ffd9d2' : 'rgba(245,250,255,0.96)';
    ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo(midX, midY, x, y); ctx.stroke();
    /* Hook glint at the mouth end of the line. */
    ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(x - 3, y + 5, 5, Math.PI * 0.15, Math.PI * 1.25); ctx.stroke();
    ctx.restore();
  }

  function vignette(ctx) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,4,18,0.42)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  return {
    W, H, SURFACE, palette, lerp, clamp, hash, roundRect, bigText, panel,
    drawSky, drawSea, drawPier, drawAngler, drawFish, drawLure, drawLine,
    lanternGlow, vignette,
  };
})();
