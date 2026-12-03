// Style 7: cinematic 2D (code approximation). Painted gradient skies per beat,
// parallax silhouettes, warm rim light, glow, light leaks, grain, letterbox.
// Pure canvas drawing: no paid APIs, no signups.
// Direction: layered parallax and slow lateral pans; parallax drift instead of cuts.
import { boot } from '../../shared/engine2d.js';
import { baseTheme, grain, vignette } from '../../shared/theme.js';

const SERIF = 'Caladea';
const theme = baseTheme({
  family: SERIF, font: (w, s) => `${w >= 800 ? 700 : 400} ${s}px ${SERIF}`,
  fonts: [`700 40px ${SERIF}`, `italic 400 40px ${SERIF}`, '500 24px "JetBrains Mono"', '40px "Noto Color Emoji"'],
  panelStyle: 'glass', panel: 'rgba(24,16,38,0.62)', panelStroke: 'rgba(255,214,160,0.45)', radius: 14,
  ink: '#fbefe0', titleInk: '#fff4e4', titleStroke: 0, labelInk: '#1b1026',
  bad: '#ff7a59', good: '#8be0b4', accent: '#ffcf8a', accent2: '#ff7a59', muted: 'rgba(255,255,255,0.18)',
  ticket: 'rgba(24,16,38,0.8)', ticketInk: '#fbefe0', codeBg: 'rgba(12,8,22,0.85)', codeStroke: 'rgba(255,214,160,0.4)',
  secretBg: 'rgba(24,16,38,0.85)', secretInk: '#ffcf8a', topY: 160,
  caption: { y: 1150, size: 46, font: `italic 400 46px ${SERIF}`, fill: '#fff4e4', hl: null, stroke: 0, shadow: 'rgba(0,0,0,0.9)', pop: false, fade: true },
});

const SKY = {
  warm: ['#2a1b3d', '#a8476b', '#f5a25d'], night: ['#0b0f2a', '#2b1e5a', '#7a3b8f'], dawn: ['#1d2b4f', '#5f6fa8', '#f2c4a0'], gold: ['#311d2f', '#c0573e', '#ffc66d'],
};
const MOOD = { hook: 'warm', loop: 'warm', diff: 'night', slot: 'night', code: 'dawn', order: 'gold', waiterAI: 'night', waiterCode: 'gold', goose: 'dawn', kicker: 'gold', half: 'dawn', edit: 'dawn', cost: 'gold', batch: 'warm', viral: 'warm', comments: 'night', cta: 'gold' };

function mix(hex, to = [27, 20, 48], k = 0.22) {
  const n = parseInt(hex.slice(1, 7), 16); if (Number.isNaN(n) || hex.length < 7) return hex;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r + (to[0] - r) * k)},${Math.round(g + (to[1] - g) * k)},${Math.round(b + (to[2] - b) * k)})`;
}

boot({
  rim: 'rgba(255,207,138,0.9)', rimOffset: 4, rimW: 7, shadow: 'rgba(0,0,0,0.45)', tint: (c) => (c.startsWith('#') ? mix(c) : c),
  faceInk: '#1b1026', skin: '#e0a985', skin2: '#b97f5c', skin3: '#efc3a0', narrShirt: '#3a6ea5', hair: '#1b1026', wood: '#6b4630', couch: '#6d4c8f', slot: '#b3263c',
  bad: '#ff7a59', good: '#8be0b4', scribble: null, dividerColor: 'rgba(255,207,138,0.35)', screenColors: ['#22183a', '#3a2a5e', '#5b2f4f', '#244a5a'],
  signBg: '#1b1026', signFrame: '#ffcf8a', tableTop: '#e9dccb', push: 0.03, cut: 'pan',
  background: (ctx, t, beat, lt) => {
    const [a, b, c] = SKY[MOOD[beat]];
    const g = ctx.createLinearGradient(0, 0, 0, 1280); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(0.8, c); ctx.fillStyle = g; ctx.fillRect(0, 0, 720, 1280);
    // sun / moon glow
    const sx = 520 + Math.sin(t * 0.1) * 20, sy = 640;
    const sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 380); sg.addColorStop(0, 'rgba(255,230,180,0.85)'); sg.addColorStop(0.2, 'rgba(255,200,140,0.35)'); sg.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, 720, 1280);
    // stars on night beats
    if (MOOD[beat] === 'night') { ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 70; i++) { const x = (i * 97) % 720, y = (i * 211) % 600; const tw = 0.5 + 0.5 * Math.sin(t * 3 + i); ctx.globalAlpha = tw * 0.8; ctx.fillRect(x, y, 2, 2); } ctx.globalAlpha = 1; }
  },
  parallax: (ctx, t, beat, lt) => {
    const layers = [['rgba(40,24,60,0.55)', 760, 0.15, 70], ['rgba(28,16,44,0.75)', 840, 0.35, 50], ['rgba(16,10,28,0.92)', 930, 0.6, 35]];
    layers.forEach(([col, base, sp, amp], li) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-60, 1280);
      for (let x = -60; x <= 780; x += 30) { const xx = x + ((lt * 30 * sp) % 30); ctx.lineTo(xx, base - Math.abs(Math.sin((x + li * 200) * 0.011)) * amp - Math.sin(x * 0.037 + li) * amp * 0.3); }
      ctx.lineTo(780, 1280); ctx.closePath(); ctx.fill();
    });
    // floor
    const fg = ctx.createLinearGradient(0, 990, 0, 1280); fg.addColorStop(0, '#120b1f'); fg.addColorStop(1, '#05030a'); ctx.fillStyle = fg; ctx.fillRect(-100, 1000, 920, 400);
    // drifting dust in light
    ctx.fillStyle = 'rgba(255,220,170,0.5)';
    for (let i = 0; i < 40; i++) { const x = (i * 131 + t * 12 * (1 + (i % 3))) % 760 - 20, y = 300 + ((i * 173 + t * 8) % 700); ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2 + i); ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  },
  post: (ctx, t) => {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const lg = ctx.createLinearGradient(720, 0, 0, 900); lg.addColorStop(0, `rgba(255,140,80,${0.18 + 0.06 * Math.sin(t * 0.7)})`); lg.addColorStop(0.5, 'rgba(255,140,80,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, 720, 1280);
    ctx.restore();
    vignette(ctx, 0.65, '10,5,20'); grain(ctx, t, 0.09);
  },
  postTop: (ctx) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 720, 44); ctx.fillRect(0, 1236, 720, 44); },
}, theme);
