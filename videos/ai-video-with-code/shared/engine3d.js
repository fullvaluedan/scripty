// Three.js world shared by the 3D styles. A "kit" object decides the look:
// shapes (smooth / box), materials, characters, lights, camera feel and post effects.
import * as THREE from './vendor/three.module.min.js';
import { BEATS, beatAt, chunkInBeat, DURATION, FPS, clamp01, ease, easeOut, back, lerp, rand } from './script.js';
import { W, H, drawOverlay, drawCaption, signWord } from './ui.js';
import { MOVES, FRAMINGS, frame as applyFraming } from './camera.js';

export { THREE };

const SET = { desk: 0, slot: 30, diner: 60, kitchen: 90 };

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData = { canvas: c, g };
  return t;
}

export async function boot(kit, theme) {
  await Promise.all(theme.fonts.map((f) => document.fonts.load(f, 'Ag🥞')));
  const out = document.getElementById('out');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');

  const rw = kit.renderW || W, rh = kit.renderH || H;
  const renderer = new THREE.WebGLRenderer({ antialias: !kit.pixel, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(rw, rh, false);
  renderer.toneMapping = kit.toneMapping ?? THREE.NoToneMapping;
  renderer.toneMappingExposure = kit.exposure ?? 1;
  if (kit.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(kit.bg);
  if (kit.fog) scene.fog = new THREE.Fog(kit.fog[0], kit.fog[1], kit.fog[2]);
  const camera = new THREE.PerspectiveCamera(kit.fov || 40, rw / rh, 0.1, 200);

  // ---------- builders ----------
  const M = (color, o = {}) => kit.material(THREE, color, o);
  const smooth = kit.shape !== 'box';
  function mesh(geo, mat, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    if (kit.shadows) { m.castShadow = o.cast ?? true; m.receiveShadow = true; }
    if (kit.outline && o.outline !== false) {
      const ol = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: kit.outline, side: THREE.BackSide }));
      ol.scale.setScalar(1 + (o.ow ?? kit.outlineW ?? 0.06) / Math.max(0.2, o.size ?? 0.5));
      m.add(ol);
    }
    return m;
  }
  const box = (w, h, d, mat, o) => mesh(new THREE.BoxGeometry(w, h, d), mat, { size: Math.min(w, h, d) * 4, ...o });
  const sph = (r, mat, o) => smooth ? mesh(new THREE.SphereGeometry(r, kit.seg || 24, kit.seg ? kit.seg / 2 : 16), mat, { size: r * 4, ...o }) : box(r * 2, r * 2, r * 2, mat, o);
  const cyl = (rt, rb, h, mat, o) => smooth || o?.forceRound ? mesh(new THREE.CylinderGeometry(rt, rb, h, kit.seg || 24), mat, { size: rt * 4, ...o }) : box(rb * 2, h, rb * 2, mat, o);
  const cap = (r, len, mat, o) => smooth && kit.capsules ? mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat, { size: r * 4, ...o }) : (smooth ? cyl(r, r, len + r, mat, o) : box(r * 2, len + r, r * 2, mat, o));
  const pos = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  function textSprite(text, bg, fg = '#fff', scale = 1) {
    const t = canvasTex(512, 128, (g) => {
      g.font = theme.font(900, 64);
      const tw = g.measureText(text).width + 60;
      g.fillStyle = bg; const x = (512 - tw) / 2;
      g.beginPath(); g.roundRect(x, 16, tw, 96, kit.pixel ? 0 : 24); g.fill();
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 66);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.scale.set(1.3 * scale, 0.325 * scale, 1); s.renderOrder = 10;
    return s;
  }

  // ---------- characters ----------
  function human(spec) {
    if (kit.human) return kit.human(THREE, { mesh, box, sph, cyl, cap, M, smooth }, spec);
    return defaultHuman(spec);
  }
  function defaultHuman(spec) {
    const g = new THREE.Group();
    const skin = M(spec.skin || '#f2c9a0'), shirt = M(spec.shirt || '#3b82f6'), pants = M(spec.pants || '#334155');
    const body = cap(0.22, 0.42, shirt); pos(body, 0, 1.27, 0); g.add(body);
    const head = new THREE.Group(); pos(head, 0, 1.78, 0); g.add(head);
    head.add(sph(0.2, skin));
    const eyeM = M('#111');
    [-0.07, 0.07].forEach((x) => head.add(pos(sph(0.028, eyeM, { outline: false }), x, 0.03, 0.18)));
    if (spec.hair) { const hr = sph(0.205, M(spec.hair)); hr.scale.set(1, 0.6, 1); pos(hr, 0, 0.09, -0.02); head.add(hr); }
    if (spec.apron) { const ap = box(0.36, 0.45, 0.04, M(spec.apron)); pos(ap, 0, 1.1, 0.2); g.add(ap); }
    const limb = (x, y, mat, len, r) => { const p = new THREE.Group(); pos(p, x, y, 0); const l = cap(r, len, mat); pos(l, 0, -len / 2 - r / 2, 0); p.add(l); g.add(p); return p; };
    const armL = limb(-0.3, 1.52, shirt, 0.5, 0.075), armR = limb(0.3, 1.52, shirt, 0.5, 0.075);
    const legL = limb(-0.11, 0.98, pants, 0.78, 0.09), legR = limb(0.11, 0.98, pants, 0.78, 0.09);
    return { g, head, armL, armR, legL, legR, body };
  }

  function pose(h, kind, t, amt = 1) {
    const s = Math.sin(t * 7), c = Math.sin(t * 2.2);
    h.armL.rotation.set(0, 0, 0.12); h.armR.rotation.set(0, 0, -0.12);
    h.legL.rotation.set(0, 0, 0); h.legR.rotation.set(0, 0, 0);
    h.head.rotation.set(0, 0, 0); h.g.position.y = h.baseY || 0;
    h.head.rotation.z = c * 0.04;
    if (kind === 'walk') { h.legL.rotation.x = s * 0.6; h.legR.rotation.x = -s * 0.6; h.armL.rotation.x = -s * 0.5; h.armR.rotation.x = s * 0.5; h.g.position.y += Math.abs(Math.cos(t * 7)) * 0.04; }
    if (kind === 'carry' || kind === 'carryWalk') { h.armL.rotation.x = -1.35; h.armR.rotation.x = -1.35; if (kind === 'carryWalk') { h.legL.rotation.x = s * 0.6; h.legR.rotation.x = -s * 0.6; } }
    if (kind === 'type') { h.armL.rotation.x = -1.1 + Math.sin(t * 18) * 0.08; h.armR.rotation.x = -1.1 - Math.sin(t * 18) * 0.08; h.head.rotation.x = 0.18; }
    if (kind === 'wave') { h.armR.rotation.z = -2.6 + Math.sin(t * 9) * 0.35; h.head.rotation.y = 0; }
    if (kind === 'pull') { const p = Math.max(0, Math.sin(t * 3.2)); h.armR.rotation.x = -2.4 + p * 1.6; }
    if (kind === 'shrug') { h.armL.rotation.z = 0.9 + c * 0.05; h.armR.rotation.z = -0.9; h.armL.rotation.x = -0.6; h.armR.rotation.x = -0.6; h.head.rotation.z = 0.15; }
    if (kind === 'think') { h.armR.rotation.x = -2.3; h.armR.rotation.z = 0.35; h.head.rotation.z = -0.12; h.head.rotation.x = -0.1; }
    if (kind === 'sit' || kind === 'sitEat') { h.legL.rotation.x = -1.45; h.legR.rotation.x = -1.45; h.g.position.y = (h.baseY || 0) - 0.4; if (kind === 'sitEat') { h.armR.rotation.x = -1.4 - Math.max(0, Math.sin(t * 4)) * 0.8; } }
    if (kind === 'shock') { h.armL.rotation.z = 2.6; h.armR.rotation.z = -2.6; h.head.rotation.x = -0.2; }
    if (kind === 'point') { h.armR.rotation.z = -1.5; h.armR.rotation.y = 0.0; }
    if (kind === 'cheer') { h.armL.rotation.z = 2.7 + s * 0.15; h.armR.rotation.z = -2.7 - s * 0.15; h.g.position.y += Math.abs(Math.sin(t * 6)) * 0.12; }
    if (kit.secondary) { // constant secondary motion: breathing, weight shift, head look, arm sway
      const ph = (h.phase ??= (phaseSeed += 1.7));
      h.g.scale.y = 1 + Math.sin(t * 2.6 + ph) * 0.018;
      h.g.rotation.z = Math.sin(t * 1.2 + ph) * 0.035;
      h.head.rotation.y += Math.sin(t * 0.9 + ph) * 0.22;
      h.head.rotation.x += Math.sin(t * 1.7 + ph) * 0.05;
      h.armL.rotation.z += Math.sin(t * 2.1 + ph) * 0.07; h.armR.rotation.z -= Math.sin(t * 2.3 + ph) * 0.07;
    }
    if (kit.inPlane) { // keep the flat stickman's actions in the picture plane
      h.armR.rotation.z += -h.armR.rotation.x * 0.9; h.armL.rotation.z += h.armL.rotation.x * 0.9;
      h.armR.rotation.x = 0; h.armL.rotation.x = 0;
    }
  }

  function goose() {
    const g = new THREE.Group();
    const white = M('#f8f8f4'), orange = M('#f59e0b'), black = M('#111');
    const body = sph(0.32, white); body.scale.set(1.35, 0.85, 0.95); pos(body, 0, 0.55, 0); g.add(body);
    const tail = sph(0.12, white); pos(tail, -0.42, 0.66, 0); g.add(tail);
    const neck = cyl(0.07, 0.09, 0.5, white); pos(neck, 0.3, 0.88, 0); neck.rotation.z = -0.25; g.add(neck);
    const head = new THREE.Group(); pos(head, 0.38, 1.14, 0); g.add(head);
    head.add(sph(0.12, white));
    const beak = smooth ? mesh(new THREE.ConeGeometry(0.05, 0.16, 12), orange) : box(0.12, 0.06, 0.08, orange);
    beak.rotation.z = -Math.PI / 2; pos(beak, 0.15, -0.02, 0); head.add(beak);
    [-0.06, 0.06].forEach((z) => head.add(pos(sph(0.022, black, { outline: false }), 0.07, 0.04, z)));
    [-0.1, 0.1].forEach((z) => { const l = cyl(0.025, 0.025, 0.32, orange); pos(l, 0.02, 0.17, z); g.add(l); });
    return { g, head, neck };
  }

  // ---------- props ----------
  const foodTex = (kind) => canvasTex(256, 256, (g, w, h) => {
    if (kind === 'waffle') { g.fillStyle = '#d99a3e'; g.fillRect(0, 0, w, h); g.fillStyle = '#a8681f'; for (let i = 0; i < 6; i++) { g.fillRect(i * 44 + 8, 0, 10, h); g.fillRect(0, i * 44 + 8, w, 10); } }
  });
  function pancake() {
    const g = new THREE.Group(); const p = M('#e0a050'), b = M('#fff3a8'), s = M('#7a3e12');
    for (let i = 0; i < 3; i++) g.add(pos(cyl(0.32, 0.32, 0.07, p, { forceRound: true }), 0, 0.04 + i * 0.075, 0));
    g.add(pos(cyl(0.22, 0.24, 0.02, s, { forceRound: true, outline: false }), 0, 0.27, 0));
    g.add(pos(box(0.1, 0.06, 0.1, b), 0, 0.3, 0));
    return g;
  }
  function waffle() { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.55), kit.material(THREE, '#ffffff', { map: foodTex('waffle') })); pos(m, 0, 0.05, 0); g.add(m); return g; }
  function taco() {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 20, 1, true, 0, Math.PI), kit.material(THREE, '#f2c14e', { side: THREE.DoubleSide }));
    shell.rotation.z = Math.PI / 2; shell.rotation.y = Math.PI / 2; pos(shell, 0, 0.32, 0); g.add(shell);
    const fill = box(0.5, 0.06, 0.18, M('#4caf50')); pos(fill, 0, 0.32, 0); g.add(fill);
    const meat = box(0.44, 0.05, 0.16, M('#8b4513')); pos(meat, 0, 0.27, 0); g.add(meat);
    return g;
  }
  function plate() { return cyl(0.42, 0.36, 0.04, M('#ffffff'), { forceRound: true }); }

  // floor & wall per set
  const floorM = M(kit.floor || '#e5e7eb'), wallM = M(kit.wall || '#f3f4f6');
  for (const [k, x] of Object.entries(SET)) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), kit.floorMat ? kit.floorMat(THREE, k) : floorM);
    f.rotation.x = -Math.PI / 2; pos(f, x, 0, 0); if (kit.shadows) f.receiveShadow = true; scene.add(f);
    if (kit.walls !== false) { const w = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), kit.wallMat ? kit.wallMat(THREE, k) : wallM); pos(w, x, 4, -2.2); if (kit.shadows) w.receiveShadow = true; scene.add(w); }
  }
  if (kit.decor) kit.decor(THREE, scene, { SET, mesh, box, sph, cyl, M, pos });

  // DESK set
  const desk = new THREE.Group(); pos(desk, SET.desk + 0, 0, 0); scene.add(desk);
  desk.add(pos(box(1.5, 0.08, 0.7, M(kit.wood || '#8b5e3c')), 0, 1.05, 0.55));
  [[-0.68, 0.3], [0.68, 0.3], [-0.68, 0.8], [0.68, 0.8]].forEach(([x, z]) => desk.add(pos(box(0.06, 1.05, 0.06, M(kit.wood || '#8b5e3c')), x, 0.52, z)));
  const codeTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, w, h); g.font = '600 26px "JetBrains Mono"';
    const L = ['const video = scene({', '  style: "' + (kit.name || 'kit') + '",', '  fps: 30,', '});', 'render(video);'];
    L.forEach((l, i) => { g.fillStyle = i === 1 ? '#fbbf24' : '#93c5fd'; g.fillText(l, 20, 50 + i * 50); });
  });
  const laptop = new THREE.Group(); pos(laptop, 0, 1.1, 0.55); desk.add(laptop);
  laptop.add(pos(box(0.7, 0.03, 0.45, M('#9ca3af')), 0, 0, 0));
  const scr = new THREE.Group(); pos(scr, 0, 0.02, -0.22); scr.rotation.x = 0.25; laptop.add(scr);
  scr.add(pos(box(0.7, 0.45, 0.02, M('#374151')), 0, 0.225, 0));
  const scrFace = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.4), new THREE.MeshBasicMaterial({ map: codeTex })); pos(scrFace, 0, 0.225, -0.012); scrFace.rotation.y = Math.PI; scr.add(scrFace);
  // sign board for the one-word edit
  const signTex = canvasTex(640, 360, () => {});
  let lastSign = null;
  function drawSign(word) {
    if (word === lastSign) return; lastSign = word;
    const g = signTex.userData.g; g.clearRect(0, 0, 640, 360);
    g.fillStyle = kit.signBg || '#1f2937'; g.fillRect(0, 0, 640, 360);
    g.strokeStyle = kit.signFrame || '#f59e0b'; g.lineWidth = 18; g.strokeRect(9, 9, 622, 342);
    g.fillStyle = kit.signInk || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = theme.font(900, 92); g.fillText(word, 320, 140);
    g.font = theme.font(700, 56); g.fillText('is served', 320, 250);
    signTex.needsUpdate = true;
  }
  drawSign('Breakfast');
  const sign = new THREE.Group(); pos(sign, SET.desk - 1.35, 0, 0.6); sign.rotation.y = 0.35; scene.add(sign);
  sign.add(pos(box(0.06, 1.3, 0.06, M(kit.wood || '#8b5e3c')), 0, 0.65, 0));
  sign.add(pos(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.05), [M('#333'), M('#333'), M('#333'), M('#333'), new THREE.MeshBasicMaterial({ map: signTex }), M('#333')]), 0, 1.55, 0));

  // floating screens
  const thumbs = ['🥞', '</>', '🎬', '▶', '🔥', '✨'].map((s, i) => canvasTex(256, 448, (g, w, h) => {
    g.fillStyle = kit.thumbBg ? kit.thumbBg[i % kit.thumbBg.length] : ['#111827', '#7c3aed', '#0ea5e9', '#f43f5e', '#f59e0b', '#10b981'][i];
    g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = s.length > 1 && !/\p{Emoji_Presentation}/u.test(s) ? '800 90px "JetBrains Mono"' : '120px "Noto Color Emoji"'; g.fillText(s, w / 2, h / 2);
  }));
  const screens = thumbs.map((t) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.875), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true })); scene.add(m); return m; });

  // SLOT set
  const slot = new THREE.Group(); pos(slot, SET.slot - 1.6, 0, 0); scene.add(slot);
  const red = M(kit.slotColor || '#dc2626'), gold = M('#f59e0b');
  slot.add(pos(box(1.3, 1.9, 0.8, red), 0, 0.95, 0));
  slot.add(pos(box(1.4, 0.18, 0.9, gold), 0, 1.95, 0));
  const reelTex = canvasTex(1024, 128, (g) => {
    const icons = ['🐱', '🦖', '🎈', '🐙', '🚀', '🍩', '🌮', '🦆'];
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 128);
    icons.forEach((e, i) => { g.save(); g.translate(i * 128 + 64, 64); g.rotate(Math.PI / 2); g.font = '96px "Noto Color Emoji"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 0, 6); g.restore(); });
  });
  reelTex.wrapS = THREE.RepeatWrapping;
  const reels = [-0.36, 0, 0.36].map((x) => {
    const r = new THREE.Group(); pos(r, x, 1.35, 0.25); slot.add(r);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 32), [kit.material(THREE, '#ffffff', { map: reelTex }), M('#ddd'), M('#ddd')]);
    m.rotation.z = Math.PI / 2; r.add(m); return r;
  });
  slot.add(pos(box(1.15, 0.12, 0.2, gold), 0, 1.65, 0.32));
  slot.add(pos(box(1.15, 0.12, 0.2, gold), 0, 1.05, 0.32));
  const lever = new THREE.Group(); pos(lever, 0.75, 1.3, 0); slot.add(lever);
  lever.add(pos(cyl(0.04, 0.04, 0.7, M('#9ca3af')), 0, 0.35, 0)); lever.add(pos(sph(0.1, M('#111')), 0, 0.72, 0));
  // code monitor
  const mon = new THREE.Group(); pos(mon, SET.slot + 1.6, 0, 0); scene.add(mon);
  mon.add(pos(box(0.12, 1.2, 0.12, M('#4b5563')), 0, 0.6, 0));
  mon.add(pos(box(1.3, 0.85, 0.08, M('#1f2937')), 0, 1.55, 0));
  const monTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#0b1020'; g.fillRect(0, 0, w, h); g.font = '600 30px "JetBrains Mono"';
    ['make({', '  pancake: 1,', '})', 'render() ✓'].forEach((l, i) => { g.fillStyle = i === 3 ? '#4ade80' : '#e2e8f0'; g.fillText(l, 24, 60 + i * 64); });
  });
  mon.add(pos(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), new THREE.MeshBasicMaterial({ map: monTex })), 0, 1.55, 0.05));
  const frames = [0, 1, 2].map(() => { const f = new THREE.Group(); f.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), M('#ffffff'))); const p = pancake(); p.scale.setScalar(0.55); p.rotation.x = 0.5; pos(p, 0, -0.08, 0.05); f.add(p); scene.add(f); return f; });

  // DINER set
  const table = new THREE.Group(); pos(table, SET.diner - 0.3, 0, 0.3); scene.add(table);
  table.add(pos(cyl(0.75, 0.75, 0.06, M(kit.tableTop || '#f8fafc'), { forceRound: smooth }), 0, 0.85, 0));
  table.add(pos(cyl(0.07, 0.07, 0.85, M('#64748b')), 0, 0.42, 0));
  const tPlate = plate(); pos(tPlate, 0.1, 0.9, 0.25); table.add(tPlate);
  const tablePancake = pancake(); pos(tablePancake, 0.1, 0.92, 0.25); table.add(tablePancake);
  const chair = box(0.5, 0.5, 0.5, M(kit.chair || '#94a3b8')); pos(chair, SET.diner - 1.35, 0.25, 0.3); scene.add(chair);
  const waiterAI = human({ shirt: kit.badShirt || '#ef4444', pants: '#1f2937', apron: '#fff', skin: kit.skin2, hair: '#3b2a1a', role: 'ai' });
  const waiterCode = human({ shirt: kit.goodShirt || '#16a34a', pants: '#1f2937', apron: '#fff', skin: kit.skin3, hair: '#111', role: 'code' });
  scene.add(waiterAI.g, waiterCode.g);
  const tagAI = textSprite('REGULAR AI', theme.bad); const tagCode = textSprite('CODE', theme.good);
  waiterAI.g.add(pos(tagAI, 0, 2.35, 0)); waiterCode.g.add(pos(tagCode, 0, 2.35, 0));
  const tray = (w) => { const t = new THREE.Group(); t.add(cyl(0.35, 0.35, 0.03, M('#cbd5e1'), { forceRound: true })); pos(t, 0, 1.25, 0.62); w.g.add(t); return t; };
  const trayAI = tray(waiterAI), trayCode = tray(waiterCode);
  const aiItems = [waffle(), taco(), (() => { const gz = goose(); gz.g.scale.setScalar(0.55); return gz.g; })()];
  aiItems.forEach((i) => trayAI.add(i));
  const codePancake = pancake(); trayCode.add(codePancake);

  // KITCHEN set
  const K = SET.kitchen;
  scene.add(pos(box(2.2, 0.95, 0.7, M(kit.counter || '#cbd5e1')), K - 3.0, 0.48, -1.6));
  scene.add(pos(box(0.9, 2.0, 0.7, M(kit.fridge || '#e2e8f0')), K + 3.6, 1.0, -1.6));
  const couch = new THREE.Group(); pos(couch, K - 0.6, 0, -0.4); scene.add(couch);
  const cm = M(kit.couch || '#6366f1');
  couch.add(pos(box(2.0, 0.45, 0.85, cm), 0, 0.3, 0)); couch.add(pos(box(2.0, 0.7, 0.25, cm), 0, 0.75, -0.35));
  couch.add(pos(box(0.25, 0.65, 0.85, cm), -1.0, 0.45, 0)); couch.add(pos(box(0.25, 0.65, 0.85, cm), 1.0, 0.45, 0));
  const theGoose = goose(); pos(theGoose.g, K - 0.6, 0.45, -0.3); theGoose.g.rotation.y = -0.5; scene.add(theGoose.g);
  const envelope = box(0.3, 0.2, 0.02, M('#fffdf2')); theGoose.head.add(pos(envelope, 0.3, -0.05, 0)); envelope.rotation.y = Math.PI / 2;
  const kTable = new THREE.Group(); pos(kTable, K + 2.0, 0, 0.2); scene.add(kTable);
  kTable.add(pos(box(1.1, 0.06, 0.8, M(kit.wood || '#8b5e3c')), 0, 0.85, 0)); kTable.add(pos(box(0.08, 0.85, 0.08, M(kit.wood || '#8b5e3c')), 0, 0.42, 0));
  scene.add(pos(box(0.5, 0.5, 0.5, M(kit.chair || '#94a3b8')), K + 2.0, 0.25, -0.5)); // stool so the seated narrator is not floating
  const kPlate = plate(); pos(kPlate, -0.15, 0.9, 0.15); kTable.add(kPlate);
  const kPancake = pancake(); pos(kPancake, -0.15, 0.92, 0.15); kTable.add(kPancake);

  // narrator
  const narr = human({ shirt: kit.narrShirt || '#2563eb', pants: '#111827', skin: kit.skin, hair: kit.hair || '#2b1d12', role: 'narrator' });
  scene.add(narr.g);

  // lights
  kit.lights(THREE, scene, SET);

  // ---------- per-frame update ----------
  const cam = (x, y, z, lx, ly, lz) => ({ p: new THREE.Vector3(x, y, z), l: new THREE.Vector3(lx, ly, lz) });
  const D = kit.camDist || 1;
  function shot(name) {
    const d = (v) => v * D;
    switch (name) {
      case 'hook': return cam(SET.desk + 0.6, 2.0, d(5.4), SET.desk, 1.7, 0.3);
      case 'loop': return cam(SET.desk + 0.2, 2.1, d(4.4), SET.desk, 1.85, 0.3);
      case 'diff': return cam(SET.slot, 2.2, d(8.6), SET.slot, 1.9, 0);
      case 'slot': return cam(SET.slot - 1.6, 1.8, d(4.6), SET.slot - 1.6, 1.85, 0);
      case 'code': return cam(SET.slot + 1.6, 1.9, d(4.6), SET.slot + 1.6, 2.0, 0);
      case 'order': return cam(SET.diner + 0.2, 2.6, d(5.6), SET.diner - 0.6, 1.6, 0.3);
      case 'waiterAI': case 'waiterCode': return cam(SET.diner + 0.2, 2.6, d(7.6), SET.diner + 0.1, 1.55, 0.3);
      case 'goose': return cam(K - 0.1, 1.6, d(4.6), K - 0.3, 1.45, -0.3);
      case 'kicker': return cam(K + 0.7, 2.1, d(7.4), K + 0.7, 1.7, 0);
      case 'edit': return cam(SET.desk - 1.55, 2.15, d(4.4), SET.desk - 1.3, 2.0, 0.6);
      case 'cta': return cam(SET.desk + 0.1, 2.0, d(4.6), SET.desk, 1.75, 0.3);
      default: return cam(SET.desk + 0.3, 1.9, d(5.2), SET.desk, 1.65, 0.3);
    }
  }

  let phaseSeed = 0;
  const beatNames = Object.keys(BEATS);
  const tmpV = new THREE.Vector3();
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  function macroTarget(n, k) {
    switch (n) {
      case 'cost': case 'batch': return wp(laptop).add(new THREE.Vector3(0, 0.15, 0));
      case 'diff': case 'slot': return wp(reels[1]);
      case 'code': return new THREE.Vector3(SET.slot + 1.6, 1.55, 0.1);
      case 'order': return wp(tPlate);
      case 'waiterAI': return wp(trayAI).add(new THREE.Vector3(0, 0.2, 0));
      case 'waiterCode': return k === 0 ? wp(trayCode).add(new THREE.Vector3(0, 0.15, 0)) : wp(tablePancake).add(new THREE.Vector3(0, 0.15, 0));
      case 'goose': return k === 1 ? wp(envelope) : wp(theGoose.head);
      case 'kicker': return k === 1 ? wp(kPancake).add(new THREE.Vector3(0, 0.15, 0)) : wp(theGoose.head);
      case 'edit': return wp(sign).add(new THREE.Vector3(0, 1.55, 0));
      default: return wp(narr.head);
    }
  }
  function placeCamera(t, b, k, lt, follow) {
    const s = shot(b.name);
    const bi = beatNames.indexOf(b.name);
    const c = b.chunks[k];
    let sec, move;
    if (kit.cut === 'continuous') { // slow continuous dolly through the whole beat
      sec = lt; move = (kit.moves || ['lateralDolly'])[bi % (kit.moves || ['lateralDolly']).length];
    } else { // hard cut on every caption line: new framing + new move
      sec = Math.max(0, t - c.start);
      const F = kit.framings || FRAMINGS;
      applyFraming(s, F[(k + bi) % F.length]);
      const ms = kit.moves || ['pushIn', 'truckRight', 'pedestalUp', 'arcLeft', 'pullOut', 'truckLeft', 'arcRight', 'tiltUp'];
      move = ms[(bi * 3 + k) % ms.length];
    }
    if (kit.macro && (k % 2 === 0 || b.chunks.length === 1) && !['waiterAI', 'waiterCode'].includes(b.name)) { // slow macro push on a detail
      const l = macroTarget(b.name, k);
      const md = { code: 3.6, edit: 4.0, slot: 2.6, diff: 2.8, order: 2.6, kicker: 2.2, goose: 2.2 }[b.name] || 2.3;
      const dir = s.p.clone().sub(s.l).normalize();
      s.l.copy(l); s.p.copy(l).addScaledVector(dir, md * (kit.macroDist || 1)); s.p.y += ['waiterAI', 'waiterCode', 'order'].includes(b.name) ? 0.55 : 0.15;
      move = 'macroPush';
    }
    if (follow && kit.follow) { s.l.x = lerp(s.l.x, follow.x, 0.75); s.p.x = lerp(s.p.x, follow.x, 0.75); }
    if (kit.iso) { // isometric angle, side alternates per caption
      const side = (k + bi) % 2 ? 1 : -1;
      const d = (kit.isoDist || 11) * (1 + 0.12 * (1 - easeOut(sec / 0.2))); // snap-zoom synced to the caption, then hold
      s.p.set(s.l.x + side * d * 0.62, s.l.y + d * 0.55, s.l.z + d * 0.62);
      move = 'static';
    }
    if (kit.snap) sec = Math.min(sec, 0.25) * 4; // move completes fast then holds still
    MOVES[move](s, 0, sec, kit.moveAmt);
    camera.position.copy(s.p);
    if (kit.handheld) camera.position.add(tmpV.set(Math.sin(t * 1.3) * 0.02, Math.sin(t * 1.7) * 0.015, 0));
    camera.lookAt(s.l);
  }

  function update(t) {
    const b = beatAt(t); const lt = t - b.start; const { k, u } = chunkInBeat(b, t);
    // camera with slow push + optional handheld
    let follow = null;
    placeCamera(t, b, k, lt, null);

    // defaults
    narr.g.visible = true; waiterAI.g.visible = false; waiterCode.g.visible = false;
    screens.forEach((m) => (m.visible = false)); frames.forEach((f) => (f.visible = false));
    envelope.visible = false; tablePancake.visible = false;
    narr.g.rotation.set(0, 0, 0); narr.baseY = 0;

    const atDesk = () => { pos(narr.g, SET.desk, 0, 0); narr.g.rotation.y = 0; };
    const names = b.name;
    if (['hook', 'loop', 'half', 'edit', 'cost', 'batch', 'viral', 'comments', 'cta'].includes(names)) {
      atDesk();
      let p = 'type';
      if (names === 'loop') { p = k === 0 ? 'point' : 'shrug'; }
      if (names === 'half') p = k === 0 ? 'think' : 'shrug';
      if (names === 'cost') p = k === 1 ? 'cheer' : 'shock';
      if (names === 'viral') p = k >= 4 ? 'cheer' : 'type';
      if (names === 'comments') p = 'shock';
      if (names === 'cta') p = 'wave';
      if (names !== 'hook' && names !== 'edit' && names !== 'batch') narr.g.rotation.y = 0;
      pose(narr, p, t);
      
      if (names === 'hook' || names === 'viral') {
        screens.forEach((m, i) => {
          m.visible = true; const a = i / screens.length * Math.PI * 2 + t * 0.6;
          const appear = names === 'hook' ? easeOut((lt - i * 0.12) / 0.5) : 1;
          m.scale.setScalar(Math.max(0.001, appear));
          pos(m, SET.desk + Math.cos(a) * 1.7, 2.4 + Math.sin(a * 2) * 0.25, 0.3 + Math.sin(a) * 0.8);
          m.lookAt(camera.position);
        });
      }
    }
    // sign: visible always at desk, content follows the code
    drawSign(signWord(t));

    if (names === 'diff' || names === 'slot' || names === 'code') {
      pos(narr.g, SET.slot, 0, 0.6); pose(narr, names === 'diff' ? 'shrug' : names === 'slot' ? 'point' : 'cheer', t);
      if (names === 'slot') { pos(narr.g, SET.slot - 0.5, 0, 0.6); narr.g.rotation.y = -0.6; pose(narr, k >= 1 ? 'shock' : 'point', t); }
      if (names === 'code') { pos(narr.g, SET.slot + 0.4, 0, 0.6); narr.g.rotation.y = 0.5; pose(narr, 'cheer', t); }
    }
    // reels spin per pull
    {
      const sb = BEATS.slot; const st = t - sb.start;
      lever.rotation.x = 0;
      reels.forEach((r, i) => {
        const pulls = names === 'slot' ? Math.floor(Math.max(0, st) / 1.3) : 0;
        const pt = (Math.max(0, st) % 1.3);
        const spinning = names === 'slot' && pt < 0.6 + i * 0.15;
        const base = Math.round(rand(pulls * 7 + i * 3 + 1) * 8) * (Math.PI / 4) + 0.2;
        r.rotation.x = spinning ? base + (0.6 + i * 0.15 - pt) * 25 : base;
      });
      if (names === 'slot') { const pt = (Math.max(0, st) % 1.3); lever.rotation.x = pt < 0.3 ? Math.sin(pt / 0.3 * Math.PI) * 0.9 : 0; }
    }
    if (names === 'code') {
      frames.forEach((f, i) => { f.visible = false; const a = back(clamp01((lt - 0.3 - i * 0.25) / 0.4)); f.scale.setScalar(Math.max(0.001, a)); pos(f, SET.slot + 1.6 + (i - 1) * 0.62, 2.55, 0.4); f.lookAt(camera.position); });
    }

    if (names === 'order' || names === 'waiterAI' || names === 'waiterCode') {
      pos(narr.g, SET.diner - 1.35, 0.05, 0.3); narr.g.rotation.y = Math.PI / 2; narr.baseY = 0.05;
      pose(narr, 'sit', t);
      if (names === 'waiterAI' && k === 2) { pose(narr, 'sit', t); narr.armL.rotation.z = 2.2; narr.armR.rotation.z = -2.2; }
      if (names === 'waiterAI') {
        waiterAI.g.visible = true;
        const walkIn = easeOut(lt / 0.9);
        const x = lerp(SET.diner + 4.5, SET.diner + 1.05, walkIn);
        pos(waiterAI.g, x, 0, 0.35); waiterAI.g.rotation.y = -Math.PI / 2 + 0.6;
        const spin = k > 0 ? clamp01(u / 0.25) : 1;
        if (k > 0 && spin < 1) waiterAI.g.rotation.y += spin * Math.PI * 2;
        pose(waiterAI, walkIn < 1 ? 'carryWalk' : 'carry', t);
        aiItems.forEach((it, i) => { it.visible = i === k && (k === 0 || spin > 0.5); });
      }
      if (names === 'waiterCode') {
        waiterCode.g.visible = true;
        const walkIn = easeOut(lt / 0.8);
        pos(waiterCode.g, lerp(SET.diner + 4.5, SET.diner + 1.05, walkIn), 0, 0.35); waiterCode.g.rotation.y = -Math.PI / 2 + 0.6;
        pose(waiterCode, walkIn < 1 ? 'carryWalk' : 'carry', t);
        const placed = lt > 1.1;
        codePancake.visible = !placed; tablePancake.visible = placed;
        if (placed) { pose(narr, 'sitEat', t); }
        if (k === 1) { tablePancake.scale.setScalar(1 + 0.08 * Math.max(0, Math.sin(u * 30))); }
      }
    }

    if (names === 'goose' || names === 'kicker') {
      pos(narr.g, K + 1.4, 0, 0.6); narr.g.rotation.y = -0.6; pose(narr, 'shock', t);
      theGoose.head.rotation.z = Math.sin(t * 5) * 0.15; theGoose.neck.rotation.z = -0.25 + Math.sin(t * 5) * 0.05;
      if (names === 'goose' && k === 1) { envelope.visible = true; pose(narr, 'shrug', t); }
      if (names === 'kicker') { pos(narr.g, K + 2.0, 0.05, -0.45); narr.baseY = 0.05; pose(narr, k === 1 ? 'sitEat' : 'sit', t); narr.g.rotation.y = -0.15; }
    }

    if (names === 'waiterAI') follow = waiterAI.g.position.clone();
    if (names === 'waiterCode') follow = waiterCode.g.position.clone();
    placeCamera(t, b, k, lt, follow);
    kit.update?.(THREE, t, { b, k, u, lt, scene, camera, narr, theGoose });
  }

  function frame(t) {
    update(t);
    renderer.render(scene, camera);
    ctx.save();
    ctx.imageSmoothingEnabled = !kit.pixel;
    ctx.drawImage(renderer.domElement, 0, 0, W, H);
    ctx.restore();
    kit.post?.(ctx, t);
    drawOverlay(ctx, theme, t);
    drawCaption(ctx, theme, t);
    kit.postTop?.(ctx, t);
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
