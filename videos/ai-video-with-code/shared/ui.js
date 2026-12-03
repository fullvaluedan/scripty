// 2D overlay: labels, panels, code editor, charts, captions.
// Every style calls drawOverlay(ctx, theme, t) after its world is drawn.
import {
  BEATS, beatAt, captionAt, chunkInBeat, clamp01, ease, easeOut, back, lerp, rand,
  EDIT, CODE_LINES,
} from './script.js';

export const W = 720, H = 1280;
const EMOJI = '"Noto Color Emoji"';

// ---------- primitives ----------
export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, th, x, y, w, h, opt = {}) {
  ctx.save();
  const fill = opt.fill || th.panel;
  const stroke = opt.stroke || th.panelStroke;
  if (th.panelStyle === 'pixel') {
    ctx.fillStyle = '#000'; ctx.fillRect(x + 6, y + 6, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  } else if (th.panelStyle === 'paper') {
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate((opt.tilt ?? -0.012));
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
    ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    // tape
    ctx.fillStyle = 'rgba(255,240,180,0.75)';
    ctx.save(); ctx.rotate(-0.2); ctx.fillRect(-w / 2 - 8, -h / 2 - 6, 70, 22); ctx.restore();
  } else if (th.panelStyle === 'chunky') {
    rr(ctx, x, y + 8, w, h, th.radius); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    rr(ctx, x, y, w, h, th.radius); ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = stroke; ctx.stroke();
  } else if (th.panelStyle === 'glass') {
    rr(ctx, x, y, w, h, th.radius); ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke();
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    rr(ctx, x, y, w, h, th.radius); ctx.fillStyle = fill; ctx.fill();
    ctx.shadowColor = 'transparent';
    if (stroke) { ctx.lineWidth = 3; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  ctx.restore();
}

export function txt(ctx, th, s, x, y, size, color, opt = {}) {
  ctx.save();
  const weight = opt.weight ?? 800;
  ctx.font = opt.font || th.font(weight, size);
  ctx.textAlign = opt.align || 'center';
  ctx.textBaseline = 'middle';
  if (opt.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = opt.stroke; ctx.strokeStyle = opt.strokeColor || '#000'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  ctx.restore();
}

export function emoji(ctx, ch, x, y, size) {
  ctx.save();
  ctx.font = `${size}px ${EMOJI}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(ch, x, y);
  ctx.restore();
}

function pop(ctx, x, y, a, fn) { // scale-in around a point
  if (a <= 0) return;
  ctx.save(); ctx.translate(x, y); const s = back(a); ctx.scale(s, s); ctx.globalAlpha = clamp01(a * 2); fn(); ctx.restore();
}

function label(ctx, th, s, x, y, color, size = 34, a = 1) {
  pop(ctx, x, y, a, () => {
    ctx.font = th.font(900, size);
    const w = ctx.measureText(s).width + 44, h = size + 26;
    panel(ctx, th, -w / 2, -h / 2, w, h, { fill: color, stroke: th.labelStroke });
    txt(ctx, th, s, 0, 2, size, th.labelInk || '#fff', { weight: 900 });
  });
}

function stamp(ctx, th, s, x, y, color, a, rot = -0.15, size = 44) {
  if (a <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const k = lerp(2.2, 1, easeOut(a)); ctx.scale(k, k); ctx.globalAlpha = clamp01(a * 3);
  ctx.font = th.font(900, size);
  const w = ctx.measureText(s).width + 40, h = size + 24;
  ctx.lineWidth = 6; ctx.strokeStyle = color; rr(ctx, -w / 2, -h / 2, w, h, 10); ctx.stroke();
  txt(ctx, th, s, 0, 2, size, color, { weight: 900 });
  ctx.restore();
}

// ---------- code editor ----------
export function codeWord(t) {
  const b = BEATS.edit; const { k, u } = chunkInBeat(b, t);
  if (t < b.start) return EDIT.before;
  if (k === 0) return EDIT.before;
  if (k === 1) { // delete then type
    const del = EDIT.before.length, add = EDIT.after.length;
    const steps = Math.floor(u * 1.25 * (del + add));
    if (steps < del) return EDIT.before.slice(0, del - steps);
    return EDIT.after.slice(0, Math.min(add, steps - del));
  }
  return EDIT.after;
}
// what the rendered video shows (updates the moment the line is complete)
export function signWord(t) {
  return codeWord(t) === EDIT.after ? EDIT.after : EDIT.before;
}

function codePanel(ctx, th, x, y, w, t, opt = {}) {
  const lines = CODE_LINES(opt.word ?? EDIT.before);
  const lh = opt.lh || 38, pad = 22, h = lines.length * lh + pad * 2 + 34;
  panel(ctx, th, x, y, w, h, { fill: th.codeBg, stroke: th.codeStroke });
  // window dots
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 24 + i * 22, y + 20, 7, 0, 7); ctx.fill(); });
  txt(ctx, th, 'video.js', x + w - 20, y + 20, 18, th.codeDim, { align: 'right', font: `500 18px ${th.codeFont}` });
  lines.forEach((ln, i) => {
    const ly = y + 34 + pad + i * lh + lh / 2;
    if (opt.hl === i) { ctx.fillStyle = th.codeHl; ctx.fillRect(x + 6, ly - lh / 2 + 2, w - 12, lh - 4); }
    ctx.font = `500 ${opt.fs || 24}px ${th.codeFont}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = th.codeDim; ctx.fillText(String(i + 1).padStart(2, ' '), x + 12, ly);
    // simple syntax colours: strings
    let cx = x + 56;
    const parts = ln.split(/("[^"]*"?)/);
    for (const p of parts) {
      ctx.fillStyle = p.startsWith('"') ? th.codeStr : th.codeInk;
      ctx.fillText(p, cx, ly); cx += ctx.measureText(p).width;
    }
    if (opt.cursorLine === i && Math.floor(t * 3) % 2 === 0) { ctx.fillStyle = th.codeInk; ctx.fillRect(opt.cursorX ?? cx - 22, ly - 14, 3, 28); }
    if (opt.ticks && i !== opt.hl) { const a = clamp01((opt.ticks - i * 0.08) * 3); if (a > 0) { ctx.globalAlpha = a; txt(ctx, th, '✓ same', x + w - 20, ly, 18, th.good, { align: 'right', font: `700 18px ${th.codeFont}` }); ctx.globalAlpha = 1; } }
  });
  return h;
}

// ---------- the "viral secret" open loop badge ----------
function secretBadge(ctx, th, t) {
  const L = BEATS.loop, V = BEATS.viral;
  if (t < L.start + 0.3 || t > V.start + 2.2) return;
  const intro = clamp01((t - L.start - 0.3) / 0.5);
  const toCorner = ease((t - L.end + 0.6) / 0.7);
  const out = ease((t - V.start) / 0.8);
  let x = lerp(W / 2, W - 84, toCorner), y = lerp(300, 66, toCorner), s = lerp(1.6, 0.72, toCorner);
  x = lerp(x, W / 2, out); y = lerp(y, 260, out); s = lerp(s, 1.7, out);
  ctx.save(); ctx.translate(x, y); ctx.scale(s * back(intro), s * back(intro));
  ctx.globalAlpha = 1 - clamp01((t - V.start - 1.6) / 0.6);
  panel(ctx, th, -70, -56, 140, 112, { fill: th.secretBg, stroke: th.accent });
  const open = out > 0.3;
  emoji(ctx, open ? '🔓' : '🔒', 0, -14, 40);
  txt(ctx, th, open ? 'UNLOCKED' : 'WHY VIRAL?', 0, 32, 17, th.secretInk, { weight: 900 });
  ctx.restore();
}

// ---------- captions ----------
export function drawCaption(ctx, th, t) {
  const c = captionAt(t); if (!c) return;
  const C = th.caption;
  const age = t - c.start;
  const ws = (C.upper ? c.text.toUpperCase() : c.text).split(' ');
  const idx = Math.min(ws.length - 1, Math.floor(clamp01(age / (c.end - c.start)) * ws.length));
  ctx.save();
  ctx.font = C.font;
  const maxW = W - 90;
  // wrap
  const rows = []; let row = [];
  for (let i = 0; i < ws.length; i++) {
    const test = [...row, ws[i]].join(' ');
    if (ctx.measureText(test).width > maxW && row.length) { rows.push(row); row = []; }
    row.push(ws[i]);
  }
  rows.push(row);
  const lh = C.size * 1.22;
  let wi = 0;
  const appear = C.pop ? back(clamp01(age / 0.18)) : 1;
  const cy = c.beat === 'edit' && C.yEdit ? C.yEdit : C.y;
  ctx.translate(W / 2, cy); ctx.scale(appear, appear);
  if (C.rotate) ctx.rotate(C.rotate);
  ctx.globalAlpha = C.fade ? clamp01(age / 0.25) : 1;
  rows.forEach((r, ri) => {
    const line = r.join(' ');
    const lw = ctx.measureText(line).width;
    const y = (ri - (rows.length - 1) / 2) * lh;
    if (C.box) { ctx.fillStyle = C.box; const p = 14; ctx.fillRect(-lw / 2 - p, y - lh / 2 + 2, lw + p * 2, lh - 4); }
    let x = -lw / 2;
    for (const w of r) {
      const ww = ctx.measureText(w + ' ').width;
      const cur = wi === idx && C.hl;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      if (C.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = C.stroke; ctx.strokeStyle = C.strokeColor; ctx.strokeText(w, x, y); }
      if (C.shadow) { ctx.shadowColor = C.shadow; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; }
      ctx.fillStyle = cur ? C.hl : C.fill;
      ctx.fillText(w, x, y);
      ctx.shadowColor = 'transparent';
      x += ww; wi++;
    }
  });
  ctx.restore();
}

// ---------- per beat overlays ----------
const ICONS = ['🐱', '🛹', '🦖', '🌮', '🎈', '🐙', '🚀', '🍩', '🦆'];

export function drawOverlay(ctx, th, t, opt = {}) {
  const b = beatAt(t); const lt = t - b.start; const { k, u } = chunkInBeat(b, t);
  const top = th.topY ?? 150;
  ctx.save();
  switch (b.name) {
    case 'hook': {
      pop(ctx, W / 2, top + 10, lt / 0.5, () => {
        txt(ctx, th, th.hookA || 'AI VIDEOS', 0, -30, 70, th.titleInk, { weight: 900, stroke: th.titleStroke, strokeColor: th.titleStrokeColor });
      });
      label(ctx, th, '</>  MADE WITH CODE', W / 2, top + 80, th.accent, 34, (lt - 0.5) / 0.4);
      break;
    }
    case 'loop': {
      label(ctx, th, 'WHY DO THEY GO VIRAL?', W / 2, top - 10, th.accent2 || th.bad, 32, lt / 0.4);
      if (k === 1) txt(ctx, th, 'answer at the end', W / 2, top + 52, 26, th.titleInk, { weight: 700, stroke: th.titleStroke ? 6 : 0, strokeColor: th.titleStrokeColor });
      break;
    }
    case 'diff': {
      label(ctx, th, 'REGULAR AI', W * 0.27, top + 20, th.bad, 34, lt / 0.35);
      txt(ctx, th, 'vs', W / 2, top + 20, 34, th.titleInk, { weight: 900, stroke: th.titleStroke ? 6 : 0, strokeColor: th.titleStrokeColor });
      label(ctx, th, 'CODE', W * 0.75, top + 20, th.good, 34, (lt - 0.3) / 0.35);
      break;
    }
    case 'slot': {
      label(ctx, th, 'REGULAR AI VIDEO', W / 2, top - 20, th.bad, 32, lt / 0.35);
      if (k >= 1) txt(ctx, th, '= SLOT MACHINE 🎰', W / 2, top + 42, 34, th.titleInk, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
      if (k >= 2) {
        panel(ctx, th, 70, top + 82, W - 140, 64, { fill: th.panel });
        txt(ctx, th, 'PROMPT: "cat on a skateboard"', W / 2, top + 114, 24, th.ink, { font: `600 24px ${th.codeFont}` });
        for (let i = 0; i < 3; i++) {
          const a = clamp01((u - i * 0.22) / 0.2); const x = W / 2 + (i - 1) * 170, y = top + 222;
          pop(ctx, x, y, a, () => { panel(ctx, th, -66, -60, 132, 120, { fill: th.panel }); emoji(ctx, ICONS[[2, 4, 5][i]], 0, -4, 60); });
        }
        if (u > 0.75) stamp(ctx, th, 'RANDOM', W / 2, top + 222, th.bad, (u - 0.75) / 0.15);
      }
      break;
    }
    case 'code': {
      label(ctx, th, 'CODE', W / 2, top - 20, th.good, 32, lt / 0.35);
      if (k >= 0) txt(ctx, th, '= CONSISTENT', W / 2, top + 42, 36, th.titleInk, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
      if (k >= 1) {
        panel(ctx, th, 70, top + 82, W - 140, 64, { fill: th.codeBg });
        txt(ctx, th, 'render(sameInstructions)', W / 2, top + 114, 24, th.codeInk, { font: `600 24px ${th.codeFont}` });
        for (let i = 0; i < 3; i++) {
          const a = clamp01((u - i * 0.2) / 0.2); const x = W / 2 + (i - 1) * 170, y = top + 222;
          pop(ctx, x, y, a, () => { panel(ctx, th, -66, -60, 132, 120, { fill: th.panel }); emoji(ctx, '🥞', 0, -8, 56); txt(ctx, th, '✓', 44, 40, 30, th.good, { weight: 900 }); });
        }
        if (u > 0.75) stamp(ctx, th, 'IDENTICAL', W / 2, top + 222, th.good, (u - 0.75) / 0.15, 0.1);
      }
      break;
    }
    case 'order': {
      pop(ctx, W / 2, top + 40, lt / 0.4, () => {
        panel(ctx, th, -170, -70, 340, 140, { fill: th.ticket || '#fffdf2', stroke: th.panelStroke });
        txt(ctx, th, 'ORDER #1', 0, -30, 26, th.ticketInk || '#333', { font: `700 26px ${th.codeFont}` });
        txt(ctx, th, '1 x PANCAKE 🥞', 0, 22, 34, th.ticketInk || '#111', { weight: 900 });
      });
      break;
    }
    case 'waiterAI': {
      label(ctx, th, 'REGULAR AI WAITER', W / 2, top - 20, th.bad, 32, lt / 0.3);
      const items = [['🧇', 'waffle'], ['🌮', 'taco'], ['🦢', 'LIVE GOOSE']];
      items.forEach(([e, n], i) => {
        if (k < i) return;
        const a = i === k ? clamp01(u / 0.25) : 1; const x = W / 2 + (i - 1) * 190, y = top + 90;
        pop(ctx, x, y, a, () => { panel(ctx, th, -80, -50, 160, 100, { fill: th.panel }); emoji(ctx, e, -38, 0, 42); txt(ctx, th, '✗', 46, 0, 46, th.bad, { weight: 900 }); });
        txt(ctx, th, n, x, y + 74, 22, th.titleInk, { weight: 800, stroke: th.titleStroke ? 5 : 0, strokeColor: th.titleStrokeColor });
      });
      break;
    }
    case 'waiterCode': {
      label(ctx, th, 'CODE WAITER', W / 2, top - 20, th.good, 32, lt / 0.3);
      const n = k === 0 ? 1 : 1 + Math.min(2, Math.floor(u * 4));
      for (let i = 0; i < n; i++) {
        const x = W / 2 + (i - 1) * 190, y = top + 90;
        pop(ctx, x, y, clamp01((k === 0 ? u : 1) / 0.3), () => { panel(ctx, th, -80, -50, 160, 100, { fill: th.panel }); emoji(ctx, '🥞', -36, 0, 44); txt(ctx, th, '✓', 46, 0, 46, th.good, { weight: 900 }); });
      }
      break;
    }
    case 'goose': {
      if (k === 1) pop(ctx, W / 2, top + 50, u / 0.3, () => {
        panel(ctx, th, -150, -64, 300, 128, { fill: th.ticket || '#fffdf2', stroke: th.panelStroke });
        txt(ctx, th, '✉  RENT', 0, -18, 38, th.ticketInk || '#111', { weight: 900 });
        txt(ctx, th, 'PAID IN FULL', 0, 30, 24, th.good, { weight: 900 });
      });
      break;
    }
    case 'kicker': {
      const a = lt / 0.4, c2 = k >= 1 ? u / 0.3 : 0;
      pop(ctx, W * 0.27, top + 40, a, () => {
        panel(ctx, th, -140, -80, 280, 160, { fill: th.panel, stroke: th.bad });
        txt(ctx, th, 'REGULAR AI', 0, -46, 24, th.bad, { weight: 900 });
        emoji(ctx, '🛋️', -40, 14, 50); emoji(ctx, '🦢', 34, 10, 50);
        txt(ctx, th, 'roommate', 0, 62, 22, th.ink, { weight: 800 });
      });
      pop(ctx, W * 0.73, top + 40, c2, () => {
        panel(ctx, th, -140, -80, 280, 160, { fill: th.panel, stroke: th.good });
        txt(ctx, th, 'CODE', 0, -46, 24, th.good, { weight: 900 });
        emoji(ctx, '🥞', 0, 12, 60);
        txt(ctx, th, 'breakfast', 0, 62, 22, th.ink, { weight: 800 });
      });
      break;
    }
    case 'half': {
      const bw = W - 140, x = 70, y = top + 20;
      panel(ctx, th, x, y, bw, 70, { fill: th.panel });
      const fill = k === 0 ? ease(u * 1.3) * 0.5 : 0.5;
      ctx.fillStyle = th.good; rr(ctx, x + 8, y + 8, (bw - 16) * fill, 54, 10); ctx.fill();
      txt(ctx, th, 'same video every time', x + 24, y + 35, 24, '#fff', { weight: 800, align: 'left' });
      txt(ctx, th, '50%', x + bw - 24, y + 35, 26, th.ink, { weight: 900, align: 'right' });
      if (k === 1) stamp(ctx, th, 'ONLY HALF', W / 2, top + 160, th.accent2 || th.bad, u / 0.25, -0.08, 46);
      break;
    }
    case 'edit': {
      const word = codeWord(t);
      const typing = k === 1;
      ctx.font = `500 24px ${th.codeFont}`;
      const pre = '  sign: "' + word;
      const cursorX = 70 + 56 + ctx.measureText(pre).width;
      const h = codePanel(ctx, th, 50, top - 70, W - 100, t, { word, hl: k >= 1 ? EDIT.lineIndex : -1, cursorLine: typing ? EDIT.lineIndex : -1, cursorX, ticks: k >= 3 ? (k === 3 ? u * 1.5 : 2) : 0 });
      // one line changed badge
      if (k >= 1) label(ctx, th, k === 1 ? 'EDITING 1 LINE' : '1 LINE CHANGED', W / 2, top - 70 + h + 34, th.accent, 26, k === 1 ? u / 0.3 : 1);
      // live preview timeline: never restarts
      const ty = top - 70 + h + 92; const tw = W - 160;
      panel(ctx, th, 70, ty - 26, tw + 20, 52, { fill: th.panel });
      const p = ((t - BEATS.hook.start) / 70) % 1; // continuous playhead
      ctx.fillStyle = th.muted; rr(ctx, 90, ty - 5, tw - 120, 10, 5); ctx.fill();
      ctx.fillStyle = th.good; rr(ctx, 90, ty - 5, (tw - 120) * p, 10, 5); ctx.fill();
      ctx.beginPath(); ctx.arc(90 + (tw - 120) * p, ty, 11, 0, 7); ctx.fill();
      txt(ctx, th, '● LIVE', 70 + tw - 4, ty, 20, th.bad, { weight: 900, align: 'right' });
      if (k >= 4) { const a = u / 0.25; pop(ctx, W / 2, ty + 74, a, () => { txt(ctx, th, '↺ START OVER', 0, 0, 34, th.titleInk, { weight: 900, stroke: th.titleStroke ? 6 : 0, strokeColor: th.titleStrokeColor }); ctx.strokeStyle = th.bad; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-150, 6); ctx.lineTo(150, -6); ctx.stroke(); }); }
      break;
    }
    case 'cost': {
      const bx = 110, by = top + 300, bw = 200;
      const grow = ease(lt / 1.2);
      ctx.fillStyle = th.bad; rr(ctx, bx, by - 300 * grow, bw, 300 * grow, 12); ctx.fill();
      txt(ctx, th, '$$$', bx + bw / 2, by - 300 * grow + 40, 44, '#fff', { weight: 900 });
      txt(ctx, th, 'AI video', bx + bw / 2, by + 34, 26, th.titleInk, { weight: 900, stroke: th.titleStroke ? 5 : 0, strokeColor: th.titleStrokeColor });
      txt(ctx, th, 'generation', bx + bw / 2, by + 64, 22, th.titleInk, { weight: 700, stroke: th.titleStroke ? 5 : 0, strokeColor: th.titleStrokeColor });
      if (k >= 1) {
        const g = ease(u / 0.4);
        ctx.fillStyle = th.good; rr(ctx, W - bx - bw, by - 14 * g, bw, 14 * g, 6); ctx.fill();
        txt(ctx, th, '≈ $0', W - bx - bw / 2, by - 56, 48, th.good, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
        txt(ctx, th, 'running', W - bx - bw / 2, by + 34, 26, th.titleInk, { weight: 900, stroke: th.titleStroke ? 5 : 0, strokeColor: th.titleStrokeColor });
        txt(ctx, th, 'code', W - bx - bw / 2, by + 64, 22, th.titleInk, { weight: 700, stroke: th.titleStroke ? 5 : 0, strokeColor: th.titleStrokeColor });
      }
      break;
    }
    case 'batch': {
      const variants = ['Brunch', 'Pancakes', 'Free code', '10 seconds', 'Try this', 'Watch this', 'No camera', 'Same video', 'Zero cost', 'Go viral'];
      if (k >= 1) label(ctx, th, '▶ RUN', W / 2, top - 40, th.good, 34, u / 0.2);
      const n = k === 0 ? 0 : Math.floor(clamp01((u - 0.15) / 0.7) * 10 + 0.0001);
      for (let i = 0; i < 10; i++) {
        const col = i % 5, row = Math.floor(i / 5);
        const x = 82 + col * 139, y = top + 60 + row * 200;
        const a = i < n ? 1 : 0;
        ctx.save(); ctx.globalAlpha = i < n ? 1 : 0.25;
        panel(ctx, th, x - 58, y - 82, 116, 172, { fill: i < n ? th.panel : th.muted });
        if (a) { emoji(ctx, '🥞', x, y - 22, 40); txt(ctx, th, variants[i], x, y + 32, 15, th.ink, { weight: 800 }); txt(ctx, th, 'V' + (i + 1), x, y - 66, 16, th.good, { weight: 900 }); }
        ctx.restore();
      }
      break;
    }
    case 'viral': {
      if (k === 1) { label(ctx, th, 'LOOKS: $$$$', W * 0.3, top + 20, th.accent, 28, u / 0.3); }
      if (k === 2) { label(ctx, th, 'LOOKS: $$$$', W * 0.3, top + 20, th.accent, 28, 1); label(ctx, th, 'TIME: 5 MIN', W * 0.72, top + 20, th.good, 28, u / 0.3); }
      if (k === 3) {
        const posts = 1 + Math.floor(u * 11);
        txt(ctx, th, `POSTS: ${posts}`, W / 2, top - 10, 40, th.titleInk, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
        ['HOOK A', 'HOOK B', 'HOOK C'].forEach((s, i) => label(ctx, th, s, W / 2 + (i - 1) * 200, top + 70, th.panelAlt || th.accent, 26, (u - i * 0.15) / 0.25));
      }
      if (k === 4) {
        const views = Math.floor(Math.pow(10, 3 + u * 3.3));
        label(ctx, th, 'HOOK B 🏆', W / 2, top - 10, th.good, 34, u / 0.25);
        txt(ctx, th, `${views.toLocaleString('en-US')} views`, W / 2, top + 66, 40, th.titleInk, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
        for (let i = 0; i < 6; i++) { const a = clamp01((u - i * 0.1) / 0.3); if (a > 0) { ctx.globalAlpha = a; emoji(ctx, '↗️', 90 + i * 108, top + 150 - a * 40, 40); ctx.globalAlpha = 1; } }
      }
      break;
    }
    case 'comments': {
      const qs = ['how did you make this??', 'what app is this', 'HOW', 'tutorial pls 🙏', 'how did you make this 😭', 'drop the code'];
      qs.forEach((q, i) => {
        const a = clamp01((lt - i * 0.35) / 0.3); if (a <= 0) return;
        const x = i % 2 ? W * 0.6 : W * 0.4, y = top - 30 + i * 74;
        pop(ctx, x, y, a, () => {
          ctx.font = th.font(800, 24); const w = ctx.measureText(q).width + 80;
          panel(ctx, th, -w / 2, -28, w, 56, { fill: th.panel });
          emoji(ctx, '👤', -w / 2 + 26, 0, 24);
          txt(ctx, th, q, 14, 1, 24, th.ink, { weight: 800 });
        });
      });
      break;
    }
    case 'cta': {
      pop(ctx, W / 2, top + 60, lt / 0.4, () => {
        panel(ctx, th, -300, -56, 600, 112, { fill: th.panel, stroke: th.accent });
        const full = 'please send me the guide';
        const n = Math.min(full.length, Math.floor(clamp01((lt - 0.3) / 1.4) * full.length));
        txt(ctx, th, full.slice(0, n) + (n < full.length && Math.floor(t * 3) % 2 ? '|' : ''), -270, 0, 30, th.ink, { weight: 800, align: 'left' });
        ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(250, 0, 32, 0, 7); ctx.fill();
        txt(ctx, th, '➤', 252, 2, 30, '#fff', { weight: 900 });
      });
      txt(ctx, th, '💬 COMMENT', W / 2, top - 40, 34, th.titleInk, { weight: 900, stroke: th.titleStroke ? 7 : 0, strokeColor: th.titleStrokeColor });
      break;
    }
  }
  ctx.restore();
  if (!opt.noSecret) secretBadge(ctx, th, t);
}
