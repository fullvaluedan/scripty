// Canvas 2D world shared by the 2D styles. A "look" object decides how every
// shape is painted (paper collage cut-outs vs cinematic painted light).
import { BEATS, beatAt, chunkInBeat, DURATION, FPS, clamp01, ease, easeOut, back, lerp, rand, CODE_LINES } from './script.js';
import { W, H, drawOverlay, drawCaption, signWord, emoji } from './ui.js';

export async function boot(look, theme) {
  await Promise.all(theme.fonts.map((f) => document.fonts.load(f, 'Ag🥞')));
  const out = document.getElementById('out'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const S = look; // shorthand

  // ---------- paint helpers ----------
  function paint(path, fill, o = {}) {
    ctx.save();
    ctx.beginPath(); path();
    if (S.sticker && o.sticker !== false) { ctx.lineJoin = 'round'; ctx.lineWidth = S.sticker; ctx.strokeStyle = S.stickerColor || '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; ctx.stroke(); ctx.shadowColor = 'transparent'; }
    if (S.shadow && o.shadow !== false) { ctx.shadowColor = S.shadow; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; }
    ctx.fillStyle = S.tint ? S.tint(fill) : fill; ctx.fill();
    ctx.shadowColor = 'transparent';
    if (S.ink && o.ink !== false) { ctx.lineJoin = 'round'; ctx.lineWidth = S.inkW || 3; ctx.strokeStyle = S.ink; ctx.stroke(); }
    if (S.rim && o.rim !== false) { ctx.save(); ctx.clip(); ctx.translate(-S.rimOffset, S.rimOffset * 0.4); ctx.beginPath(); path(); ctx.lineWidth = S.rimW || 6; ctx.strokeStyle = S.rim; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.restore(); }
    if (S.halftone && o.halftone !== false) { ctx.save(); ctx.clip(); ctx.fillStyle = S.halftonePattern; ctx.globalAlpha = 0.22; ctx.fill(); ctx.restore(); }
    ctx.restore();
  }
  const R = (x, y, w, h, r = 0) => () => ctx.roundRect(x, y, w, h, r);
  const C = (x, y, r) => () => ctx.arc(x, y, r, 0, Math.PI * 2);
  const E = (x, y, rx, ry, rot = 0) => () => ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  function line(x1, y1, x2, y2, w, color) {
    ctx.save(); ctx.lineCap = 'round';
    if (S.sticker) { ctx.lineWidth = w + S.sticker; ctx.strokeStyle = S.stickerColor || '#fff'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    if (S.ink) { ctx.lineWidth = w + (S.inkW || 3) * 2; ctx.strokeStyle = S.ink; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    ctx.lineWidth = w; ctx.strokeStyle = S.tint ? S.tint(color) : color; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (S.rim) { ctx.lineWidth = Math.max(2, w * 0.25); ctx.strokeStyle = S.rim; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(x1 - w * 0.3, y1); ctx.lineTo(x2 - w * 0.3, y2); ctx.stroke(); }
    ctx.restore();
  }
  if (S.halftone) {
    const c = document.createElement('canvas'); c.width = c.height = 10; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.beginPath(); g.arc(5, 5, 2.2, 0, 7); g.fill();
    S.halftonePattern = ctx.createPattern(c, 'repeat');
  }

  // ---------- characters ----------
  // pose angles: arms measured from straight down, positive = outward
  function person(x, y, s, kind, t, o = {}) {
    const P = { aL: 0.15, aR: 0.15, fL: 0, fR: 0, lL: 0, lR: 0, bob: 0, head: 0, sit: false };
    const sw = Math.sin(t * 7);
    switch (kind) {
      case 'walk': P.lL = sw * 0.5; P.lR = -sw * 0.5; P.aL = -sw * 0.4; P.aR = sw * 0.4; P.bob = Math.abs(Math.cos(t * 7)) * 6; break;
      case 'carry': case 'carryWalk': P.aL = -1.2; P.aR = 1.4; if (kind === 'carryWalk') { P.lL = sw * 0.5; P.lR = -sw * 0.5; P.bob = Math.abs(Math.cos(t * 7)) * 6; } break;
      case 'type': P.aL = -0.9 + Math.sin(t * 18) * 0.08; P.aR = 0.9 - Math.sin(t * 18) * 0.08; P.head = 0.08; break;
      case 'wave': P.aR = 2.6 + Math.sin(t * 9) * 0.35; break;
      case 'point': P.aR = 1.5; break;
      case 'shock': P.aL = 2.6; P.aR = 2.6; break;
      case 'shrug': P.aL = 1.0; P.aR = 1.0; P.fL = -1.2; P.fR = 1.2; P.head = 0.12; break;
      case 'think': P.aR = 2.4; P.fR = -2.0; P.head = -0.1; break;
      case 'cheer': P.aL = 2.7 + sw * 0.15; P.aR = 2.7 + sw * 0.15; P.bob = Math.abs(Math.sin(t * 6)) * 14; break;
      case 'sit': case 'sitEat': P.sit = true; if (kind === 'sitEat') { P.aR = 1.2 + Math.max(0, Math.sin(t * 4)) * 0.9; P.fR = 1.2; } break;
      case 'pull': P.aR = 2.2 - Math.max(0, Math.sin(t * 4.8)) * 1.4; break;
    }
    ctx.save(); ctx.translate(x, y - P.bob); ctx.scale(s * (o.flip ? -1 : 1), s);
    const skin = o.skin || S.skin, shirt = o.shirt || '#3b82f6', pants = o.pants || '#334155';
    const hipY = P.sit ? -130 : -170;
    // legs
    const leg = (dx, a) => {
      if (P.sit) { line(dx, hipY, dx + 85, hipY, 26, pants); line(dx + 85, hipY, dx + 85, hipY + 110, 24, pants); return; }
      line(dx, hipY, dx + Math.sin(a) * 160, hipY + Math.cos(a) * 165, 26, pants);
    };
    leg(-18, P.lL); leg(18, P.lR);
    // body
    paint(R(-48, hipY - 150, 96, 165, 34), shirt);
    if (o.apron) paint(R(-34, hipY - 70, 68, 90, 10), o.apron, { halftone: false });
    // arms (two segment)
    const arm = (side, a, f) => {
      const sx = side * 46, sy = hipY - 130;
      const ex = sx + side * Math.sin(a) * 75, ey = sy + Math.cos(a) * 75;
      const a2 = a + f * side * 0.3;
      const hx = ex + side * Math.sin(a + (f || 0)) * 70, hy = ey + Math.cos(a + (f || 0)) * 70;
      line(sx, sy, ex, ey, 22, shirt); line(ex, ey, hx, hy, 20, skin);
      return [hx, hy];
    };
    const hL = arm(-1, P.aL, P.fL), hR = arm(1, P.aR, P.fR);
    // head
    ctx.save(); ctx.translate(0, hipY - 200); ctx.rotate(P.head);
    paint(C(0, 0, 50), skin);
    if (o.hair) paint(() => ctx.ellipse(0, -22, 52, 32, 0, Math.PI, 0), o.hair, { halftone: false });
    if (o.hat) paint(R(-40, -72, 80, 36, 8), o.hat, { halftone: false });
    ctx.fillStyle = S.faceInk || '#111';
    ctx.beginPath(); ctx.arc(-17, 4, 6, 0, 7); ctx.arc(17, 4, 6, 0, 7); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = S.faceInk || '#111'; ctx.beginPath();
    if (kind === 'shock') { ctx.arc(0, 26, 9, 0, 7); } else ctx.arc(0, 18, 14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    // hands in world coords for props
    const fx = o.flip ? -s : s;
    return { hand: [x + hR[0] * fx, y - P.bob + hR[1] * s], handL: [x + hL[0] * fx, y - P.bob + hL[1] * s] };
  }

  function goose(x, y, s, t, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * (o.flip ? -1 : 1), s);
    const bob = Math.sin(t * 5) * 6;
    line(-14, -40, -18, 0, 8, '#f59e0b'); line(14, -40, 18, 0, 8, '#f59e0b');
    paint(E(0, -95, 95, 60), '#f8f8f4');
    paint(E(-90, -110, 30, 18, -0.4), '#f8f8f4');
    line(55, -120, 70 + bob * 0.3, -215, 30, '#f8f8f4');
    paint(C(72 + bob * 0.3, -230, 30), '#f8f8f4');
    paint(() => { ctx.moveTo(95 + bob * 0.3, -238); ctx.lineTo(140 + bob * 0.3, -228); ctx.lineTo(95 + bob * 0.3, -218); ctx.closePath(); }, '#f59e0b');
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(80 + bob * 0.3, -238, 5, 0, 7); ctx.fill();
    if (o.envelope) { ctx.save(); ctx.translate(150 + bob * 0.3, -226); ctx.rotate(-0.1); paint(R(0, -28, 86, 56, 4), '#fffdf2'); ctx.strokeStyle = '#999'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(43, 4); ctx.lineTo(86, -28); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }

  // ---------- props ----------
  function pancake(x, y, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    for (let i = 0; i < 3; i++) paint(E(0, -i * 16, 70, 20), '#e0a050');
    paint(E(0, -34, 50, 13), '#7a3e12', { halftone: false });
    paint(R(-14, -52, 28, 18, 4), '#fff3a8', { halftone: false });
    ctx.restore();
  }
  function waffle(x, y, s = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); paint(R(-62, -40, 124, 40, 8), '#d99a3e'); ctx.strokeStyle = '#a8681f'; ctx.lineWidth = 5; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 24, -38); ctx.lineTo(i * 24, -2); ctx.stroke(); } ctx.restore(); }
  function taco(x, y, s = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); paint(() => { ctx.arc(0, 0, 66, Math.PI, 0); ctx.closePath(); }, '#f2c14e'); paint(() => { ctx.ellipse(0, -44, 52, 14, 0, Math.PI, 0); }, '#4caf50'); ctx.restore(); }
  function plate(x, y, s = 1) { paint(E(x, y, 90 * s, 22 * s), '#ffffff'); }
  function desk(x, y) {
    line(x - 170, y - 150, x - 170, y, 14, S.wood); line(x + 170, y - 150, x + 170, y, 14, S.wood);
    paint(R(x - 200, y - 170, 400, 28, 6), S.wood);
  }
  function laptop(x, y, t) {
    paint(() => { ctx.moveTo(x - 110, y); ctx.lineTo(x + 110, y); ctx.lineTo(x + 90, y - 140); ctx.lineTo(x - 90, y - 140); ctx.closePath(); }, '#2b3240');
    ctx.save(); ctx.fillStyle = '#7dd3fc'; ctx.globalAlpha = 0.85;
    for (let i = 0; i < 5; i++) ctx.fillRect(x - 70 + (i % 2) * 14, y - 120 + i * 22, 60 + ((i * 37) % 70), 8);
    ctx.restore();
    paint(R(x - 130, y - 6, 260, 14, 4), '#9ca3af');
  }
  function slotMachine(x, y, t, spinning, seed) {
    paint(R(x - 140, y - 420, 280, 420, 26), S.slot || '#dc2626');
    paint(R(x - 150, y - 440, 300, 40, 14), '#f59e0b');
    paint(R(x - 110, y - 330, 220, 120, 12), '#fff');
    const icons = ['🐱', '🦖', '🎈', '🐙', '🚀', '🍩', '🌮', '🦆'];
    for (let i = 0; i < 3; i++) {
      const rx = x - 72 + i * 72;
      ctx.save(); ctx.beginPath(); ctx.rect(rx - 34, y - 326, 68, 112); ctx.clip();
      if (spinning[i]) { const off = (t * 900 + i * 40) % 80; for (let j = -1; j < 3; j++) emoji(ctx, icons[(Math.floor(t * 12) + j + i) % 8], rx, y - 270 + j * 80 - off + 40, 50); }
      else emoji(ctx, icons[Math.floor(rand(seed * 7 + i * 3 + 1) * 8)], rx, y - 270, 54);
      ctx.restore();
    }
    paint(R(x - 90, y - 170, 180, 60, 10), '#111', { halftone: false });
    ctx.save(); ctx.fillStyle = '#fbbf24'; ctx.font = theme.font(900, 30); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('JACKPOT?', x, y - 140); ctx.restore();
  }
  function lever(x, y, pull) { const a = -0.2 + pull * 1.4; const ex = x + 50 + Math.sin(a) * 20, ey = y - 330 + (1 - Math.cos(a)) * 0 + pull * 120 - 120; line(x + 140, y - 280, x + 180, y - 280, 14, '#9ca3af'); line(x + 180, y - 280, x + 180, ey, 12, '#9ca3af'); paint(C(x + 180, ey - 14, 24), '#111'); }
  function monitor(x, y, t) {
    line(x, y - 150, x, y, 18, '#4b5563'); paint(R(x - 70, y - 12, 140, 14, 4), '#4b5563');
    paint(R(x - 180, y - 380, 360, 240, 16), '#1f2937');
    paint(R(x - 164, y - 366, 328, 212, 8), '#0b1020', { halftone: false });
    ctx.save(); ctx.font = `600 22px ${theme.codeFont}`; ctx.textBaseline = 'middle';
    ['make({', '  pancake: 1,', '})', 'render() ✓'].forEach((l, i) => { ctx.fillStyle = i === 3 ? '#4ade80' : '#e2e8f0'; ctx.fillText(l, x - 140, y - 330 + i * 44); });
    ctx.restore();
  }
  function table(x, y) { line(x, y - 160, x, y, 16, '#64748b'); paint(E(x, y, 70, 14), '#64748b'); paint(E(x, y - 170, 190, 40), S.tableTop || '#f8fafc'); }
  function couch(x, y, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    paint(R(-200, -230, 400, 140, 30), S.couch); paint(R(-230, -130, 460, 110, 26), S.couch); paint(R(-250, -170, 60, 150, 24), S.couch); paint(R(190, -170, 60, 150, 24), S.couch);
    ctx.restore();
  }
  function sign(x, y, word, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    line(0, -200, 0, 0, 14, S.wood);
    paint(R(-170, -330, 340, 190, 12), S.signBg || '#1f2937');
    ctx.strokeStyle = S.signFrame || '#f59e0b'; ctx.lineWidth = 10; ctx.strokeRect(-160, -320, 320, 170);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = theme.font(900, 54); ctx.fillText(word, 0, -260); ctx.font = theme.font(700, 32); ctx.fillText('is served', 0, -195);
    ctx.restore();
  }
  function screens(t, lt, intro) {
    const ems = ['🥞', '🎬', '🔥', '✨', '▶️', '💻'];
    ems.forEach((e, i) => {
      const a = i / ems.length * Math.PI * 2 + t * 0.6; const sc = intro ? easeOut((lt - i * 0.1) / 0.4) : 1; if (sc <= 0) return;
      const x = W / 2 + Math.cos(a) * 250, y = 560 + Math.sin(a * 2) * 50 + Math.sin(a) * 30;
      ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.rotate(Math.sin(a) * 0.15);
      paint(R(-50, -85, 100, 170, 12), S.screenColors[i % S.screenColors.length]);
      emoji(ctx, e, 0, 0, 52); ctx.restore();
    });
  }
  function annotate(x, y, rx, ry, a, color) { // hand drawn circle
    if (!S.scribble || a <= 0) return;
    ctx.save(); ctx.strokeStyle = color || S.scribble; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath();
    const n = 60, end = Math.floor(n * clamp01(a) * 1.1);
    for (let i = 0; i <= end; i++) { const th = -1.2 + i / n * Math.PI * 2.15; const w = 1 + Math.sin(i * 0.7) * 0.03; const px = x + Math.cos(th) * rx * w, py = y + Math.sin(th) * ry * w; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore();
  }

  // ---------- scene per beat ----------
  const GY = 1010; // ground line
  const narr = { shirt: S.narrShirt, hair: S.hair, pants: '#1f2937' };
  function world(t) {
    const b = beatAt(t); const lt = t - b.start; const { k, u } = chunkInBeat(b, t); const n = b.name;
    S.background(ctx, t, n, lt);
    if (S.data) S.data(ctx, t, n, lt, k);
    if (S.parallax) S.parallax(ctx, t, n, lt);
    ctx.save();
    let z = 1 + lt * (S.push ?? 0.02), ox = 0, oy = 0;
    if (S.cut === 'caption') { // hard cut on every caption line: new framing, quick push
      const bi = Object.keys(BEATS).indexOf(n); const cs = Math.max(0, t - b.chunks[k].start);
      const F = [[1, 0, 0], [1.18, -50, -40], [0.95, 30, 20], [1.1, 60, -30]][(k + bi) % 4];
      z = F[0] * (1 + cs * 0.025); ox = F[1]; oy = F[2];
    }
    if (S.cut === 'pan') { z = 1.06; ox = 30 - lt * 14; } // slow lateral pan, no cuts
    ctx.translate(W / 2 + ox, 760 + oy); ctx.scale(z, z); ctx.translate(-W / 2, -760);
    if (['hook', 'loop', 'half', 'edit', 'cost', 'batch', 'viral', 'comments', 'cta'].includes(n)) {
      let p = 'type';
      if (n === 'loop') p = k === 0 ? 'point' : 'shrug';
      if (n === 'half') p = k === 0 ? 'think' : 'shrug';
      if (n === 'cost') p = k === 1 ? 'cheer' : 'shock';
      if (n === 'viral') p = k >= 4 ? 'cheer' : 'type';
      if (n === 'comments') p = 'shock';
      if (n === 'cta') p = 'wave';
      const px = n === 'edit' ? 500 : W / 2;
      if (n === 'edit') sign(220, GY + 20, signWord(t), 1.05);
      if (n === 'hook' || n === 'viral') screens(t, lt, n === 'hook');
      person(px, GY - 40, 1.05, p, t, narr);
      desk(px, GY); laptop(px, GY - 170, t);
      if (n === 'hook') annotate(px, GY - 240, 210, 150, (lt - 0.6) / 0.6);
    }
    if (n === 'diff') {
      slotMachine(200, GY, t, [true, true, true], 0); monitor(540, GY, t);
      person(W / 2, GY + 40, 0.8, 'shrug', t, narr);
    }
    if (n === 'slot') {
      const pullT = (lt % 1.1); const pull = pullT < 0.25 ? Math.sin(pullT / 0.25 * Math.PI) : 0; const spinning = [0, 1, 2].map((i) => pullT < 0.5 + i * 0.12);
      slotMachine(300, GY, t, spinning, Math.floor(lt / 1.1)); lever(300, GY, pull);
      person(575, GY, 1.0, k >= 1 ? 'shock' : 'point', t, { ...narr, flip: true });
      annotate(300, GY - 270, 140, 80, (lt - 0.4) / 0.6, S.bad);
    }
    if (n === 'code') {
      monitor(330, GY, t); person(590, GY, 0.95, 'cheer', t, { ...narr, flip: true });
      annotate(330, GY - 260, 210, 150, (lt - 0.2) / 0.6, S.good);
    }
    if (['order', 'waiterAI', 'waiterCode'].includes(n)) {
      person(120, GY - 20, 0.95, n === 'waiterCode' && lt > 1.0 ? 'sitEat' : (n === 'waiterAI' && k === 2 ? 'shock' : 'sit'), t, narr);
      table(330, GY);
      plate(330, GY - 175);
      if (n === 'waiterCode' && lt > 1.0) pancake(330, GY - 182, 0.9);
      if (n === 'waiterAI' || n === 'waiterCode') {
        const ai = n === 'waiterAI';
        const walk = easeOut(lt / (ai ? 0.8 : 0.7));
        const x = lerp(W + 160, 575, walk);
        const spin = ai && k > 0 ? clamp01(u / 0.25) : 1;
        ctx.save(); if (ai && k > 0 && spin < 1) { ctx.translate(x, 0); ctx.scale(Math.cos(spin * Math.PI * 2), 1); ctx.translate(-x, 0); }
        const h = person(x, GY, 1.0, walk < 1 ? 'carryWalk' : 'carry', t, { shirt: ai ? S.bad : S.good, apron: '#fff', hat: ai ? S.bad : S.good, hair: '#2b1d12', flip: true, skin: ai ? S.skin2 : S.skin3 });
        const [hx, hy] = h.hand;
        paint(E(hx - 10, hy, 90, 16), '#cbd5e1');
        if (ai) { if (k === 0) waffle(hx - 10, hy - 8, 0.9); if (k === 1 && spin > 0.5) taco(hx - 10, hy - 10, 0.8); if (k === 2 && spin > 0.5) goose(hx - 10, hy - 8, 0.45, t, { flip: true }); }
        else if (lt <= 1.0) pancake(hx - 10, hy - 10, 0.8);
        ctx.restore();
        ctx.save(); ctx.font = theme.font(900, 26); const tag = ai ? 'REGULAR AI' : 'CODE'; const tw = ctx.measureText(tag).width + 30;
        ctx.fillStyle = ai ? S.bad : S.good; ctx.beginPath(); ctx.roundRect(x - tw / 2, GY - 520, tw, 44, 10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tag, x, GY - 497); ctx.restore();
        if (!ai && k === 1) annotate(330, GY - 200, 130, 60, u / 0.5, S.good);
        if (ai && k === 2) annotate(hx - 10, hy - 60, 110, 110, u / 0.5, S.bad);
      }
    }
    if (n === 'goose') {
      couch(W / 2 - 40, GY, 1.1);
      goose(W / 2 - 80, GY - 120, 1.25, t, { envelope: k === 1 });
      if (k === 1) annotate(W / 2 + 120, GY - 400, 120, 80, u / 0.5);
    }
    if (n === 'kicker') {
      couch(190, GY, 0.62); goose(170, GY - 70, 0.7, t);
      table(530, GY); plate(530, GY - 175); pancake(530, GY - 182, 0.85);
      person(530, GY - 70, 0.8, k === 1 ? 'sitEat' : 'sit', t, narr);
      ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = S.dividerColor || 'rgba(0,0,0,0.25)'; ctx.fillRect(W / 2 - 3, 560, 6, 470); ctx.restore();
    }
    ctx.restore();
  }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    world(t);
    S.post?.(ctx, t);
    drawOverlay(ctx, theme, t);
    drawCaption(ctx, theme, t);
    S.postTop?.(ctx, t);
  }
  window.DURATION = DURATION; window.FPS = FPS;
  window.seek = (t) => { frame(t); return true; };
  window.READY = true;
  if (!new URLSearchParams(location.search).has('render')) {
    const t0 = performance.now();
    const loop = () => { frame(((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(loop); };
    loop();
  }
}
