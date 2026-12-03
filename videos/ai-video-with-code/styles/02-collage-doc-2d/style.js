// Style 2: explanatory documentary collage. Paper background, cut-out sticker
// shapes with halftone, taped notes, red marker circles, highlighter captions.
// Direction: layered data graphics behind the scene, fast documentary pacing,
// hard cuts on every caption line, cards and charts animate in with narration.
import { boot } from '../../shared/engine2d.js';
import { baseTheme, grain, vignette } from '../../shared/theme.js';

const theme = baseTheme({
  panelStyle: 'paper', panel: '#fbf8f1', panelStroke: null, ink: '#1a1a1a', titleInk: '#1a1a1a', titleStroke: 0,
  bad: '#d64933', good: '#2a9d5c', accent: '#e9b824', accent2: '#d64933', muted: '#d8d0c0', labelInk: '#fff',
  ticket: '#fbf8f1', ticketInk: '#1a1a1a', secretBg: '#1a1a1a', secretInk: '#f2c94c',
  caption: { y: 1150, size: 44, font: '800 44px Inter', fill: '#1a1a1a', hl: '#d64933', stroke: 0, box: '#f2c94c', pop: false, upper: false },
});

const BLOCK = { hook: '#f2c94c', loop: '#d64933', diff: '#9ec5e8', slot: '#d64933', code: '#7cc39b', order: '#f2c94c', waiterAI: '#f4b6a8', waiterCode: '#bfe3cc', goose: '#9ec5e8', kicker: '#f2c94c', half: '#9ec5e8', edit: '#f2c94c', cost: '#bfe3cc', batch: '#9ec5e8', viral: '#d64933', comments: '#f2c94c', cta: '#f2c94c' };

boot({
  sticker: 9, stickerColor: '#ffffff', ink: '#1a1a1a', inkW: 2.5, halftone: true, scribble: '#d64933',
  skin: '#e8b894', skin2: '#c98d63', skin3: '#f0c9a6', narrShirt: '#2f6db3', hair: '#2b1d12', wood: '#8b5e3c', couch: '#d64933', slot: '#c0392b',
  bad: '#d64933', good: '#2a9d5c', screenColors: ['#1a1a1a', '#2f6db3', '#d64933', '#2a9d5c', '#e9b824', '#6c4ab6'],
  push: 0.015, cut: 'caption',
  data: (ctx, t, beat, lt, k) => { // background data layer: a chart that draws itself with the narration
    const shape = { slot: (x) => 0.5 + Math.sin(x * 37) * 0.35 * Math.cos(x * 11), code: () => 0.55, viral: (x) => Math.pow(x, 3), hook: (x) => Math.pow(x, 2.2), cost: (x) => 1 - x * 0.95, batch: (x) => Math.floor(x * 10) / 10, comments: (x) => Math.pow(x, 1.5) }[beat] || ((x) => 0.4 + x * 0.2);
    const x0 = 70, x1 = 650, y0 = 1000, y1 = 560, prog = Math.min(1, lt / 1.2);
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
    ctx.font = '600 16px "JetBrains Mono"'; ctx.fillStyle = '#1a1a1a';
    for (let i = 0; i <= 4; i++) { const y = y0 - (y0 - y1) * i / 4; ctx.fillRect(x0 - 8, y, 8, 2); ctx.fillText(String(i * 25), x0 - 44, y + 5); }
    ctx.strokeStyle = '#d64933'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i <= 60 * prog; i++) { const x = i / 60; const yy = y0 - (y0 - y1) * Math.max(0, Math.min(1, shape(x))); i ? ctx.lineTo(x0 + (x1 - x0) * x, yy) : ctx.moveTo(x0, yy); }
    ctx.stroke(); ctx.restore();
  },
  background: (ctx, t, beat, lt) => {
    ctx.fillStyle = '#efe7d8'; ctx.fillRect(0, 0, 720, 1280);
    ctx.strokeStyle = 'rgba(90,70,40,0.08)'; ctx.lineWidth = 1;
    for (let x = 0; x < 720; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1280); ctx.stroke(); }
    for (let y = 0; y < 1280; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(720, y); ctx.stroke(); }
    // torn colour block that slides in each beat
    const s = Math.min(1, lt / 0.35);
    ctx.save(); ctx.translate(-720 * (1 - s), 0); ctx.fillStyle = BLOCK[beat]; ctx.beginPath(); ctx.moveTo(40, 520);
    for (let x = 40; x <= 680; x += 20) ctx.lineTo(x, 520 + Math.sin(x * 0.31) * 8);
    for (let x = 680; x >= 40; x -= 20) ctx.lineTo(x, 1060 + Math.cos(x * 0.23) * 8);
    ctx.closePath(); ctx.globalAlpha = 0.85; ctx.fill(); ctx.restore();
    // floor line
    ctx.fillStyle = 'rgba(26,26,26,0.12)'; ctx.fillRect(40, 1008, 640, 4);
  },
  post: (ctx, t) => { vignette(ctx, 0.25, '60,40,10'); grain(ctx, t, 0.12); },
}, theme);
