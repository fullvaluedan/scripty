// Style 6: dark long-form documentary 3D. Low-poly grey figures in fog,
// cold rim light with one warm key, slow dolly, serif titles, glass panels.
// Direction: long-form grammar, one slow continuous dolly per beat (no cuts
// inside a beat), moody environmental light.
import { boot } from '../../shared/engine3d.js';
import { baseTheme, grain, vignette } from '../../shared/theme.js';

const SERIF = '"Bitstream Charter"';
const theme = baseTheme({
  family: SERIF, font: (w, s) => `${w >= 800 ? 700 : 400} ${s}px ${SERIF}`,
  fonts: [`700 40px ${SERIF}`, `400 40px ${SERIF}`, '500 24px "JetBrains Mono"', '40px "Noto Color Emoji"'],
  panelStyle: 'glass', panel: 'rgba(14,16,20,0.72)', panelStroke: 'rgba(255,255,255,0.22)', radius: 6,
  ink: '#e8e6e1', titleInk: '#f2efe9', titleStroke: 0, labelInk: '#0c0d10',
  bad: '#d9785f', good: '#9fd3b4', accent: '#e8c27a', accent2: '#d9785f', muted: '#2a2d33',
  ticket: 'rgba(14,16,20,0.85)', ticketInk: '#e8e6e1', codeBg: 'rgba(8,10,14,0.9)', codeStroke: 'rgba(255,255,255,0.2)',
  secretBg: 'rgba(14,16,20,0.85)', secretInk: '#e8c27a',
  caption: { y: 1130, size: 40, font: `400 40px ${SERIF}`, fill: '#f2efe9', hl: null, stroke: 0, shadow: 'rgba(0,0,0,0.9)', pop: false, fade: true },
});

boot({
  name: 'documentary',
  bg: '#07080a', shape: 'smooth', capsules: true, seg: 10, shadows: true, fov: 36,
  toneMapping: 4, exposure: 0.95,
  material: (THREE, color, o = {}) => {
    const c = new THREE.Color(color); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s * 0.35, Math.min(0.6, hsl.l * 0.85));
    return new THREE.MeshStandardMaterial({ color: o.map ? '#bbbbbb' : c, roughness: 0.85, flatShading: true, ...o });
  },
  floor: '#15171b', wall: '#0e1013', wood: '#3b342e', couch: '#3c3f4a', narrShirt: '#4a5563', skin: '#b8a497', skin2: '#9d8a7d', skin3: '#c4b2a6', hair: '#1b1b1b',
  lights: (THREE, scene, SET) => {
    scene.add(new THREE.AmbientLight('#6c7a90', 0.35));
    for (const x of Object.values(SET)) {
      const key = new THREE.SpotLight('#f2c58a', 70, 16, 0.5, 0.8, 1.6); key.position.set(x + 2, 6.5, 3); key.target.position.set(x, 0.8, 0);
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target);
      const rim = new THREE.DirectionalLight('#7fa7ff', 2.2); rim.position.set(x - 3, 3, -5); scene.add(rim);
    }
  },
  fog: ['#07080a', 6, 16], camDist: 1.15, cut: 'continuous', moves: ['lateralDolly', 'pushTruck', 'arcLeft'], moveAmt: 0.09,
  post: (ctx, t) => { vignette(ctx, 0.8); grain(ctx, t, 0.07); },
}, theme);
