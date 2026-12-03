// Base overlay theme. Each style spreads this and overrides what it needs.
export function baseTheme(o = {}) {
  const family = o.family || 'Inter';
  const t = {
    family,
    font: (w, s) => `${w} ${s}px ${family}`,
    fonts: [`900 40px ${family}`, `700 40px ${family}`, '500 24px "JetBrains Mono"', '40px "Noto Color Emoji"'],
    codeFont: '"JetBrains Mono"',
    ink: '#111827', titleInk: '#111827', panel: '#ffffff', panelStroke: null, panelAlt: '#6366f1',
    radius: 18, panelStyle: 'card',
    bad: '#e5484d', good: '#22a559', accent: '#f59e0b', accent2: '#e5484d', muted: '#d1d5db',
    labelStroke: null, labelInk: '#fff',
    codeBg: '#0f172a', codeStroke: '#334155', codeInk: '#e2e8f0', codeStr: '#fbbf24', codeDim: '#64748b', codeHl: 'rgba(251,191,36,0.18)',
    secretBg: '#111827', secretInk: '#fbbf24',
    titleStroke: 0, titleStrokeColor: '#fff',
    topY: 150,
    ...o,
  };
  t.caption = {
    y: 1075, size: 54, upper: false, fill: '#fff', hl: '#fbbf24', stroke: 10, strokeColor: '#000', pop: true,
    font: `900 54px ${family}`, ...(o.caption || {}),
  };
  return t;
}

// film grain + vignette helpers for post
export function grain(ctx, t, amount = 0.08, size = 2) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  if (!grain.cache) {
    grain.cache = [];
    for (let n = 0; n < 6; n++) {
      const c = document.createElement('canvas'); c.width = 360; c.height = 640; const g = c.getContext('2d');
      const id = g.createImageData(360, 640);
      for (let i = 0; i < id.data.length; i += 4) { const v = (Math.sin((i + n * 9973) * 12.9898) * 43758.5453) % 1; const x = Math.abs(v) * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = x; id.data[i + 3] = 255; }
      g.putImageData(id, 0, 0); grain.cache.push(c);
    }
  }
  ctx.save(); ctx.globalAlpha = amount; ctx.globalCompositeOperation = 'overlay';
  ctx.drawImage(grain.cache[Math.floor(t * 24) % 6], 0, 0, W, H); ctx.restore();
}
export function vignette(ctx, strength = 0.55, color = '0,0,0') {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
  g.addColorStop(0, `rgba(${color},0)`); g.addColorStop(1, `rgba(${color},${strength})`);
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}
